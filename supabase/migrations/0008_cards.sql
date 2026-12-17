-- Ví Hiểu Ý: cards (credit cards and pay-later wallets) and card purchases.
--
-- cards  one row per card: its name, the day of the month a payment is due (null: no fixed day) and
--        the interest charged when paid late (basis points per month, shown only; never accrued).
-- debts  gains card_id (this borrowed debt belongs to a card) and purchase_transaction_id (the
--        expense that created it, when it is a card purchase). Deleting that expense deletes the debt.
--        A card with debts cannot be deleted. Both columns are null on every existing row.
--
-- commit_entry, restore_bundle and reset_demo_user are replaced by versions that know these columns
-- (bodies otherwise as in 0002 / 0007). cards joins the supabase_realtime publication.
-- Changes no existing data. Safe to run once through `supabase db push` or scripts/migrate.mjs.

-- ============================================================ tables

create table public.cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 40),
  due_day int check (due_day between 1 and 31),
  late_rate_bp int not null default 0 check (late_rate_bp between 0 and 10000),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

create unique index cards_user_name_idx on public.cards (user_id, lower(btrim(name)));

-- the composite foreign key below needs (id, user_id) to be unique; id is the primary key, so it is
alter table public.transactions add constraint transactions_id_user_key unique (id, user_id);

alter table public.debts
  add column card_id uuid,
  add column purchase_transaction_id uuid,
  add constraint debts_card_fk foreign key (card_id, user_id)
    references public.cards (id, user_id) on delete restrict,
  add constraint debts_purchase_fk foreign key (purchase_transaction_id, user_id)
    references public.transactions (id, user_id) on delete cascade
    deferrable initially immediate,
  add constraint debts_card_borrowed check (card_id is null or direction = 'borrowed'),
  add constraint debts_purchase_unique unique (purchase_transaction_id);

create index debts_card_idx on public.debts (card_id);

alter table public.cards enable row level security;

create policy "own rows: select" on public.cards for select to authenticated
  using (user_id = (select auth.uid()));
create policy "own rows: insert" on public.cards for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "own rows: update" on public.cards for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own rows: delete" on public.cards for delete to authenticated
  using (user_id = (select auth.uid()));

-- ============================================================ realtime

do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'cards'
  ) then
    alter publication supabase_realtime add table public.cards;
  end if;
end $$;

-- ============================================================ commit_entry (0002) with card purchases
--
-- Same as 0002, plus: a "debts" item may carry card_id, and purchase_ref (the 0-based index of its
-- expense in "transactions"); such a debt is inserted after the transactions, pointing at it.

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
    insert into public.debts (user_id, direction, person, principal, rate_bp, start_date, note, card_id)
    values (
      v_uid,
      v_item ->> 'direction',
      btrim(v_item ->> 'person'),
      (v_item ->> 'principal')::bigint,
      coalesce((v_item ->> 'rate_bp')::int, 0),
      (v_item ->> 'start_date')::date,
      coalesce(v_item ->> 'note', ''),
      (v_item ->> 'card_id')::uuid
    );
  end loop;

  for v_item in select * from jsonb_array_elements(coalesce(p_plan -> 'debtEvents', '[]'::jsonb))
  loop
    insert into public.debt_events
      (user_id, debt_id, kind, on_date, amount, interest_part, principal_part, note)
    values (
      v_uid,
      (v_item ->> 'debt_id')::uuid,
      v_item ->> 'kind',
      (v_item ->> 'on_date')::date,
      (v_item ->> 'amount')::bigint,
      (v_item ->> 'interest_part')::bigint,
      (v_item ->> 'principal_part')::bigint,
      coalesce(v_item ->> 'note', '')
    )
    returning id into v_event_id;

    v_txn := v_item -> 'interest_transaction';
    if v_txn is not null and jsonb_typeof(v_txn) = 'object' then
      insert into public.transactions
        (user_id, kind, category_id, amount, occurred_on, note, source, debt_event_id)
      values (
        v_uid,
        v_txn ->> 'kind',
        (v_txn ->> 'category_id')::uuid,
        (v_txn ->> 'amount')::bigint,
        (v_txn ->> 'occurred_on')::date,
        coalesce(v_txn ->> 'note', ''),
        'debt',
        v_event_id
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

-- ============================================================ restore_bundle (0007) with cards
--
-- Same as 0007, plus: a bundle with a "cards" key replaces the caller's cards; debts carry card_id and
-- purchase_transaction_id. The purchase foreign key is set deferred inside, since transactions come later.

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
       card_id, purchase_transaction_id)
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
      (v_item ->> 'purchase_transaction_id')::uuid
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

-- ============================================================ reset_demo_user (0007) with cards
--
-- Same as 0007, plus: wipes the demo's cards, and seeds "cards": [{ref, name, due_day, late_rate_bp}],
-- debts[].card_ref, debts[].purchase_txn_ref and transactions[].ref.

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
