-- 0015: "Chờ xác nhận". A bank notice that mentions a skip word (MoMo, tiết kiệm…) may be a top-up
-- between the user's own accounts or a real payment; it waits here until the user picks a category,
-- a savings wallet, or Bỏ qua. The ingest route (service role) inserts; the owner reads and deletes.
create table public.bank_pending (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('income', 'expense')),
  amount bigint not null check (amount > 0 and amount <= 1000000000000),
  occurred_on date not null,
  note text not null default '' check (length(note) <= 300),
  word text not null default '' check (length(word) <= 60),
  created_at timestamptz not null default now()
);
create index bank_pending_user_idx on public.bank_pending (user_id, created_at desc);
alter table public.bank_pending enable row level security;
create policy "own rows: select" on public.bank_pending for select to authenticated using (user_id = (select auth.uid()));
create policy "own rows: delete" on public.bank_pending for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.bank_pending from anon;
revoke insert, update on public.bank_pending from authenticated;

-- a notice that lands while Trang chính is open shows up without a reload (LiveSync)
do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'bank_pending'
  ) then
    alter publication supabase_realtime add table public.bank_pending;
  end if;
end $$;
