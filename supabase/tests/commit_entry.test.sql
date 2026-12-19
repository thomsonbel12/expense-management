-- commit_entry: atomic insert of a planCommit plan, under the caller's RLS.
begin;
select plan(20);

insert into auth.users (id, email)
values ('11111111-1111-1111-1111-111111111111', 'a@test.local'),
       ('22222222-2222-2222-2222-222222222222', 'b@test.local');

select set_config('test.a_an_uong', (select id::text from public.categories
  where user_id = '11111111-1111-1111-1111-111111111111' and system_key = 'an_uong'), true);
select set_config('test.a_lai_cho_muon', (select id::text from public.categories
  where user_id = '11111111-1111-1111-1111-111111111111' and system_key = 'lai_cho_muon'), true);
select set_config('test.b_lai_cho_muon', (select id::text from public.categories
  where user_id = '22222222-2222-2222-2222-222222222222' and system_key = 'lai_cho_muon'), true);

-- B's debt (inserted as superuser) for the cross-user check.
insert into public.debts (id, user_id, direction, person, principal, rate_bp, start_date)
values ('bbbbbbbb-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222',
        'lent', 'Lan', 1000000, 0, '2026-01-01');

select ok(not has_function_privilege('anon', 'public.commit_entry(jsonb)', 'execute'),
  'anon cannot call commit_entry');
select is((select prosecdef from pg_proc where proname = 'commit_entry'), false,
  'commit_entry is security invoker');

-- ---------------------------------------------------------------- act as A
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

select lives_ok(
  format($$select public.commit_entry('{"transactions":[{"kind":"expense","category_id":"%s","amount":35000,
    "occurred_on":"2026-12-16","note":"Trà sữa","receipt_path":null,"source":"text","recurring_item_id":null}]}')$$,
    current_setting('test.a_an_uong')),
  'A commits a plain transaction');
select results_eq(
  $$select user_id::text, amount, source, note from public.transactions$$,
  $$values ('11111111-1111-1111-1111-111111111111', 35000::bigint, 'text', 'Trà sữa')$$,
  'transaction belongs to A');

select lives_ok(
  $$select public.commit_entry('{"debts":[{"direction":"lent","person":" Tuấn ","principal":2000000,
    "rate_bp":200,"start_date":"2026-01-01","note":"","due_date":"2026-06-30"}]}')$$,
  'A opens a debt');
select is((select due_date from public.debts where person = 'Tuấn'), '2026-06-30'::date, 'debt keeps its due date');
select results_eq(
  $$select person, principal, rate_bp from public.debts$$,
  $$values ('Tuấn', 2000000::bigint, 200)$$,
  'debt stored with trimmed person; A sees only own debts');
select is((select count(*)::int from public.transactions), 1, 'opening a debt adds no transaction');

select set_config('test.debt', (select id::text from public.debts where person = 'Tuấn'), true);

select lives_ok(
  format($$select public.commit_entry('{"debtEvents":[{"debt_id":"%s","kind":"payment","on_date":"2026-02-01",
    "amount":500000,"interest_part":40000,"principal_part":460000,"note":"",
    "interest_transaction":{"kind":"income","category_id":"%s","amount":40000,"occurred_on":"2026-02-01","note":"Lãi Tuấn trả"}}]}')$$,
    current_setting('test.debt'), current_setting('test.a_lai_cho_muon')),
  'A records a payment with interest');
select is(
  (select cardinality(public.commit_entry('{}'::jsonb))), 0, 'an empty plan inserts nothing');
select is(
  (select array_length(public.commit_entry(format('{"transactions":[{"kind":"expense","category_id":"%s","amount":1000,
    "occurred_on":"2026-12-16","note":"","receipt_path":null,"source":"manual","recurring_item_id":null}]}',
    current_setting('test.a_an_uong'))::jsonb), 1)),
  1, 'returns the inserted transaction id');
delete from public.transactions where source = 'manual';
select results_eq(
  $$select e.amount, e.interest_part, t.amount, t.source, t.kind
      from public.debt_events e join public.transactions t on t.debt_event_id = e.id$$,
  $$values (500000::bigint, 40000::bigint, 40000::bigint, 'debt', 'income')$$,
  'event and its linked interest transaction');

-- Interest transaction pointing at B's category fails → the event is rolled back too.
select throws_ok(
  format($$select public.commit_entry('{"debtEvents":[{"debt_id":"%s","kind":"payment","on_date":"2026-03-01",
    "amount":100000,"interest_part":30800,"principal_part":69200,"note":"",
    "interest_transaction":{"kind":"income","category_id":"%s","amount":30800,"occurred_on":"2026-03-01","note":""}}]}')$$,
    current_setting('test.debt'), current_setting('test.b_lai_cho_muon')),
  '23503', null, 'interest in another user''s category is refused');
select is((select count(*)::int from public.debt_events), 1, 'failed commit leaves no partial event');

select throws_ok(
  $$select public.commit_entry('{"debtEvents":[{"debt_id":"bbbbbbbb-0000-0000-0000-000000000001","kind":"payment",
    "on_date":"2026-02-01","amount":1000,"interest_part":0,"principal_part":1000,"note":"","interest_transaction":null}]}')$$,
  '23503', null, 'A cannot add an event to B''s debt');

select throws_ok(
  format($$select public.commit_entry('{"transactions":[{"kind":"income","category_id":"%s","amount":1,
    "occurred_on":"2026-12-16","note":"","receipt_path":null,"source":"debt","recurring_item_id":null}]}')$$,
    current_setting('test.a_lai_cho_muon')),
  '22023', null, 'plain transactions cannot claim source debt');

-- A waiver is an adjustment event with no cash and no transaction.
select lives_ok(
  format($$select public.commit_entry('{"debtEvents":[{"debt_id":"%s","kind":"adjustment","on_date":"2026-03-01",
    "amount":10000,"interest_part":10000,"principal_part":0,"note":"bỏ lãi","interest_transaction":null}]}')$$,
    current_setting('test.debt')),
  'A records a waiver (adjustment event)');
select is((select count(*)::int from public.transactions where source = 'debt'), 1,
  'a waiver adds no transaction');
delete from public.debt_events where kind = 'payment';
select is((select count(*)::int from public.transactions where source = 'debt'), 0,
  'deleting a payment event cascades its interest transaction');

-- ---------------------------------------------------------------- anonymous
reset role;
set local role anon;
select throws_ok(
  $$select public.commit_entry('{}')$$,
  '42501', null, 'anon is refused');

select * from finish();
rollback;
