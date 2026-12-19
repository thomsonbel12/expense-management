-- Wallets and savings moves: RLS isolation, constraints, the savings-never-below-zero rule,
-- realtime publication, restore_bundle round trip and the demo reset.
begin;
select plan(59);

-- A = 1111..., B = 2222..., D = demo
insert into auth.users (id, email)
values ('11111111-1111-1111-1111-111111111111', 'a@test.local'),
       ('22222222-2222-2222-2222-222222222222', 'b@test.local'),
       ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'demo@test.local');
update public.profiles set is_demo = true where user_id = 'dddddddd-dddd-dddd-dddd-dddddddddddd';

-- Runs a statement, then fires the deferred savings rule (as a commit would) and returns 'ok' or
-- the SQLSTATE of the failure. It always rolls back what it did, so every case starts from the same data.
create function public.test_try(p_sql text) returns text language plpgsql as $$
begin
  execute p_sql;
  execute 'set constraints all immediate';
  raise exception 'rolled back' using errcode = 'P0099';
exception
  when sqlstate 'P0099' then return 'ok';
  when others then return sqlstate;
end $$;
grant execute on function public.test_try(text) to authenticated;

select ok((select relrowsecurity from pg_class where oid = 'public.wallets'::regclass), 'RLS is on for wallets');
select ok((select relrowsecurity from pg_class where oid = 'public.savings_moves'::regclass), 'RLS is on for savings_moves');

-- ---------------------------------------------------------------- A creates wallets
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

insert into public.wallets (id, kind, name, opening_balance, opened_on) values
  ('a0000000-0000-0000-0000-000000000001', 'account', 'Tài khoản', 12400000, '2026-12-01'),
  ('a0000000-0000-0000-0000-000000000002', 'savings', 'Tiết kiệm', 30000000, '2026-12-01'),
  ('a0000000-0000-0000-0000-000000000003', 'savings', 'Mua xe', 0, '2026-12-01');
select is((select count(*)::int from public.wallets), 3, 'A has one account and two savings wallets');
select is((select user_id::text from public.wallets where kind = 'account'), '11111111-1111-1111-1111-111111111111',
  'user_id defaults to the caller');

select is(public.test_try($$insert into public.wallets (kind, name, opening_balance, opened_on) values ('account', 'Thứ hai', 0, '2026-12-01')$$),
  '23505', 'a second account wallet is refused');
select is(public.test_try($$insert into public.wallets (kind, name, opening_balance, opened_on) values ('savings', 'Âm', -1, '2026-12-01')$$),
  '23514', 'a savings wallet cannot open below zero');
select is(public.test_try($$insert into public.wallets (kind, name, opening_balance, opened_on) values ('other', 'x', 0, '2026-12-01')$$),
  '23514', 'unknown wallet kind refused');
select is(public.test_try($$insert into public.wallets (kind, name, opening_balance, opened_on) values ('savings', '   ', 0, '2026-12-01')$$),
  '23514', 'blank name refused');
select is(public.test_try(format($$insert into public.wallets (kind, name, opening_balance, opened_on) values ('savings', %L, 0, '2026-12-01')$$, repeat('x', 41))),
  '23514', 'a 41 character name is refused');
select is(public.test_try($$insert into public.wallets (kind, name, opening_balance, opened_on) values ('savings', 'Tỉ', 1000000000001, '2026-12-01')$$),
  '23514', 'opening balance above 10^12 refused');

-- ---------------------------------------------------------------- moves
insert into public.savings_moves (id, wallet_id, direction, amount, occurred_on, note) values
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002', 'deposit', 5000000, '2026-12-05', 'Lương'),
  ('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000002', 'withdraw', 3000000, '2026-12-10', 'Rút ruột');
select is(public.test_try('select 1'), 'ok', 'valid moves pass the commit-time check');
-- the same check, run for real as a commit would
set constraints all immediate;
set constraints all deferred;

select is(public.test_try($$insert into public.savings_moves (wallet_id, direction, amount, occurred_on) values ('a0000000-0000-0000-0000-000000000002', 'deposit', 0, '2026-12-11')$$),
  '23514', 'amount 0 refused');
select is(public.test_try($$insert into public.savings_moves (wallet_id, direction, amount, occurred_on) values ('a0000000-0000-0000-0000-000000000002', 'deposit', -5, '2026-12-11')$$),
  '23514', 'negative amount refused');
select is(public.test_try($$insert into public.savings_moves (wallet_id, direction, amount, occurred_on) values ('a0000000-0000-0000-0000-000000000002', 'transfer', 5, '2026-12-11')$$),
  '23514', 'unknown direction refused');
