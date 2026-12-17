-- Live sync: the tables the client listens to are in the supabase_realtime publication,
-- and the others (ai_usage) are not. Deleted rows must not leak through DELETE events,
-- so replica identity stays at the default (primary key).
begin;
select plan(8);

select ok(exists (select 1 from pg_publication where pubname = 'supabase_realtime'),
  'supabase_realtime publication exists');

select is(
  (select array_agg(tablename::text order by tablename) from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public'
      and tablename in ('transactions', 'debts', 'debt_events', 'categories', 'recurring_items', 'profiles')),
  array['categories', 'debt_events', 'debts', 'profiles', 'recurring_items', 'transactions'],
  'all six synced tables are published');

select is(
  (select count(*)::int from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'ai_usage'),
  0, 'ai_usage is not published');

select is(
  (select relreplident::text from pg_class where oid = 'public.transactions'::regclass),
  'd', 'transactions keeps default replica identity (no full-row DELETE payloads)');
select is(
  (select relreplident::text from pg_class where oid = 'public.debts'::regclass),
  'd', 'debts keeps default replica identity');
select is(
  (select relreplident::text from pg_class where oid = 'public.debt_events'::regclass),
  'd', 'debt_events keeps default replica identity');
select is(
  (select relreplident::text from pg_class where oid = 'public.recurring_items'::regclass),
  'd', 'recurring_items keeps default replica identity');
select is(
  (select relreplident::text from pg_class where oid = 'public.categories'::regclass),
  'd', 'categories keeps default replica identity');

select * from finish();
rollback;
