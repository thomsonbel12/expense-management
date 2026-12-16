-- RLS, signup defaults, AI quota and storage policies.
-- Users A and B are created directly in auth.users; the signup trigger must
-- give each a profile and the 16 default categories.
begin;
select plan(51);

-- A = 1111..., B = 2222...
insert into auth.users (id, email)
values ('11111111-1111-1111-1111-111111111111', 'a@test.local'),
       ('22222222-2222-2222-2222-222222222222', 'b@test.local');

-- ---------------------------------------------------------------- signup defaults
select is(
  (select count(*)::int from public.categories where user_id = '11111111-1111-1111-1111-111111111111'),
  16, 'new user gets 16 default categories');
select is(
  (select count(*)::int from public.categories
    where user_id = '11111111-1111-1111-1111-111111111111' and kind = 'expense' and system_key is not null),
  11, '11 system expense categories');
select is(
  (select count(*)::int from public.categories
    where user_id = '11111111-1111-1111-1111-111111111111' and kind = 'income' and system_key is not null),
  5, '5 system income categories');
select is(
  (select name || ' ' || icon from public.categories
    where user_id = '11111111-1111-1111-1111-111111111111' and system_key = 'an_uong'),
  'Ăn uống 🍜', 'an_uong is Ăn uống 🍜');
select is(
  (select kind || ' ' || name || ' ' || icon from public.categories
    where user_id = '11111111-1111-1111-1111-111111111111' and system_key = 'khac_thu'),
  'income Khác ➕', 'khac_thu is income Khác ➕');
select results_eq(
  $$select monthly_budget, is_demo from public.profiles
     where user_id = '11111111-1111-1111-1111-111111111111'$$,
  $$values (null::bigint, false)$$,
  'new user gets a profile with no budget, not demo');

-- ---------------------------------------------------------------- storage buckets
select results_eq(
  $$select id, public from storage.buckets where id in ('backups', 'receipts') order by id$$,
  $$values ('backups'::text, false), ('receipts'::text, false)$$,
  'receipts and backups buckets exist and are private');

-- Stash A's ids (as superuser) for use while acting as B.
select set_config('test.a_cat', (select id::text from public.categories
  where user_id = '11111111-1111-1111-1111-111111111111' and system_key = 'an_uong'), true);
select set_config('test.a_income_cat', (select id::text from public.categories
  where user_id = '11111111-1111-1111-1111-111111111111' and system_key = 'luong'), true);
select set_config('test.b_cat', (select id::text from public.categories
  where user_id = '22222222-2222-2222-2222-222222222222' and system_key = 'an_uong'), true);

-- ---------------------------------------------------------------- act as A
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

select lives_ok(
  $$insert into public.transactions (kind, category_id, amount, occurred_on, source)
    values ('expense', current_setting('test.a_cat')::uuid, 35000, '2026-12-16', 'text')$$,
  'A inserts own transaction (user_id defaults to auth.uid())');
select is((select count(*)::int from public.transactions), 1, 'A sees own transaction');
select throws_ok(
  $$insert into public.transactions (kind, category_id, amount, occurred_on, source)
    values ('income', current_setting('test.a_cat')::uuid, 1000, '2026-12-16', 'manual')$$,
  '23503', null, 'transaction kind must match its category kind');
select throws_ok(
  $$insert into public.transactions (kind, category_id, amount, occurred_on, source)
    values ('expense', current_setting('test.a_cat')::uuid, 0, '2026-12-16', 'manual')$$,
  '23514', null, 'amount must be > 0');

select lives_ok(
  $$insert into public.debts (id, direction, person, principal, rate_bp, start_date)
    values ('aaaaaaaa-0000-0000-0000-000000000001', 'lent', 'Nam', 5000000, 200, '2026-10-01')$$,
  'A inserts own debt');
select lives_ok(
  $$insert into public.debt_events (id, debt_id, kind, on_date, amount, interest_part, principal_part)
    values ('aaaaaaaa-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001',
            'payment', '2026-11-01', 1100000, 100000, 1000000)$$,
  'A inserts event on own debt');
select lives_ok(
  $$insert into public.transactions (kind, category_id, amount, occurred_on, source, debt_event_id)
    values ('income', current_setting('test.a_income_cat')::uuid, 100000, '2026-11-01', 'debt',
            'aaaaaaaa-0000-0000-0000-000000000002')$$,
  'A inserts interest transaction linked to own debt event');
select lives_ok(
  $$insert into public.recurring_items (id, kind, category_id, amount, day_of_month, note)
    values ('aaaaaaaa-0000-0000-0000-000000000003', 'expense', current_setting('test.a_cat')::uuid,
            2500000, 10, 'Tiền nhà')$$,
  'A inserts own recurring item');
select throws_ok(
  $$insert into public.recurring_items (kind, category_id, amount, day_of_month, note)
    values ('expense', current_setting('test.a_cat')::uuid, 1000, 32, 'x')$$,
  '23514', null, 'day_of_month must be 1..31');

-- System categories cannot be deleted; custom ones can.
with d as (delete from public.categories where system_key = 'khac_chi' returning 1)
select is(count(*)::int, 0, 'A cannot delete a system category') from d;
select lives_ok(
  $$insert into public.categories (kind, name, icon) values ('expense', 'Cà phê', '☕')$$,
  'A adds a custom category');
with d as (delete from public.categories where name = 'Cà phê' returning 1)
select is(count(*)::int, 1, 'A deletes a custom category') from d;
select lives_ok(
  $$with c as (insert into public.categories (kind, name, icon) values ('expense', 'Thú cưng', '🐶') returning id)
    insert into public.transactions (kind, category_id, amount, occurred_on, source)
    select 'expense', id, 50000, '2026-12-15', 'manual' from c$$,
  'A adds a custom category and uses it');
