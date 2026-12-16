-- Ví Hiểu Ý: daily reset of the shared demo account.
--
-- 1. default_categories(): the 16 system categories every account starts with. The signup
--    trigger and the demo reset both read it, so the defaults live in one place.
-- 2. reset_demo_user(p_user, p_seed): puts the demo account back to the seed, atomically.
--    Called only by the reset-demo cron route with the service role.

-- ============================================================ default categories

create function public.default_categories()
returns table (kind text, system_key text, name text, icon text)
language sql
immutable
set search_path = ''
as $$
  values
    ('expense', 'an_uong',       'Ăn uống',       '🍜'),
    ('expense', 'di_lai',        'Đi lại',        '⛽'),
    ('expense', 'mua_sam',       'Mua sắm',       '🛒'),
    ('expense', 'nha_o',         'Nhà ở',         '🏠'),
    ('expense', 'dien_nuoc',     'Điện nước',     '💡'),
    ('expense', 'gia_dinh',      'Gia đình',      '👪'),
    ('expense', 'giai_tri',      'Giải trí',      '🎮'),
    ('expense', 'suc_khoe',      'Sức khoẻ',      '💊'),
    ('expense', 'hoc_tap',       'Học tập',       '📚'),
    ('expense', 'lai_di_vay',    'Lãi đi vay',    '💸'),
    ('expense', 'khac_chi',      'Khác',          '📦'),
    ('income',  'luong',         'Lương',         '💰'),
    ('income',  'lai_tiet_kiem', 'Lãi tiết kiệm', '🏦'),
    ('income',  'lai_cho_muon',  'Lãi cho mượn',  '🤝'),
    ('income',  'thuong',        'Thưởng',        '🎁'),
    ('income',  'khac_thu',      'Khác',          '➕')
$$;

revoke execute on function public.default_categories() from public, anon, authenticated;

-- Same behavior as 0001, defaults now read from default_categories().
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id) values (new.id);

  insert into public.categories (user_id, kind, system_key, name, icon)
  select new.id, d.kind, d.system_key, d.name, d.icon
    from public.default_categories() d;

  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- ============================================================ demo reset

