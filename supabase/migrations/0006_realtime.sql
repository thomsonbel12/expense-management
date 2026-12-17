-- Ví Hiểu Ý: live sync across tabs/devices (Supabase Realtime, postgres_changes).
--
-- The client (src/components/LiveSync.tsx) only uses these events as a "something changed"
-- signal, then re-fetches through the normal RLS-protected server path; payloads are ignored.
--
-- What Realtime delivers (verified against the local stack):
--   * INSERT / UPDATE: authorised per subscriber through RLS (user_id = auth.uid()), and the
--     client additionally filters user_id=eq.<uid>. Other users never receive them.
--   * DELETE: Realtime cannot apply RLS to deletes, and cannot filter on columns that are not in
--     the old record. With the default replica identity (primary key) the old record is just
--     { id }, so a DELETE reaches every authenticated subscriber of the table but carries
--     nothing except the primary key: a random uuid, except for profiles, whose key is the
--     user's auth uuid (only emitted when an account is deleted and the row cascades away). We deliberately do NOT set `replica identity full`: that
--     would put the whole deleted row (amount, note, ...) into the event, and since DELETE is
--     not RLS-filtered any signed-in user could read other users' deleted rows by subscribing
--     without a filter. So the client listens to DELETE unfiltered (leaks: "some row was
--     deleted", its uuid) and ignores it unless it triggers a refresh; a refresh is harmless.
--   * Cascades (e.g. deleting a debt removes its debt_events) emit their own DELETE events.
--
-- Idempotent; guarded because the supabase_realtime publication may not exist in some setups.
do $$
declare
  t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  foreach t in array array['transactions', 'debts', 'debt_events', 'categories', 'recurring_items', 'profiles'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
