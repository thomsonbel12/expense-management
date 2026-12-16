-- reset_demo_user: atomic reset of the demo account; default_categories shared with signup.
begin;
select plan(17);

-- A = real user, D = demo
insert into auth.users (id, email)
values ('11111111-1111-1111-1111-111111111111', 'a@test.local'),
       ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'demo@test.local');
update public.profiles set is_demo = true where user_id = 'dddddddd-dddd-dddd-dddd-dddddddddddd';

select set_config('test.seed', $json$
{
  "profile": {"monthly_budget": 8000000},
  "recurringItems": [
    {"ref": "luong", "kind": "income", "category_key": "luong", "amount": 12000000, "day_of_month": 5, "note": "Lương", "active": true}
  ],
  "debts": [
    {"ref": "tuan", "direction": "lent", "person": "Tuấn", "principal": 5000000, "rate_bp": 200, "start_date": "2026-10-03", "note": "Mượn sửa xe"}
  ],
  "debtEvents": [
    {"debt_ref": "tuan", "kind": "payment", "on_date": "2026-11-03", "amount": 1100000, "interest_part": 100000,
     "principal_part": 1000000, "note": "Trả bớt",
     "interest_transaction": {"kind": "income", "category_key": "lai_cho_muon", "amount": 100000, "occurred_on": "2026-11-03", "note": "Lãi Tuấn trả"}}
  ],
  "transactions": [
    {"kind": "income", "category_key": "luong", "amount": 12000000, "occurred_on": "2026-12-05", "note": "Lương", "source": "recurring", "recurring_item_ref": "luong"},
    {"kind": "expense", "category_key": "an_uong", "amount": 35000, "occurred_on": "2026-12-16", "note": "Bánh mì", "source": "text", "recurring_item_ref": null}
  ]
}
$json$, true);

-- Content of D's account without generated ids: rows are named through categories' system keys,
-- debts' person and recurring items' note, so two resets can be compared exactly.
create function pg_temp.demo_state() returns text language sql as $$
  select concat_ws(' | ',
    (select string_agg(concat_ws(',', kind, coalesce(system_key, '-'), name, icon), ';' order by kind, system_key, name)
       from public.categories where user_id = 'dddddddd-dddd-dddd-dddd-dddddddddddd'),
    (select string_agg(concat_ws(',', t.kind, coalesce(c.system_key, c.name), t.amount, t.occurred_on, t.note, t.source,
                                 coalesce(r.note, '-'), coalesce(d.person, '-')), ';'
                       order by t.occurred_on, t.kind, t.amount, t.note)
       from public.transactions t
       join public.categories c on c.id = t.category_id
       left join public.recurring_items r on r.id = t.recurring_item_id
       left join public.debt_events e on e.id = t.debt_event_id
       left join public.debts d on d.id = e.debt_id
      where t.user_id = 'dddddddd-dddd-dddd-dddd-dddddddddddd'),
    (select string_agg(concat_ws(',', direction, person, principal, rate_bp, start_date, note), ';' order by person)
       from public.debts where user_id = 'dddddddd-dddd-dddd-dddd-dddddddddddd'),
    (select string_agg(concat_ws(',', d.person, e.kind, e.on_date, e.amount, e.interest_part, e.principal_part, e.note), ';'
                       order by e.on_date, d.person)
       from public.debt_events e join public.debts d on d.id = e.debt_id
      where e.user_id = 'dddddddd-dddd-dddd-dddd-dddddddddddd'),
    (select string_agg(concat_ws(',', r.kind, c.system_key, r.amount, r.day_of_month, r.note, r.active), ';' order by r.note)
       from public.recurring_items r join public.categories c on c.id = r.category_id
      where r.user_id = 'dddddddd-dddd-dddd-dddd-dddddddddddd'),
    (select coalesce(monthly_budget::text, 'none') from public.profiles where user_id = 'dddddddd-dddd-dddd-dddd-dddddddddddd'),
    (select 'ai:' || count(*) from public.ai_usage where user_id = 'dddddddd-dddd-dddd-dddd-dddddddddddd'))
$$;

-- ---------------------------------------------------------------- privileges and shared defaults
select is((select prosecdef from pg_proc where proname = 'reset_demo_user'), true,
  'reset_demo_user is security definer');
select is((select proconfig from pg_proc where proname = 'reset_demo_user'), array['search_path=""'],
  'reset_demo_user pins search_path to empty');
