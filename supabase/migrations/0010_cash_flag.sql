-- 0010: "Tiền đi qua tài khoản". A debt (when opened) and a debt event (a payment) with cash = true
-- move the account balance by their principal; off_balance marks the interest transaction of a payment
-- that did not go through the account. Everything defaults to false, so existing balances do not change.

alter table public.debts add column cash boolean not null default false;
alter table public.debt_events add column cash boolean not null default false;
alter table public.transactions add column off_balance boolean not null default false;

-- ============================================================ commit_entry (0008) with cash / off_balance
create or replace function public.commit_entry(p_plan jsonb)
returns uuid[]
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_item jsonb;
  v_event_id uuid;
  v_txn jsonb;
  v_txn_id uuid;
  v_txn_ids uuid[] := '{}';
  v_plain_ids uuid[] := '{}';
  v_ref int;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if p_plan is null or jsonb_typeof(p_plan) <> 'object' then
    raise exception 'plan must be a JSON object' using errcode = '22023';
  end if;

  -- debts that are a card purchase (purchase_ref) wait until their expense exists, below
  for v_item in select * from jsonb_array_elements(coalesce(p_plan -> 'debts', '[]'::jsonb))
  loop
    continue when v_item ? 'purchase_ref';
    insert into public.debts (user_id, direction, person, principal, rate_bp, start_date, note, card_id, cash)
    values (
      v_uid,
      v_item ->> 'direction',
      btrim(v_item ->> 'person'),
      (v_item ->> 'principal')::bigint,
      coalesce((v_item ->> 'rate_bp')::int, 0),
      (v_item ->> 'start_date')::date,
      coalesce(v_item ->> 'note', ''),
      (v_item ->> 'card_id')::uuid,
      coalesce((v_item ->> 'cash')::boolean, false)
    );
  end loop;

  for v_item in select * from jsonb_array_elements(coalesce(p_plan -> 'debtEvents', '[]'::jsonb))
  loop
    insert into public.debt_events
      (user_id, debt_id, kind, on_date, amount, interest_part, principal_part, note, cash)
    values (
      v_uid,
      (v_item ->> 'debt_id')::uuid,
      v_item ->> 'kind',
      (v_item ->> 'on_date')::date,
      (v_item ->> 'amount')::bigint,
      (v_item ->> 'interest_part')::bigint,
      (v_item ->> 'principal_part')::bigint,
      coalesce(v_item ->> 'note', ''),
      coalesce((v_item ->> 'cash')::boolean, false)
    )
    returning id into v_event_id;

    v_txn := v_item -> 'interest_transaction';
    if v_txn is not null and jsonb_typeof(v_txn) = 'object' then
      insert into public.transactions
        (user_id, kind, category_id, amount, occurred_on, note, source, debt_event_id, off_balance)
      values (
        v_uid,
        v_txn ->> 'kind',
        (v_txn ->> 'category_id')::uuid,
        (v_txn ->> 'amount')::bigint,
        (v_txn ->> 'occurred_on')::date,
        coalesce(v_txn ->> 'note', ''),
        'debt',
        v_event_id,
        coalesce((v_txn ->> 'off_balance')::boolean, false)
      )
      returning id into v_txn_id;
      v_txn_ids := v_txn_ids || v_txn_id;
    end if;
  end loop;

  for v_item in select * from jsonb_array_elements(coalesce(p_plan -> 'transactions', '[]'::jsonb))
  loop
    if v_item ->> 'source' = 'debt' then
      raise exception 'debt transactions come only from debt events' using errcode = '22023';
    end if;
    insert into public.transactions
      (user_id, kind, category_id, amount, occurred_on, note, receipt_path, source, recurring_item_id)
    values (
      v_uid,
      v_item ->> 'kind',
      (v_item ->> 'category_id')::uuid,
      (v_item ->> 'amount')::bigint,
      (v_item ->> 'occurred_on')::date,
      coalesce(v_item ->> 'note', ''),
      v_item ->> 'receipt_path',
      v_item ->> 'source',
      (v_item ->> 'recurring_item_id')::uuid
    )
    returning id into v_txn_id;
    v_txn_ids := v_txn_ids || v_txn_id;
    v_plain_ids := v_plain_ids || v_txn_id;
  end loop;

  -- card purchases: purchase_ref is the 0-based index of their expense in "transactions"
  for v_item in select * from jsonb_array_elements(coalesce(p_plan -> 'debts', '[]'::jsonb))
  loop
    continue when not (v_item ? 'purchase_ref');
    v_ref := (v_item ->> 'purchase_ref')::int;
    if v_ref is null or v_ref < 0 or v_ref >= coalesce(array_length(v_plain_ids, 1), 0) then
      raise exception 'purchase_ref % has no transaction', v_item ->> 'purchase_ref' using errcode = '22023';
    end if;
    insert into public.debts
      (user_id, direction, person, principal, rate_bp, start_date, note, card_id, purchase_transaction_id)
    values (
      v_uid,
      v_item ->> 'direction',
      btrim(v_item ->> 'person'),
      (v_item ->> 'principal')::bigint,
      coalesce((v_item ->> 'rate_bp')::int, 0),
      (v_item ->> 'start_date')::date,
      coalesce(v_item ->> 'note', ''),
      (v_item ->> 'card_id')::uuid,
      v_plain_ids[v_ref + 1]
    );
  end loop;

  return v_txn_ids;
end;
$$;


-- ============================================================ restore_bundle (0008) with cash / off_balance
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
      insert into public.wallets (id, user_id, kind, name, opening_balance, opened_on, created_at)
      values (
        (v_item ->> 'id')::uuid,
        v_uid,
        v_item ->> 'kind',
        btrim(v_item ->> 'name'),
        (v_item ->> 'opening_balance')::bigint,
        (v_item ->> 'opened_on')::date,
        coalesce((v_item ->> 'created_at')::timestamptz, now())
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
