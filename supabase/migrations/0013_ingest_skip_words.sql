-- 0013: words that mark a bank notice as a transfer between the user's own accounts (MoMo top-up,
-- savings withdrawal, own name): /api/ingest/bank skips those instead of recording income or expense.
alter table public.profiles
  add column ingest_skip_words text[] not null default array['momo', 'tiet kiem', 'tat toan', 'tien gui']
  check (cardinality(ingest_skip_words) <= 30);
grant update (ingest_skip_words) on public.profiles to authenticated;
