-- 0012: transactions recorded from bank notifications (an iPhone Shortcut posts the text to /api/ingest/bank).

-- A bank-recorded row says so.
alter table public.transactions drop constraint transactions_source_check;
alter table public.transactions
  add constraint transactions_source_check check (source in ('text', 'receipt', 'manual', 'recurring', 'debt', 'bank'));

-- One secret per user for the Shortcut. Only its SHA-256 is kept; the token is shown once when made.
-- The ingest route (service role) looks the user up by hash; the owner may see, make and remove their row.
create table public.ingest_tokens (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);
alter table public.ingest_tokens enable row level security;
create policy "own rows: select" on public.ingest_tokens for select to authenticated using (user_id = (select auth.uid()));
create policy "own rows: insert" on public.ingest_tokens for insert to authenticated with check (user_id = (select auth.uid()));
create policy "own rows: update" on public.ingest_tokens for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own rows: delete" on public.ingest_tokens for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.ingest_tokens from anon;

-- consume_ai_quota for the ingest route, which has no user session: the caller names the user.
-- Service role only. Bucket 'bank' → 200/day.
create function public.consume_bank_quota(p_user uuid, p_day date)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count int;
begin
  if p_user is null or p_day is null then
    raise exception 'p_user and p_day are required' using errcode = '22004';
  end if;
  insert into public.ai_usage as u (user_id, bucket, day, count)
  values (p_user, 'bank', p_day, 1)
  on conflict (user_id, bucket, day)
    do update set count = u.count + 1
    where u.count < 200
  returning u.count into v_count;
  return v_count is not null;
end;
$$;
revoke execute on function public.consume_bank_quota(uuid, date) from public, anon, authenticated;
grant execute on function public.consume_bank_quota(uuid, date) to service_role;