select ok(not has_function_privilege('authenticated', 'public.reset_demo_user(uuid, jsonb)', 'execute'),
  'authenticated cannot execute reset_demo_user');
select ok(not has_function_privilege('anon', 'public.reset_demo_user(uuid, jsonb)', 'execute'),
  'anon cannot execute reset_demo_user');
select ok(has_function_privilege('service_role', 'public.reset_demo_user(uuid, jsonb)', 'execute'),
  'service_role can execute reset_demo_user');
select is(
  (select array_agg(concat_ws(',', kind, system_key, name, icon) order by system_key)
     from public.categories where user_id = '11111111-1111-1111-1111-111111111111'),
  (select array_agg(concat_ws(',', kind, system_key, name, icon) order by system_key) from public.default_categories()),
  'signup still seeds exactly the default categories');
select is((select count(*)::int from public.default_categories()), 16, '16 default categories');

-- ---------------------------------------------------------------- authenticated is refused
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}', true);
select throws_ok(
  $$ select public.reset_demo_user('dddddddd-dddd-dddd-dddd-dddddddddddd', current_setting('test.seed')::jsonb) $$,
  '42501', null, 'the demo visitor cannot call reset_demo_user');
reset role;

-- ---------------------------------------------------------------- non-demo user refused
set local role service_role;
select throws_ok(
  $$ select public.reset_demo_user('11111111-1111-1111-1111-111111111111', current_setting('test.seed')::jsonb) $$,
  '42501', 'not a demo account', 'a non-demo user is refused');
select throws_ok(
  $$ select public.reset_demo_user('99999999-9999-9999-9999-999999999999', current_setting('test.seed')::jsonb) $$,
  '42501', 'not a demo account', 'an unknown user is refused');
reset role;
select is((select count(*)::int from public.categories where user_id = '11111111-1111-1111-1111-111111111111'), 16,
  'the non-demo user is untouched');

-- ---------------------------------------------------------------- first reset
set local role service_role;
select lives_ok(
  $$ select public.reset_demo_user('dddddddd-dddd-dddd-dddd-dddddddddddd', current_setting('test.seed')::jsonb) $$,
  'service_role resets the demo account');
reset role;
select set_config('test.seeded', pg_temp.demo_state(), true);
select is((select count(*)::int from public.transactions where user_id = 'dddddddd-dddd-dddd-dddd-dddddddddddd'), 3,
  'seed inserted (2 transactions + 1 interest transaction)');

-- ---------------------------------------------------------------- a visitor changes everything they can
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}', true);
update public.categories set name = 'Ăn ngoài', icon = '🍔' where system_key = 'an_uong';
update public.categories set name = 'Tiền công' where system_key = 'luong';
update public.categories set name = 'Lương', icon = 'x' where system_key = 'thuong';  -- clash with a rename back
insert into public.categories (name, kind, icon) values ('Cà phê', 'expense', '☕');
update public.profiles set monthly_budget = 1;
insert into public.transactions (kind, category_id, amount, occurred_on, note, source)
values ('expense', (select id from public.categories where name = 'Cà phê'), 45000, '2026-12-16', 'Highlands', 'text');
insert into public.recurring_items (kind, category_id, amount, day_of_month, note)
values ('expense', (select id from public.categories where name = 'Cà phê'), 300000, 1, 'Cà phê tháng');
delete from public.debts where person = 'Tuấn';
select public.consume_ai_quota('demo', '2026-12-16');
reset role;
select isnt(pg_temp.demo_state(), current_setting('test.seeded'), 'the visitor changed the account');

-- ---------------------------------------------------------------- bad seed: nothing changes
select set_config('test.changed', pg_temp.demo_state(), true);
set local role service_role;
select throws_ok(
  $$ select public.reset_demo_user('dddddddd-dddd-dddd-dddd-dddddddddddd',
       jsonb_set(current_setting('test.seed')::jsonb, '{transactions,1,category_key}', '"khong_co"')) $$,
  '22023', 'unknown category khong_co', 'a seed with an unknown category is refused');
reset role;
select is(pg_temp.demo_state(), current_setting('test.changed'), 'a failed reset leaves the account as it was');

-- ---------------------------------------------------------------- reset restores the seeded state exactly
set local role service_role;
select public.reset_demo_user('dddddddd-dddd-dddd-dddd-dddddddddddd', current_setting('test.seed')::jsonb);
reset role;
select is(pg_temp.demo_state(), current_setting('test.seeded'), 'reset restores exactly the seeded state');

select * from finish();
rollback;
