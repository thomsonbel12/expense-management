-- restore_bundle: atomic replace of the caller's data from an export bundle.
begin;
select plan(18);

-- A = 1111..., B = 2222..., D = demo
insert into auth.users (id, email)
values ('11111111-1111-1111-1111-111111111111', 'a@test.local'),
       ('22222222-2222-2222-2222-222222222222', 'b@test.local'),
       ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'demo@test.local');
update public.profiles set is_demo = true where user_id = 'dddddddd-dddd-dddd-dddd-dddddddddddd';

-- ---------------------------------------------------------------- A's data (as superuser)
update public.profiles set monthly_budget = 8000000 where user_id = '11111111-1111-1111-1111-111111111111';
update public.categories set name = 'Ăn ngoài'
 where user_id = '11111111-1111-1111-1111-111111111111' and system_key = 'an_uong';
insert into public.categories (id, user_id, name, kind, icon)
values ('cccccccc-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'Cà phê', 'expense', '');
insert into public.debts (id, user_id, direction, person, principal, rate_bp, start_date, due_date)
values ('dddddddd-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
        'lent', 'Tuấn', 2000000, 200, '2026-01-01', '2026-06-30');
insert into public.debts (id, user_id, direction, person, principal, rate_bp, start_date, held)
values ('dddddddd-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111',
        'borrowed', 'Mẹ', 300000, 0, '2026-01-02', true);
insert into public.debt_events (id, user_id, debt_id, kind, on_date, amount, interest_part, principal_part)
values ('eeeeeeee-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
        'dddddddd-0000-0000-0000-000000000001', 'payment', '2026-02-01', 500000, 40000, 460000);
insert into public.recurring_items (id, user_id, kind, category_id, amount, day_of_month, note)
values ('ffffffff-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'expense',
        'cccccccc-0000-0000-0000-000000000001', 300000, 31, 'Cà phê tháng');
insert into public.transactions (id, user_id, kind, category_id, amount, occurred_on, note, source, recurring_item_id, debt_event_id)
values
  ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'expense',
   (select id from public.categories where user_id = '11111111-1111-1111-1111-111111111111' and system_key = 'an_uong'),
   35000, '2026-12-16', 'Trà sữa', 'text', null, null),
  ('aaaaaaaa-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'expense',
   'cccccccc-0000-0000-0000-000000000001', 300000, '2026-11-30', '', 'recurring',
   'ffffffff-0000-0000-0000-000000000001', null),
  ('aaaaaaaa-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111', 'income',
   (select id from public.categories where user_id = '11111111-1111-1111-1111-111111111111' and system_key = 'lai_cho_muon'),
   40000, '2026-02-01', 'Lãi Tuấn trả', 'debt', null, 'eeeeeeee-0000-0000-0000-000000000001');

-- Test helpers (rolled back with everything else). Both run as the caller, under RLS.
create function public.test_bundle() returns jsonb language sql security invoker as $$
  select jsonb_build_object(
    'version', 1,
    'exportedAt', '2026-12-16T00:00:00Z',
    'profile', (select jsonb_build_object('monthly_budget', monthly_budget) from public.profiles),
    'categories', (select coalesce(jsonb_agg(to_jsonb(c)), '[]') from public.categories c),
    'transactions', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.transactions t),
    'debts', (select coalesce(jsonb_agg(to_jsonb(d)), '[]') from public.debts d),
    'debtEvents', (select coalesce(jsonb_agg(to_jsonb(e)), '[]') from public.debt_events e),
    'recurringItems', (select coalesce(jsonb_agg(to_jsonb(r)), '[]') from public.recurring_items r))
$$;
create function public.test_snapshot() returns text language sql security invoker as $$
  select concat_ws(' | ',
    (select string_agg(concat_ws(',', id, user_id, name, kind, icon, system_key), ';' order by id) from public.categories),
    (select string_agg(concat_ws(',', id, user_id, kind, category_id, amount, occurred_on, note, source,
                                 recurring_item_id, debt_event_id, created_at), ';' order by id) from public.transactions),
    (select string_agg(concat_ws(',', id, user_id, direction, person, principal, rate_bp, start_date, due_date), ';' order by id) from public.debts),
    (select string_agg(concat_ws(',', id, user_id, debt_id, kind, on_date, amount, interest_part, principal_part), ';' order by id) from public.debt_events),
    (select string_agg(concat_ws(',', id, user_id, kind, category_id, amount, day_of_month, note, active), ';' order by id) from public.recurring_items),
    (select string_agg(coalesce(monthly_budget::text, 'none'), ';') from public.profiles))
