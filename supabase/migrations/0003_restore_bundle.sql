-- Ví Hiểu Ý: restore a JSON export (src/lib/export.ts ExportBundle) atomically.
--
-- Replaces all of the caller's data with the bundle's rows in one transaction:
--   * deletes the caller's transactions, debt_events, debts, recurring_items and custom
--     categories (children before parents);
--   * system categories (system_key set) are never deleted or created by users (RLS), so a
--     bundle's system category is matched to the caller's category with the same system_key
--     and only its name / icon are taken; rows that pointed at it are re-pointed;
--   * every other row is re-inserted with its original id; user_id is always auth.uid(),
--     never read from the bundle;
--   * the profile's monthly_budget is set from the bundle.
-- security invoker: RLS and the composite foreign keys still apply. Any failing row aborts
-- the whole call, so the caller's old data stays as it was. The demo account is refused.

create function public.restore_bundle(p_bundle jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_is_demo boolean;
  v_item jsonb;
  v_own_id uuid;
  v_catmap jsonb := '{}'::jsonb;
  v_budget jsonb;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  select is_demo into v_is_demo from public.profiles where user_id = v_uid;
  if v_is_demo is null then
    raise exception 'profile not found' using errcode = '42501';
  end if;
  if v_is_demo then
    raise exception 'demo account cannot restore' using errcode = '42501';
  end if;
  if p_bundle is null or jsonb_typeof(p_bundle) <> 'object' then
    raise exception 'bundle must be a JSON object' using errcode = '22023';
  end if;
  if (p_bundle ->> 'version') is distinct from '1' then
    raise exception 'unsupported bundle version' using errcode = '22023';
  end if;

  -- ------------------------------------------------------------ wipe (children first)
  delete from public.transactions where user_id = v_uid;
  delete from public.debt_events where user_id = v_uid;
  delete from public.debts where user_id = v_uid;
  delete from public.recurring_items where user_id = v_uid;
  delete from public.categories where user_id = v_uid and system_key is null;

  -- ------------------------------------------------------------ categories
  -- Park system category names first so renames that swap names cannot collide.
  update public.categories set name = id::text
   where user_id = v_uid and system_key is not null;

  for v_item in select * from jsonb_array_elements(coalesce(p_bundle -> 'categories', '[]'::jsonb))
  loop
    if v_item ->> 'system_key' is not null then
      select id into v_own_id from public.categories
       where user_id = v_uid and system_key = v_item ->> 'system_key' and kind = v_item ->> 'kind';
      if v_own_id is null then
        raise exception 'unknown system category %', v_item ->> 'system_key' using errcode = '22023';
      end if;
      update public.categories
         set name = btrim(v_item ->> 'name'), icon = coalesce(v_item ->> 'icon', '')
       where id = v_own_id;
      v_catmap := v_catmap || jsonb_build_object(v_item ->> 'id', v_own_id);
    else
      insert into public.categories (id, user_id, name, kind, icon, system_key, created_at)
      values (
        (v_item ->> 'id')::uuid,
        v_uid,
        btrim(v_item ->> 'name'),
        v_item ->> 'kind',
        coalesce(v_item ->> 'icon', ''),
        null,
        coalesce((v_item ->> 'created_at')::timestamptz, now())
      );
    end if;
  end loop;

  -- An export from this app lists every system category. A system category left with its
  -- parked name means a hand-made bundle: refuse it rather than leave a uuid as its name.
  if exists (select 1 from public.categories
              where user_id = v_uid and system_key is not null and name = id::text) then
    raise exception 'bundle is missing system categories' using errcode = '22023';
  end if;

  -- ------------------------------------------------------------ debts, events
  for v_item in select * from jsonb_array_elements(coalesce(p_bundle -> 'debts', '[]'::jsonb))
  loop
    insert into public.debts (id, user_id, direction, person, principal, rate_bp, start_date, note, created_at)
    values (
      (v_item ->> 'id')::uuid,
      v_uid,
      v_item ->> 'direction',
      v_item ->> 'person',
      (v_item ->> 'principal')::bigint,
      (v_item ->> 'rate_bp')::int,
      (v_item ->> 'start_date')::date,
      coalesce(v_item ->> 'note', ''),
      coalesce((v_item ->> 'created_at')::timestamptz, now())
    );
  end loop;

  for v_item in select * from jsonb_array_elements(coalesce(p_bundle -> 'debtEvents', '[]'::jsonb))
  loop
    insert into public.debt_events
      (id, user_id, debt_id, kind, on_date, amount, interest_part, principal_part, note, created_at)
    values (
      (v_item ->> 'id')::uuid,
      v_uid,
      (v_item ->> 'debt_id')::uuid,
      v_item ->> 'kind',
      (v_item ->> 'on_date')::date,
      (v_item ->> 'amount')::bigint,
      (v_item ->> 'interest_part')::bigint,
      (v_item ->> 'principal_part')::bigint,
      coalesce(v_item ->> 'note', ''),
      coalesce((v_item ->> 'created_at')::timestamptz, now())
    );
  end loop;

  -- ------------------------------------------------------------ recurring items, transactions
  for v_item in select * from jsonb_array_elements(coalesce(p_bundle -> 'recurringItems', '[]'::jsonb))
  loop
    insert into public.recurring_items
      (id, user_id, kind, category_id, amount, day_of_month, note, active, created_at)
    values (
      (v_item ->> 'id')::uuid,
      v_uid,
      v_item ->> 'kind',
      coalesce(v_catmap ->> (v_item ->> 'category_id'), v_item ->> 'category_id')::uuid,
      (v_item ->> 'amount')::bigint,
      (v_item ->> 'day_of_month')::int,
      coalesce(v_item ->> 'note', ''),
      coalesce((v_item ->> 'active')::boolean, true),
      coalesce((v_item ->> 'created_at')::timestamptz, now())
    );
  end loop;

  for v_item in select * from jsonb_array_elements(coalesce(p_bundle -> 'transactions', '[]'::jsonb))
  loop
    insert into public.transactions
      (id, user_id, kind, category_id, amount, occurred_on, note, receipt_path, source,
       recurring_item_id, debt_event_id, created_at)
    values (
      (v_item ->> 'id')::uuid,
      v_uid,
      v_item ->> 'kind',
      coalesce(v_catmap ->> (v_item ->> 'category_id'), v_item ->> 'category_id')::uuid,
      (v_item ->> 'amount')::bigint,
      (v_item ->> 'occurred_on')::date,
      coalesce(v_item ->> 'note', ''),
      v_item ->> 'receipt_path',
      v_item ->> 'source',
      (v_item ->> 'recurring_item_id')::uuid,
      (v_item ->> 'debt_event_id')::uuid,
      coalesce((v_item ->> 'created_at')::timestamptz, now())
    );
  end loop;

  -- ------------------------------------------------------------ profile
  v_budget := p_bundle -> 'profile' -> 'monthly_budget';
  update public.profiles
     set monthly_budget = case when v_budget is null or jsonb_typeof(v_budget) = 'null'
                               then null else (v_budget #>> '{}')::bigint end
   where user_id = v_uid;
end;
$$;

revoke execute on function public.restore_bundle(jsonb) from public, anon;
grant execute on function public.restore_bundle(jsonb) to authenticated;