-- p_seed is built by buildDemoSeed (src/lib/demo/seed.ts):
--   { "profile":        {monthly_budget},
--     "recurringItems": [{ref, kind, category_key, amount, day_of_month, note, active}],
--     "debts":          [{ref, direction, person, principal, rate_bp, start_date, note}],
--     "debtEvents":     [{debt_ref, kind, on_date, amount, interest_part, principal_part, note,
--                         interest_transaction: null | {kind, category_key, amount, occurred_on, note}}],
--     "transactions":   [{kind, category_key, amount, occurred_on, note, source, recurring_item_ref}] }
-- Categories are named by system key and mapped to the demo user's ids here; refs are local
-- names that get fresh uuids. In one transaction this wipes everything a demo visitor can
-- change (rows, custom categories, category renames, budget, AI usage) and inserts the seed.
-- Any bad seed row aborts the whole call and leaves the account as it was.
create function public.reset_demo_user(p_user uuid, p_seed jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_is_demo boolean;
  v_cat jsonb;
  v_refs jsonb := '{}'::jsonb;
  v_item jsonb;
  v_txn jsonb;
  v_id uuid;
  v_cat_id uuid;
begin
  select is_demo into v_is_demo from public.profiles where user_id = p_user for update;
  if v_is_demo is distinct from true then
    raise exception 'not a demo account' using errcode = '42501';
  end if;
  if p_seed is null or jsonb_typeof(p_seed) <> 'object' then
    raise exception 'seed must be a JSON object' using errcode = '22023';
  end if;

  -- ------------------------------------------------------------ wipe (children first)
  delete from public.transactions where user_id = p_user;
  delete from public.debt_events where user_id = p_user;
  delete from public.debts where user_id = p_user;
  delete from public.recurring_items where user_id = p_user;
  delete from public.categories where user_id = p_user and system_key is null;
  delete from public.ai_usage where user_id = p_user;

  -- ------------------------------------------------------------ system categories back to defaults
  -- Park names first so two renamed categories cannot collide on (user_id, kind, name).
  update public.categories set name = id::text where user_id = p_user;
  update public.categories c
     set name = d.name, icon = d.icon
    from public.default_categories() d
   where c.user_id = p_user and c.system_key = d.system_key and c.kind = d.kind;
  if exists (select 1 from public.categories where user_id = p_user and name = id::text) then
    raise exception 'demo account has an unknown system category' using errcode = '22023';
  end if;

  select coalesce(jsonb_object_agg(kind || ':' || system_key, id), '{}'::jsonb) into v_cat
    from public.categories where user_id = p_user;

  update public.profiles
     set monthly_budget = (p_seed -> 'profile' ->> 'monthly_budget')::bigint
   where user_id = p_user;

  -- ------------------------------------------------------------ recurring items
  for v_item in select * from jsonb_array_elements(coalesce(p_seed -> 'recurringItems', '[]'::jsonb))
  loop
    v_cat_id := v_cat ->> ((v_item ->> 'kind') || ':' || (v_item ->> 'category_key'));
    if v_cat_id is null then
      raise exception 'unknown category %', v_item ->> 'category_key' using errcode = '22023';
    end if;
    insert into public.recurring_items (user_id, kind, category_id, amount, day_of_month, note, active)
    values (
      p_user,
      v_item ->> 'kind',
      v_cat_id,
      (v_item ->> 'amount')::bigint,
      (v_item ->> 'day_of_month')::int,
      coalesce(v_item ->> 'note', ''),
      coalesce((v_item ->> 'active')::boolean, true)
    )
    returning id into v_id;
    v_refs := v_refs || jsonb_build_object('recurring:' || (v_item ->> 'ref'), v_id);
  end loop;

  -- ------------------------------------------------------------ debts, events (+ interest rows)
  for v_item in select * from jsonb_array_elements(coalesce(p_seed -> 'debts', '[]'::jsonb))
  loop
    insert into public.debts (user_id, direction, person, principal, rate_bp, start_date, note)
    values (
      p_user,
      v_item ->> 'direction',
      v_item ->> 'person',
      (v_item ->> 'principal')::bigint,
      (v_item ->> 'rate_bp')::int,
      (v_item ->> 'start_date')::date,
      coalesce(v_item ->> 'note', '')
    )
    returning id into v_id;
    v_refs := v_refs || jsonb_build_object('debt:' || (v_item ->> 'ref'), v_id);
  end loop;

  for v_item in select * from jsonb_array_elements(coalesce(p_seed -> 'debtEvents', '[]'::jsonb))
  loop
    v_id := v_refs ->> ('debt:' || (v_item ->> 'debt_ref'));
    if v_id is null then
      raise exception 'unknown debt ref %', v_item ->> 'debt_ref' using errcode = '22023';
    end if;
    insert into public.debt_events
      (user_id, debt_id, kind, on_date, amount, interest_part, principal_part, note)
    values (
      p_user,
      v_id,
      v_item ->> 'kind',
      (v_item ->> 'on_date')::date,
      (v_item ->> 'amount')::bigint,
      (v_item ->> 'interest_part')::bigint,
      (v_item ->> 'principal_part')::bigint,
      coalesce(v_item ->> 'note', '')
    )
    returning id into v_id;

    v_txn := v_item -> 'interest_transaction';
    if v_txn is not null and jsonb_typeof(v_txn) = 'object' then
      v_cat_id := v_cat ->> ((v_txn ->> 'kind') || ':' || (v_txn ->> 'category_key'));
      if v_cat_id is null then
        raise exception 'unknown category %', v_txn ->> 'category_key' using errcode = '22023';
      end if;
      insert into public.transactions
        (user_id, kind, category_id, amount, occurred_on, note, source, debt_event_id)
      values (
        p_user,
        v_txn ->> 'kind',
        v_cat_id,
        (v_txn ->> 'amount')::bigint,
        (v_txn ->> 'occurred_on')::date,
        coalesce(v_txn ->> 'note', ''),
        'debt',
        v_id
      );
    end if;
  end loop;

  -- ------------------------------------------------------------ transactions
  for v_item in select * from jsonb_array_elements(coalesce(p_seed -> 'transactions', '[]'::jsonb))
  loop
    v_cat_id := v_cat ->> ((v_item ->> 'kind') || ':' || (v_item ->> 'category_key'));
    if v_cat_id is null then
      raise exception 'unknown category %', v_item ->> 'category_key' using errcode = '22023';
    end if;
    if v_item ->> 'source' = 'debt' then
      raise exception 'debt transactions come only from debt events' using errcode = '22023';
    end if;
    v_id := null;
    if v_item ->> 'recurring_item_ref' is not null then
      v_id := v_refs ->> ('recurring:' || (v_item ->> 'recurring_item_ref'));
      if v_id is null then
        raise exception 'unknown recurring ref %', v_item ->> 'recurring_item_ref' using errcode = '22023';
      end if;
    end if;
    insert into public.transactions
      (user_id, kind, category_id, amount, occurred_on, note, source, recurring_item_id)
    values (
      p_user,
      v_item ->> 'kind',
      v_cat_id,
      (v_item ->> 'amount')::bigint,
      (v_item ->> 'occurred_on')::date,
      coalesce(v_item ->> 'note', ''),
      v_item ->> 'source',
      v_id
    );
  end loop;
end;
$$;

revoke execute on function public.reset_demo_user(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.reset_demo_user(uuid, jsonb) to service_role;