$$;
grant execute on function public.test_bundle(), public.test_snapshot() to authenticated;

select is((select prosecdef from pg_proc where proname = 'restore_bundle'), false,
  'restore_bundle is security invoker');
select ok(not has_function_privilege('anon', 'public.restore_bundle(jsonb)', 'execute'),
  'anon cannot call restore_bundle');

-- ---------------------------------------------------------------- act as A: round trip
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

select set_config('test.bundle', public.test_bundle()::text, true);
select set_config('test.before', public.test_snapshot(), true);

-- change things after the "export"
delete from public.transactions where id = 'aaaaaaaa-0000-0000-0000-000000000001';
update public.profiles set monthly_budget = null;
update public.categories set name = 'Ăn uống' where system_key = 'an_uong';
insert into public.categories (name, kind) values ('Mới thêm', 'income');
update public.recurring_items set active = false;

select lives_ok($$select public.restore_bundle(current_setting('test.bundle')::jsonb)$$,
  'A restores the bundle');
select is(public.test_snapshot(), current_setting('test.before'),
  'round trip restores the same rows, ids, links and budget');
select is((select held from public.debts where id = 'dddddddd-0000-0000-0000-000000000002'), true,
  'a held debt stays held after restore');
select is((select due_date from public.debts where id = 'dddddddd-0000-0000-0000-000000000001'), '2026-06-30'::date,
  'a debt due date survives restore');
select is((select count(*)::int from public.categories), 17, '16 system categories plus the custom one');
select is((select count(*)::int from public.categories where name = 'Mới thêm'), 0,
  'a category added after the export is gone');

-- restoring twice is fine (same ids are deleted, then re-inserted)
select lives_ok($$select public.restore_bundle(current_setting('test.bundle')::jsonb)$$,
  'restoring the same bundle again works');
select is(public.test_snapshot(), current_setting('test.before'), 'still the same rows');

-- ---------------------------------------------------------------- failing row leaves data untouched
select throws_ok(
  $$select public.restore_bundle(jsonb_set(current_setting('test.bundle')::jsonb, '{transactions}',
      (current_setting('test.bundle')::jsonb -> 'transactions') || jsonb_build_array(jsonb_build_object(
        'id', 'aaaaaaaa-0000-0000-0000-000000000009', 'kind', 'expense',
        'category_id', '99999999-9999-9999-9999-999999999999', 'amount', 1000,
        'occurred_on', '2026-12-16', 'note', '', 'receipt_path', null, 'source', 'manual',
        'recurring_item_id', null, 'debt_event_id', null))))$$,
  '23503', null, 'a transaction pointing at a missing category fails the restore');
select is(public.test_snapshot(), current_setting('test.before'), 'failed restore leaves the old data untouched');

select throws_ok(
  $$select public.restore_bundle(jsonb_set(current_setting('test.bundle')::jsonb, '{version}', '2'))$$,
  '22023', null, 'version 2 is refused');

-- ---------------------------------------------------------------- B's bundle ends up owned by B
reset role;
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);

-- A's bundle with fresh ids for custom rows and A's user_id on every row; system ids stay A's
select lives_ok(
  $$select public.restore_bundle(replace(replace(replace(replace(replace(current_setting('test.bundle'),
      'aaaaaaaa-0000', 'abababab-0000'), 'cccccccc-0000', 'cbcbcbcb-0000'), 'dddddddd-0000', 'dbdbdbdb-0000'),
      'eeeeeeee-0000', 'ebebebeb-0000'), 'ffffffff-0000', 'fbfbfbfb-0000')::jsonb)$$,
  'B restores a bundle whose rows carry A''s user_id');
select is(
  (select count(*)::int from public.transactions where user_id = '22222222-2222-2222-2222-222222222222'), 3,
  'the transactions belong to B');
select is(
  (select count(*)::int from public.transactions t join public.categories c on c.id = t.category_id
    where c.user_id = '22222222-2222-2222-2222-222222222222'), 3,
  'system category links are re-pointed at B''s own categories');

reset role;
select is(
  (select count(*)::int from public.transactions where user_id = '11111111-1111-1111-1111-111111111111'), 3,
  'A still has A''s transactions');

-- ---------------------------------------------------------------- demo is refused
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}', true);
select throws_ok(
  $$select public.restore_bundle('{"version":1}'::jsonb)$$,
  '42501', null, 'the demo account cannot restore');

select * from finish();
rollback;