select throws_ok(
  $$delete from public.categories where name = 'Thú cưng'$$,
  '23503', null, 'a category with transactions cannot be deleted');

-- A cannot flip demo flag on own profile, but can set a budget.
with u as (update public.profiles set monthly_budget = 8000000 returning 1)
select is(count(*)::int, 1, 'A sets own monthly budget') from u;
select throws_ok(
  $$update public.profiles set is_demo = true$$,
  '42501', null, 'A cannot change is_demo');

-- AI quota: limits are fixed inside the function.
select is(
  (select count(*)::int from generate_series(1, 100) g
    where public.consume_ai_quota('user', '2026-12-16')),
  100, 'user bucket allows 100 calls a day');
select is(public.consume_ai_quota('user', '2026-12-16'), false, 'user call 101 refused');
select is(public.consume_ai_quota('user', '2026-12-17'), true, 'user quota resets the next day');
select is(
  (select count(*)::int from generate_series(1, 15) g
    where public.consume_ai_quota('demo-session:x', '2026-12-16')),
  15, 'demo-session bucket allows 15 calls');
select is(public.consume_ai_quota('demo-session:x', '2026-12-16'), false, 'demo-session call 16 refused');
select is(
  (select count(*)::int from generate_series(1, 300) g
    where public.consume_ai_quota('demo', '2026-12-16')),
  300, 'demo bucket allows 300 calls a day');
select is(public.consume_ai_quota('demo', '2026-12-16'), false, 'demo call 301 refused');
select throws_ok(
  $$select public.consume_ai_quota('vip', '2026-12-16')$$,
  '22023', null, 'unknown bucket raises');
select throws_ok(
  $$select public.consume_ai_quota('demo-session:', '2026-12-16')$$,
  '22023', null, 'demo-session bucket needs an id');
select throws_ok(
  $$insert into public.ai_usage (bucket, day, count) values ('user', '2026-12-18', 0)$$,
  '42501', null, 'user cannot insert ai_usage rows directly');
select throws_ok(
  $$update public.ai_usage set count = 0$$,
  '42501', null, 'user cannot reset ai_usage directly');
select throws_ok(
  $$delete from public.ai_usage$$,
  '42501', null, 'user cannot delete ai_usage rows directly');
select is(
  (select count from public.ai_usage where bucket = 'user' and day = '2026-12-16'),
  100, 'user can read own usage count');

-- Storage: own prefix only.
select lives_ok(
  $$insert into storage.objects (bucket_id, name) values ('receipts', '11111111-1111-1111-1111-111111111111/r1.jpg')$$,
  'A uploads into own receipts folder');
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('receipts', '22222222-2222-2222-2222-222222222222/r1.jpg')$$,
  '42501', null, 'A cannot upload into B''s receipts folder');

-- ---------------------------------------------------------------- act as B
select set_config('request.jwt.claims',
  '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);

select is((select count(*)::int from public.transactions), 0, 'B sees none of A''s transactions');
with u as (update public.transactions set amount = 1 returning 1)
select is(count(*)::int, 0, 'B update of A''s transaction affects 0 rows') from u;
with d as (delete from public.transactions returning 1)
select is(count(*)::int, 0, 'B delete of A''s transaction affects 0 rows') from d;
select is((select count(*)::int from public.debts) + (select count(*)::int from public.debt_events)
        + (select count(*)::int from public.recurring_items) + (select count(*)::int from public.ai_usage)
        + (select count(*)::int from public.profiles where user_id <> auth.uid())
        + (select count(*)::int from public.categories where user_id <> auth.uid()),
  0, 'B sees none of A''s debts, events, recurring items, quota, profile or categories');
select throws_ok(
  $$insert into public.transactions (user_id, kind, category_id, amount, occurred_on, source)
    values ('11111111-1111-1111-1111-111111111111', 'expense', current_setting('test.a_cat')::uuid,
            1000, '2026-12-16', 'manual')$$,
  '42501', null, 'B cannot insert a transaction with A''s user_id');
select throws_ok(
  $$insert into public.transactions (kind, category_id, amount, occurred_on, source)
    values ('expense', current_setting('test.a_cat')::uuid, 1000, '2026-12-16', 'manual')$$,
  '23503', null, 'B cannot use A''s category');
select throws_ok(
  $$insert into public.debt_events (debt_id, kind, on_date, amount, interest_part, principal_part)
    values ('aaaaaaaa-0000-0000-0000-000000000001', 'payment', '2026-12-01', 1, 0, 1)$$,
  '23503', null, 'B cannot add an event to A''s debt');
select throws_ok(
  $$insert into public.transactions (kind, category_id, amount, occurred_on, source, recurring_item_id)
    values ('expense', current_setting('test.b_cat')::uuid, 1000, '2026-12-16', 'recurring',
            'aaaaaaaa-0000-0000-0000-000000000003')$$,
  '23503', null, 'B cannot link a transaction to A''s recurring item');
select is(public.consume_ai_quota('user', '2026-12-16'), true, 'B has a separate quota');
select is(
  (select count(*)::int from storage.objects where bucket_id = 'receipts'),
  0, 'B cannot list A''s receipts');

-- ---------------------------------------------------------------- back to A: cascades
select set_config('request.jwt.claims',
  '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
select is((select count(*)::int from public.transactions), 3, 'A''s transactions untouched by B');
select lives_ok(
  $$delete from public.debts where id = 'aaaaaaaa-0000-0000-0000-000000000001'$$,
  'A deletes own debt');
select is((select count(*)::int from public.transactions where source = 'debt'), 0,
  'deleting a debt cascades to its events and their interest transactions');

select * from finish();
rollback;
