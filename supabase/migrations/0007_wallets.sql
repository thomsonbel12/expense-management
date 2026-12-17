-- Ví Hiểu Ý: wallets (an account balance and savings wallets) and savings moves.
--
-- wallets       one 'account' wallet per user (at most) and any number of 'savings' wallets, each with
--               the balance it was opened with and the date it was opened on.
-- savings_moves a deposit (account -> savings) or a withdrawal (savings -> account) of a savings wallet.
--
-- Balances are NOT stored: the app computes them (src/lib/wallets.ts) from the opening balance, the
-- moves and, for the account, the transactions. This migration only guarantees the data is sane:
--   * every row is the user's own (RLS) and moves point at the same user's savings wallet;
--   * a savings wallet never goes below zero on any day, and no move is dated before the wallet was
--     opened. That rule is checked by a deferred constraint trigger at commit, per wallet, under a
--     row lock, so two tabs withdrawing at the same time cannot overdraw it; a restore may insert a
--     wallet's moves in any order because only the final state is checked.
--
-- Also: both tables join the supabase_realtime publication (default replica identity, see 0006),
-- restore_bundle keeps wallets and moves, and reset_demo_user clears them.
-- Idempotent where it can be (publication); safe to run once through `supabase db push`.

-- ============================================================ tables

create table public.wallets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('account', 'savings')),
  name text not null check (length(btrim(name)) between 1 and 40),
  opening_balance bigint not null check (opening_balance between -1000000000000 and 1000000000000),
  opened_on date not null,
  created_at timestamptz not null default now(),
  -- a savings wallet cannot start below zero; the account may (an overdraft)
  check (kind <> 'savings' or opening_balance >= 0),
  unique (id, user_id)
);

-- at most one account wallet per user
create unique index wallets_one_account_idx on public.wallets (user_id) where kind = 'account';
create index wallets_user_idx on public.wallets (user_id);

create table public.savings_moves (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  wallet_id uuid not null,
  direction text not null check (direction in ('deposit', 'withdraw')),
  amount bigint not null check (amount > 0 and amount <= 1000000000000),
  occurred_on date not null,
  note text not null default '' check (length(note) <= 300),
  created_at timestamptz not null default now(),
  foreign key (wallet_id, user_id) references public.wallets (id, user_id) on delete cascade
);

create index savings_moves_wallet_idx on public.savings_moves (wallet_id, occurred_on);
create index savings_moves_user_idx on public.savings_moves (user_id, occurred_on desc);

-- ============================================================ row level security

alter table public.wallets enable row level security;
alter table public.savings_moves enable row level security;

do $$
declare
  t text;
begin
  foreach t in array array['wallets', 'savings_moves']
  loop
    execute format(
      'create policy "own rows: select" on public.%I for select to authenticated
         using (user_id = (select auth.uid()))', t);
    execute format(
      'create policy "own rows: insert" on public.%I for insert to authenticated
         with check (user_id = (select auth.uid()))', t);
    execute format(
      'create policy "own rows: update" on public.%I for update to authenticated
         using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format(
      'create policy "own rows: delete" on public.%I for delete to authenticated
         using (user_id = (select auth.uid()))', t);
  end loop;
end
$$;

-- A wallet's kind and owner never change; its name, opening balance and opening date may
-- (the constraint trigger below re-checks the moves when the last two change).
revoke update on public.wallets from anon, authenticated;
grant update (name, opening_balance, opened_on) on public.wallets to authenticated;

-- ============================================================ savings never below zero

-- Checks one wallet's final state: moves belong to a savings wallet, none is dated before the wallet
-- was opened, and the end-of-day balance is never negative (opening + deposits - withdrawals, in date
-- order; the same day's deposits count before its withdrawals). A wallet that is gone (deleted, or
-- removed with its user) has nothing to check. The row lock serialises concurrent writers.
create function public.check_savings_wallet(p_wallet uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.wallets;
  v_day date;
begin
  select * into w from public.wallets where id = p_wallet for update;
  if not found then
    return;
  end if;
  if w.kind <> 'savings' then
    raise exception 'savings moves belong to a savings wallet' using errcode = '23514';
  end if;
  if exists (select 1 from public.savings_moves where wallet_id = p_wallet and occurred_on < w.opened_on) then
    raise exception 'savings move dated before the wallet was opened' using errcode = '23514';
  end if;
  select d into v_day
    from (
      select d, w.opening_balance + sum(net) over (order by d) as balance
        from (
          select occurred_on as d,
                 sum(case direction when 'deposit' then amount else -amount end) as net
            from public.savings_moves
           where wallet_id = p_wallet
           group by occurred_on
        ) days
    ) running
   where balance < 0
   order by d
   limit 1;
  if found then
    raise exception 'savings balance would go below zero on %', v_day using errcode = '23514';
  end if;
end;
$$;

revoke execute on function public.check_savings_wallet(uuid) from public, anon, authenticated;

create function public.savings_moves_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    perform public.check_savings_wallet(old.wallet_id);
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    perform public.check_savings_wallet(new.wallet_id);
  end if;
  return null;
end;
$$;

create function public.wallets_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- the account wallet has no moves and may open at any balance
  if new.kind = 'savings' then
    perform public.check_savings_wallet(new.id);
  end if;
  return null;
end;
$$;

revoke execute on function public.savings_moves_check() from public, anon, authenticated;
revoke execute on function public.wallets_check() from public, anon, authenticated;

create constraint trigger savings_moves_savings_rule
  after insert or update or delete on public.savings_moves
  deferrable initially deferred
  for each row execute function public.savings_moves_check();

create constraint trigger wallets_savings_rule
  after update of opening_balance, opened_on on public.wallets
  deferrable initially deferred
  for each row execute function public.wallets_check();

-- ============================================================ realtime

do $$
declare
  t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  foreach t in array array['wallets', 'savings_moves'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ============================================================ restore_bundle (0003) with wallets
--
-- Same as 0003, plus: when the bundle has a "wallets" key, the caller's wallets and savings moves
-- are replaced by the bundle's "wallets" and "savingsMoves" (original ids kept, user_id always the
-- caller). The bundle version stays 1; a bundle without the key (a backup made before this
-- migration) keeps the wallets as they are.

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

  -- ------------------------------------------------------------ wipe (children first)
  if v_has_wallets then
    delete from public.savings_moves where user_id = v_uid;
    delete from public.wallets where user_id = v_uid;
  end if;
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

revoke execute on function public.restore_bundle(jsonb) from public, anon;
grant execute on function public.restore_bundle(jsonb) to authenticated;

-- ============================================================ reset_demo_user (0004) clears wallets
--
-- Same as 0004, plus: the demo account's wallets and savings moves are wiped (the seed has none).
-- Grants from 0004 stay (create or replace keeps them).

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