select is(public.test_try(format($$insert into public.savings_moves (wallet_id, direction, amount, occurred_on, note) values ('a0000000-0000-0000-0000-000000000002', 'deposit', 5, '2026-12-11', %L)$$, repeat('n', 301))),
  '23514', 'a 301 character note is refused');
-- withdrawing more than the balance fails at commit; the balance is 30m + 5m - 3m = 32m
select is(public.test_try($$insert into public.savings_moves (wallet_id, direction, amount, occurred_on) values ('a0000000-0000-0000-0000-000000000002', 'withdraw', 32000001, '2026-12-11')$$),
  '23514', 'overdrawing a savings wallet is refused');
select is(public.test_try($$insert into public.savings_moves (wallet_id, direction, amount, occurred_on) values ('a0000000-0000-0000-0000-000000000002', 'withdraw', 32000000, '2026-12-11')$$),
  'ok', 'withdrawing exactly the balance is fine');
select is(public.test_try($$insert into public.savings_moves (wallet_id, direction, amount, occurred_on) values ('a0000000-0000-0000-0000-000000000003', 'withdraw', 1, '2026-12-11')$$),
  '23514', 'an empty wallet cannot be withdrawn from');
-- same-day deposit then withdraw of the same amount is fine (deposits count first within a day)
select is(public.test_try($$insert into public.savings_moves (wallet_id, direction, amount, occurred_on) values
  ('a0000000-0000-0000-0000-000000000003', 'withdraw', 700, '2026-12-12'), ('a0000000-0000-0000-0000-000000000003', 'deposit', 700, '2026-12-12')$$),
  'ok', 'a deposit and a withdrawal of the same amount on one day pass in either insert order');

-- interest (migration 0014): + savings; adjust: − savings, never below zero; auto only on interest
select is(public.test_try($$insert into public.savings_moves (wallet_id, direction, amount, occurred_on) values
  ('a0000000-0000-0000-0000-000000000003', 'interest', 5, '2026-12-11'), ('a0000000-0000-0000-0000-000000000003', 'withdraw', 5, '2026-12-11')$$),
  'ok', 'interest adds to the wallet and can be withdrawn');
select is(public.test_try($$insert into public.savings_moves (wallet_id, direction, amount, occurred_on) values ('a0000000-0000-0000-0000-000000000003', 'adjust', 1, '2026-12-11')$$),
  '23514', 'an adjustment cannot take a wallet below zero');
select is(public.test_try($$insert into public.savings_moves (wallet_id, direction, amount, occurred_on, auto) values ('a0000000-0000-0000-0000-000000000002', 'deposit', 1, '2026-12-11', true)$$),
  '23514', 'only interest rows can be auto');
select is(public.test_try($$update public.wallets set rate_bp = 400, accrued_on = '2026-12-19' where id = 'a0000000-0000-0000-0000-000000000002'$$),
  'ok', 'a savings wallet takes a rate');
select is(public.test_try($$update public.wallets set rate_bp = 400 where id = 'a0000000-0000-0000-0000-000000000001'$$),
  '23514', 'the account cannot have a rate');
select is(public.test_try($$update public.wallets set rate_bp = 0 where id = 'a0000000-0000-0000-0000-000000000002'$$),
  '23514', 'a rate of 0 is refused');

-- before the wallet was opened
select is(public.test_try($$insert into public.savings_moves (wallet_id, direction, amount, occurred_on) values ('a0000000-0000-0000-0000-000000000002', 'deposit', 100, '2026-11-30')$$),
  '23514', 'a move dated before the wallet opened is refused');

-- editing and deleting re-check later days
select is(public.test_try($$delete from public.savings_moves where id = 'b0000000-0000-0000-0000-000000000001'$$),
  'ok', 'deleting the 5m deposit keeps 30m - 3m >= 0');
select is(public.test_try($$insert into public.savings_moves (wallet_id, direction, amount, occurred_on) values ('a0000000-0000-0000-0000-000000000002', 'withdraw', 29000000, '2026-12-11');
  delete from public.savings_moves where id = 'b0000000-0000-0000-0000-000000000001'$$),
  '23514', 'deleting a deposit that later withdrawals depend on is refused');
select is(public.test_try($$update public.savings_moves set amount = 35000001 where id = 'b0000000-0000-0000-0000-000000000002'$$),
  '23514', 'raising a withdrawal above the balance is refused');
select is(public.test_try($$update public.savings_moves set occurred_on = '2026-11-01' where id = 'b0000000-0000-0000-0000-000000000002'$$),
  '23514', 'moving a withdrawal before the opening date is refused');
