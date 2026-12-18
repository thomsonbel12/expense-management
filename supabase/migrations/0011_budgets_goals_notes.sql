-- 0011: a monthly budget per expense category, a goal on a savings wallet, and the monthly AI note.

alter table public.categories
  add column monthly_budget bigint null check (monthly_budget between 1 and 1000000000000);
grant update (monthly_budget) on public.categories to authenticated;

alter table public.wallets
  add column goal_amount bigint null check (goal_amount between 1 and 1000000000000),
  add column goal_date date null,
  add constraint wallets_goal_savings_only check (kind = 'savings' or (goal_amount is null and goal_date is null)),
  add constraint wallets_goal_date_needs_amount check (goal_date is null or goal_amount is not null);
grant update (goal_amount, goal_date) on public.wallets to authenticated;

-- One AI note per user and month ("YYYY-MM"); rewritten in place by "Viết lại". Not in backups.
create table public.month_notes (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  month text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  body text not null check (length(body) between 1 and 4000),
  created_at timestamptz not null default now(),
  primary key (user_id, month)
);
alter table public.month_notes enable row level security;
create policy "own rows: select" on public.month_notes for select to authenticated using (user_id = (select auth.uid()));
create policy "own rows: insert" on public.month_notes for insert to authenticated with check (user_id = (select auth.uid()));
create policy "own rows: update" on public.month_notes for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own rows: delete" on public.month_notes for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.month_notes from anon;

