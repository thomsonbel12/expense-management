-- Ví Hiểu Ý: edit or delete any entry in a debt's history (Sổ nợ).
--
-- replace_debt_events drops the given events (their interest transactions go with them, foreign key
-- cascade) and inserts the replanned ones through commit_entry, in one transaction. The app plans
-- the new events from the old ones; if any event it read is already gone (another tab changed the
-- history), nothing is written and the caller retries on fresh data.

create or replace function public.replace_debt_events(p_drop uuid[], p_plan jsonb)
returns uuid[]
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_count int;
begin
  delete from public.debt_events
   where id = any(p_drop) and user_id = (select auth.uid());
  get diagnostics v_count = row_count;
  if v_count <> coalesce(cardinality(p_drop), 0) then
    raise exception 'debt history changed' using errcode = '40001';
  end if;
  return public.commit_entry(p_plan);
end;
$$;

revoke execute on function public.replace_debt_events(uuid[], jsonb) from public, anon;
grant execute on function public.replace_debt_events(uuid[], jsonb) to authenticated;