select is(public.test_try($$insert into public.savings_moves (wallet_id, direction, amount, occurred_on) values ('a0000000-0000-0000-0000-000000000002', 'withdraw', 30000000, '2026-12-01');
  update public.wallets set opening_balance = 29000000 where id = 'a0000000-0000-0000-0000-000000000002'$$),
  '23514', 'lowering the opening balance below what was withdrawn is refused');
select is(public.test_try($$update public.wallets set opened_on = '2026-12-08' where id = 'a0000000-0000-0000-0000-000000000002'$$),
  '23514', 'opening the wallet after an existing move is refused');
select is(public.test_try($$update public.wallets set name = 'Tiết kiệm lớn' where id = 'a0000000-0000-0000-0000-000000000002'$$),
  'ok', 'renaming a wallet is fine');
select is(public.test_try($$update public.wallets set kind = 'account' where id = 'a0000000-0000-0000-0000-000000000003'$$),
  '42501', 'a wallet kind cannot be changed');
select is(public.test_try($$update public.wallets set user_id = '22222222-2222-2222-2222-222222222222' where id = 'a0000000-0000-0000-0000-000000000003'$$),
  '42501', 'a wallet cannot be given to someone else');

-- an account wallet cannot hold savings moves
select is(public.test_try($$insert into public.savings_moves (wallet_id, direction, amount, occurred_on) values ('a0000000-0000-0000-0000-000000000001', 'deposit', 100, '2026-12-11')$$),
  '23514', 'savings moves cannot point at the account wallet');

-- a negative account opening balance is allowed
select is(public.test_try($$update public.wallets set opening_balance = -500000 where kind = 'account'$$), 'ok',
  'the account may open negative');
-- ---------------------------------------------------------------- B cannot see or touch A's rows
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
select is((select count(*)::int from public.wallets), 0, 'B sees none of A''s wallets');
select is((select count(*)::int from public.savings_moves), 0, 'B sees none of A''s moves');
select is(public.test_try($$insert into public.savings_moves (wallet_id, direction, amount, occurred_on) values ('a0000000-0000-0000-0000-000000000002', 'deposit', 1, '2026-12-11')$$),
  '23503', 'B cannot attach a move to A''s wallet');
select is(public.test_try($$insert into public.wallets (user_id, kind, name, opening_balance, opened_on) values ('11111111-1111-1111-1111-111111111111', 'savings', 'x', 0, '2026-12-01')$$),
  '42501', 'B cannot create a wallet for A');
update public.wallets set name = 'hack' where id = 'a0000000-0000-0000-0000-000000000002';
delete from public.wallets where id = 'a0000000-0000-0000-0000-000000000002';
-- B has its own account wallet, independent of A's
insert into public.wallets (kind, name, opening_balance, opened_on) values ('account', 'Của B', 1, '2026-12-01');
select is((select count(*)::int from public.wallets), 1, 'B has its own account wallet');
reset role;
select is((select name from public.wallets where id = 'a0000000-0000-0000-0000-000000000002'), 'Tiết kiệm',
  'B''s update and delete did not touch A''s wallet');

-- ---------------------------------------------------------------- deleting a wallet takes its moves
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
insert into public.savings_moves (wallet_id, direction, amount, occurred_on) values ('a0000000-0000-0000-0000-000000000003', 'deposit', 700, '2026-12-12');
set constraints all immediate;
set constraints all deferred;
delete from public.wallets where id = 'a0000000-0000-0000-0000-000000000003';
set constraints all immediate;
set constraints all deferred;
select is((select count(*)::int from public.savings_moves where wallet_id = 'a0000000-0000-0000-0000-000000000003'), 0,
  'deleting a wallet takes its moves (the app refuses it earlier while it has moves)');
reset role;

-- ---------------------------------------------------------------- realtime
select is(
  (select array_agg(tablename::text order by tablename) from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename in ('wallets', 'savings_moves')),
  array['savings_moves', 'wallets'], 'both tables are in the supabase_realtime publication');
select is((select relreplident::text from pg_class where oid = 'public.wallets'::regclass), 'd',
  'wallets keeps default replica identity');
select is((select relreplident::text from pg_class where oid = 'public.savings_moves'::regclass), 'd',
  'savings_moves keeps default replica identity');

-- ---------------------------------------------------------------- restore_bundle round trip
create function public.test_bundle() returns jsonb language sql security invoker as $$
  select jsonb_build_object(
    'version', 1,
    'exportedAt', '2026-12-16T00:00:00Z',
    'profile', (select jsonb_build_object('monthly_budget', monthly_budget) from public.profiles),
    'categories', (select coalesce(jsonb_agg(to_jsonb(c)), '[]') from public.categories c),
    'transactions', '[]'::jsonb, 'debts', '[]'::jsonb, 'debtEvents', '[]'::jsonb, 'recurringItems', '[]'::jsonb,
    'wallets', (select coalesce(jsonb_agg(to_jsonb(w)), '[]') from public.wallets w),
    'savingsMoves', (select coalesce(jsonb_agg(to_jsonb(m)), '[]') from public.savings_moves m))
