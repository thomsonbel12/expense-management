-- 0012: ingest tokens are private to their owner; consume_bank_quota is for the service role only.
begin;
select plan(6);

insert into auth.users (id, email)
values ('11111111-1111-1111-1111-111111111111', 'a@test.local'),
       ('22222222-2222-2222-2222-222222222222', 'b@test.local');
insert into public.ingest_tokens (user_id, token_hash)
values ('22222222-2222-2222-2222-222222222222', repeat('b', 64));

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

select is((select count(*)::int from public.ingest_tokens), 0, 'A cannot see B''s token');
select lives_ok($$insert into public.ingest_tokens (token_hash) values (repeat('a', 64))$$, 'A makes its own token');
select throws_ok($$insert into public.ingest_tokens (user_id, token_hash) values ('22222222-2222-2222-2222-222222222222', repeat('c', 64))$$,
  '42501', null, 'A cannot write a token for B');
select throws_ok($$select public.consume_bank_quota('11111111-1111-1111-1111-111111111111', current_date)$$,
  '42501', null, 'users cannot spend the bank quota');

reset role;
set local role service_role;
select is(public.consume_bank_quota('11111111-1111-1111-1111-111111111111', current_date), true, 'service role spends one');
select is((select count from public.ai_usage where bucket = 'bank'), 1, 'counted in ai_usage under bank');

select * from finish();
rollback;