-- ============================================================ restore_bundle (0010) with budgets and goals
create or replace function public.restore_bundle(p_bundle jsonb)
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
  v_has_wallets boolean;
  v_has_cards boolean;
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

  -- Wallets arrived after version 1 backups were first written: a bundle without a "wallets" key
  -- (an older backup) leaves the caller's wallets and savings moves alone.
  v_has_wallets := p_bundle ? 'wallets';
  -- Cards likewise (0008): a bundle without a "cards" key leaves the caller's cards alone.
  v_has_cards := p_bundle ? 'cards';

  set constraints public.debts_purchase_fk deferred;

  -- ------------------------------------------------------------ wipe (children first)
  if v_has_wallets then
    delete from public.savings_moves where user_id = v_uid;
    delete from public.wallets where user_id = v_uid;
  end if;
  delete from public.transactions where user_id = v_uid;
  delete from public.debt_events where user_id = v_uid;
  delete from public.debts where user_id = v_uid;
  if v_has_cards then
    delete from public.cards where user_id = v_uid;
  end if;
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
         set name = btrim(v_item ->> 'name'), icon = coalesce(v_item ->> 'icon', ''),
             monthly_budget = (v_item ->> 'monthly_budget')::bigint
       where id = v_own_id;
      v_catmap := v_catmap || jsonb_build_object(v_item ->> 'id', v_own_id);
    else
      insert into public.categories (id, user_id, name, kind, icon, system_key, created_at, monthly_budget)
      values (
        (v_item ->> 'id')::uuid,
        v_uid,
        btrim(v_item ->> 'name'),
        v_item ->> 'kind',
        coalesce(v_item ->> 'icon', ''),
        null,
        coalesce((v_item ->> 'created_at')::timestamptz, now()),
        (v_item ->> 'monthly_budget')::bigint
      );
    end if;
  end loop;

  -- An export from this app lists every system category. A system category left with its
  -- parked name means a hand-made bundle: refuse it rather than leave a uuid as its name.
  if exists (select 1 from public.categories
              where user_id = v_uid and system_key is not null and name = id::text) then
    raise exception 'bundle is missing system categories' using errcode = '22023';
  end if;

  -- ------------------------------------------------------------ cards
  if v_has_cards then
    for v_item in select * from jsonb_array_elements(coalesce(p_bundle -> 'cards', '[]'::jsonb))
    loop
      insert into public.cards (id, user_id, name, due_day, late_rate_bp, created_at)
      values (
        (v_item ->> 'id')::uuid,
        v_uid,
        btrim(v_item ->> 'name'),
        (v_item ->> 'due_day')::int,
        coalesce((v_item ->> 'late_rate_bp')::int, 0),
        coalesce((v_item ->> 'created_at')::timestamptz, now())
      );
    end loop;
  end if;

  -- ------------------------------------------------------------ debts, events
  -- purchase_transaction_id points at a transaction inserted further down: its foreign key is
  -- deferred to commit.
  for v_item in select * from jsonb_array_elements(coalesce(p_bundle -> 'debts', '[]'::jsonb))
  loop
    insert into public.debts
      (id, user_id, direction, person, principal, rate_bp, start_date, note, created_at,
       card_id, purchase_transaction_id, cash)
    values (
      (v_item ->> 'id')::uuid,
      v_uid,
      v_item ->> 'direction',
      v_item ->> 'person',
      (v_item ->> 'principal')::bigint,
      (v_item ->> 'rate_bp')::int,
      (v_item ->> 'start_date')::date,
      coalesce(v_item ->> 'note', ''),
      coalesce((v_item ->> 'created_at')::timestamptz, now()),
      (v_item ->> 'card_id')::uuid,
      (v_item ->> 'purchase_transaction_id')::uuid,
      coalesce((v_item ->> 'cash')::boolean, false)
    );
  end loop;

  for v_item in select * from jsonb_array_elements(coalesce(p_bundle -> 'debtEvents', '[]'::jsonb))
  loop
    insert into public.debt_events
      (id, user_id, debt_id, kind, on_date, amount, interest_part, principal_part, note, created_at, cash)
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
      coalesce((v_item ->> 'created_at')::timestamptz, now()),
      coalesce((v_item ->> 'cash')::boolean, false)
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
       recurring_item_id, debt_event_id, created_at, off_balance)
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
      coalesce((v_item ->> 'created_at')::timestamptz, now()),
      coalesce((v_item ->> 'off_balance')::boolean, false)
    );
  end loop;

  -- ------------------------------------------------------------ wallets, savings moves
  -- The savings rule (never below zero, nothing before the opening date) is checked once at commit,
  -- so the moves may come in any order.
  if v_has_wallets then
    for v_item in select * from jsonb_array_elements(coalesce(p_bundle -> 'wallets', '[]'::jsonb))
    loop
      insert into public.wallets (id, user_id, kind, name, opening_balance, opened_on, created_at, goal_amount, goal_date)
      values (
        (v_item ->> 'id')::uuid,
        v_uid,
        v_item ->> 'kind',
        btrim(v_item ->> 'name'),
        (v_item ->> 'opening_balance')::bigint,
        (v_item ->> 'opened_on')::date,
        coalesce((v_item ->> 'created_at')::timestamptz, now()),
        (v_item ->> 'goal_amount')::bigint,
        (v_item ->> 'goal_date')::date
      );
    end loop;

    for v_item in select * from jsonb_array_elements(coalesce(p_bundle -> 'savingsMoves', '[]'::jsonb))
    loop
      insert into public.savings_moves (id, user_id, wallet_id, direction, amount, occurred_on, note, created_at)
      values (
        (v_item ->> 'id')::uuid,
        v_uid,
        (v_item ->> 'wallet_id')::uuid,
        v_item ->> 'direction',
        (v_item ->> 'amount')::bigint,
        (v_item ->> 'occurred_on')::date,
        coalesce(v_item ->> 'note', ''),
        coalesce((v_item ->> 'created_at')::timestamptz, now())
      );
    end loop;
  end if;

  -- ------------------------------------------------------------ profile
  v_budget := p_bundle -> 'profile' -> 'monthly_budget';
  update public.profiles
     set monthly_budget = case when v_budget is null or jsonb_typeof(v_budget) = 'null'
                               then null else (v_budget #>> '{}')::bigint end
   where user_id = v_uid;
end;
$$;

-- ============================================================ reset_demo_user (0008) also clears month notes and category budgets
create or replace function public.reset_demo_user(p_user uuid, p_seed jsonb)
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
  delete from public.savings_moves where user_id = p_user;
  delete from public.wallets where user_id = p_user;
  delete from public.transactions where user_id = p_user;
  delete from public.debt_events where user_id = p_user;
  delete from public.debts where user_id = p_user;
  delete from public.cards where user_id = p_user;
  delete from public.recurring_items where user_id = p_user;
  delete from public.categories where user_id = p_user and system_key is null;
  delete from public.ai_usage where user_id = p_user;
  delete from public.month_notes where user_id = p_user;

  -- ------------------------------------------------------------ system categories back to defaults
  -- Park names first so two renamed categories cannot collide on (user_id, kind, name).
  update public.categories set name = id::text where user_id = p_user;
  update public.categories c
     set name = d.name, icon = d.icon, monthly_budget = null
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

  -- ------------------------------------------------------------ cards
  for v_item in select * from jsonb_array_elements(coalesce(p_seed -> 'cards', '[]'::jsonb))
  loop
    insert into public.cards (user_id, name, due_day, late_rate_bp)
    values (p_user, v_item ->> 'name', (v_item ->> 'due_day')::int, coalesce((v_item ->> 'late_rate_bp')::int, 0))
    returning id into v_id;
    v_refs := v_refs || jsonb_build_object('card:' || (v_item ->> 'ref'), v_id);
  end loop;

  -- ------------------------------------------------------------ debts, events (+ interest rows)
  for v_item in select * from jsonb_array_elements(coalesce(p_seed -> 'debts', '[]'::jsonb))
  loop
    v_cat_id := null;
    if v_item ->> 'card_ref' is not null then
      v_cat_id := v_refs ->> ('card:' || (v_item ->> 'card_ref'));
      if v_cat_id is null then
        raise exception 'unknown card ref %', v_item ->> 'card_ref' using errcode = '22023';
      end if;
    end if;
    insert into public.debts (user_id, direction, person, principal, rate_bp, start_date, note, card_id)
    values (
      p_user,
      v_item ->> 'direction',
      v_item ->> 'person',
      (v_item ->> 'principal')::bigint,
      (v_item ->> 'rate_bp')::int,
      (v_item ->> 'start_date')::date,
      coalesce(v_item ->> 'note', ''),
      v_cat_id -- the card's id (the variable is reused)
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
    )
    returning id into v_id;
    if v_item ->> 'ref' is not null then
      v_refs := v_refs || jsonb_build_object('txn:' || (v_item ->> 'ref'), v_id);
    end if;
  end loop;

  -- ------------------------------------------------------------ card purchases -> their expense
  for v_item in select * from jsonb_array_elements(coalesce(p_seed -> 'debts', '[]'::jsonb))
  loop
    continue when v_item ->> 'purchase_txn_ref' is null;
    v_id := v_refs ->> ('txn:' || (v_item ->> 'purchase_txn_ref'));
    if v_id is null then
      raise exception 'unknown transaction ref %', v_item ->> 'purchase_txn_ref' using errcode = '22023';
    end if;
    update public.debts set purchase_transaction_id = v_id
     where id = (v_refs ->> ('debt:' || (v_item ->> 'ref')))::uuid;
  end loop;
end;
$$;