$$;
create function public.test_wallet_snapshot() returns text language sql security invoker as $$
  select concat_ws(' | ',
    (select string_agg(concat_ws(',', id, user_id, kind, name, opening_balance, opened_on, created_at), ';' order by id) from public.wallets),
    (select string_agg(concat_ws(',', id, user_id, wallet_id, direction, amount, occurred_on, note, created_at), ';' order by id) from public.savings_moves))
$$;
grant execute on function public.test_bundle(), public.test_wallet_snapshot() to authenticated;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
select set_config('test.bundle', public.test_bundle()::text, true);
select set_config('test.before', public.test_wallet_snapshot(), true);
select is(jsonb_array_length(current_setting('test.bundle')::jsonb -> 'wallets'), 2, 'the export carries A''s 2 remaining wallets');

-- change things after the "export"
update public.wallets set name = 'Đổi tên' where kind = 'savings';
insert into public.savings_moves (wallet_id, direction, amount, occurred_on) values ('a0000000-0000-0000-0000-000000000002', 'deposit', 7, '2026-12-14');
delete from public.wallets where kind = 'account';

select lives_ok($$select public.restore_bundle(current_setting('test.bundle')::jsonb)$$, 'A restores the bundle');
set constraints all immediate;
set constraints all deferred;
select is(public.test_wallet_snapshot(), current_setting('test.before'), 'round trip restores the same wallets and moves, ids and dates');

-- moves listed withdraw-first and before their deposits still restore: only the final state is checked
select lives_ok(
  $$select public.restore_bundle(jsonb_set(current_setting('test.bundle')::jsonb, '{savingsMoves}',
      (select jsonb_agg(m order by m ->> 'direction' desc) from jsonb_array_elements(current_setting('test.bundle')::jsonb -> 'savingsMoves') m)))$$,
  'move order inside the bundle does not matter');
set constraints all immediate;
set constraints all deferred;

-- an old backup (no wallets key) leaves the wallets alone
select lives_ok(
  $$select public.restore_bundle(current_setting('test.bundle')::jsonb - 'wallets' - 'savingsMoves')$$,
  'a bundle without wallets restores');
select is(public.test_wallet_snapshot(), current_setting('test.before'), 'and keeps the existing wallets and moves');

-- a bundle that overdraws is refused as a whole
select is(
  public.test_try($$select public.restore_bundle(jsonb_set(current_setting('test.bundle')::jsonb, '{savingsMoves}',
      (current_setting('test.bundle')::jsonb -> 'savingsMoves') || jsonb_build_array(jsonb_build_object(
        'id', 'b0000000-0000-0000-0000-000000000009', 'wallet_id', 'a0000000-0000-0000-0000-000000000002',
        'direction', 'withdraw', 'amount', 99000000000, 'occurred_on', '2026-12-15', 'note', ''))))$$),
  '23514', 'a bundle that overdraws a savings wallet fails the restore (at commit)');
select is(public.test_wallet_snapshot(), current_setting('test.before'), 'a failed restore leaves the wallets as they were');
reset role;

-- ---------------------------------------------------------------- demo reset clears wallets
insert into public.wallets (kind, name, opening_balance, opened_on) values ('savings', 'Demo', 100, '2026-12-01');
update public.wallets set user_id = 'dddddddd-dddd-dddd-dddd-dddddddddddd' where name = 'Demo';
insert into public.savings_moves (user_id, wallet_id, direction, amount, occurred_on)
select user_id, id, 'deposit', 5, '2026-12-02' from public.wallets where name = 'Demo';
select is((select count(*)::int from public.savings_moves where user_id = 'dddddddd-dddd-dddd-dddd-dddddddddddd'), 1, 'demo has a move');
set local role service_role;
select lives_ok($$select public.reset_demo_user('dddddddd-dddd-dddd-dddd-dddddddddddd', '{"profile":{"monthly_budget":1}}'::jsonb)$$,
  'the demo reset runs');
reset role;
select is((select count(*)::int from public.wallets where user_id = 'dddddddd-dddd-dddd-dddd-dddddddddddd')
        + (select count(*)::int from public.savings_moves where user_id = 'dddddddd-dddd-dddd-dddd-dddddddddddd'), 0,
  'the demo reset clears wallets and moves');
select is((select count(*)::int from public.wallets where user_id = '11111111-1111-1111-1111-111111111111'), 2,
  'and leaves other users alone');

select * from finish();
rollback;
