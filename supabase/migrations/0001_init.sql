-- Ví Hiểu Ý: schema, row level security, default categories, AI quota, storage.
--
-- Ownership rules:
--   * Every user table has user_id (defaults to auth.uid()) and RLS user_id = auth.uid().
--   * Child rows point at parents through composite foreign keys that include user_id,
--     so a row can only reference a parent owned by the same user (FK checks ignore RLS,
--     a plain FK would let a user attach rows to someone else's parent).
--   * transactions / recurring_items reference categories through (id, user_id, kind),
--     so an expense can never sit in an income category.

-- ============================================================ tables

create table public.profiles (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  monthly_budget bigint null check (monthly_budget is null or monthly_budget >= 0),
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (length(btrim(name)) > 0),
  kind text not null check (kind in ('expense', 'income')),
  icon text not null default '',
  system_key text null,
  created_at timestamptz not null default now(),
  unique (user_id, kind, name),
  unique (user_id, system_key),
  unique (id, user_id, kind)
);

create table public.debts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  direction text not null check (direction in ('lent', 'borrowed')),
  person text not null check (length(btrim(person)) > 0),
  principal bigint not null check (principal > 0),
  rate_bp int not null default 0 check (rate_bp >= 0),
  start_date date not null,
  note text not null default '',
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

create table public.debt_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  debt_id uuid not null,
  kind text not null check (kind in ('payment', 'adjustment')),
  on_date date not null,
  amount bigint not null,
  interest_part bigint not null,
  principal_part bigint not null,
  note text not null default '',
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (debt_id, user_id) references public.debts (id, user_id) on delete cascade
);

create table public.recurring_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('expense', 'income')),
  category_id uuid not null,
  amount bigint not null check (amount > 0),
  day_of_month int not null check (day_of_month between 1 and 31),
  note text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (category_id, user_id, kind)
    references public.categories (id, user_id, kind) on delete restrict
);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('expense', 'income')),
  category_id uuid not null,
  amount bigint not null check (amount > 0),
  occurred_on date not null,
  note text not null default '',
  receipt_path text null,
  source text not null check (source in ('text', 'receipt', 'manual', 'recurring', 'debt')),
  recurring_item_id uuid null,
  debt_event_id uuid null,
  created_at timestamptz not null default now(),
  foreign key (category_id, user_id, kind)
    references public.categories (id, user_id, kind) on delete restrict,
  -- Deleting a recurring template keeps the history, only the link is cleared.
  foreign key (recurring_item_id, user_id)
    references public.recurring_items (id, user_id) on delete set null (recurring_item_id),
  foreign key (debt_event_id, user_id)
    references public.debt_events (id, user_id) on delete cascade
);

create table public.ai_usage (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  bucket text not null,
  day date not null,
  count int not null default 0 check (count >= 0),
  created_at timestamptz not null default now(),
  primary key (user_id, bucket, day)
);

create index transactions_user_occurred_on_idx on public.transactions (user_id, occurred_on desc);
create index transactions_category_idx on public.transactions (category_id);
create index transactions_recurring_item_idx on public.transactions (recurring_item_id);
create index transactions_debt_event_idx on public.transactions (debt_event_id);
create index debts_user_idx on public.debts (user_id);
create index debt_events_debt_idx on public.debt_events (debt_id, on_date);
create index recurring_items_user_idx on public.recurring_items (user_id);
create index recurring_items_category_idx on public.recurring_items (category_id);

-- ============================================================ row level security

alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.debts enable row level security;
alter table public.debt_events enable row level security;
alter table public.recurring_items enable row level security;
alter table public.transactions enable row level security;
alter table public.ai_usage enable row level security;

-- Plain own-rows policies for every operation.
do $$
declare
  t text;
begin
  foreach t in array array['profiles', 'debts', 'debt_events', 'recurring_items', 'transactions', 'ai_usage']
  loop
    execute format(
      'create policy "own rows: select" on public.%I for select to authenticated
         using (user_id = (select auth.uid()))', t);
    execute format(
      'create policy "own rows: insert" on public.%I for insert to authenticated
         with check (user_id = (select auth.uid()))', t);
    execute format(
      'create policy "own rows: update" on public.%I for update to authenticated
         using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format(
      'create policy "own rows: delete" on public.%I for delete to authenticated
         using (user_id = (select auth.uid()))', t);
  end loop;
end
$$;

-- Categories: system categories (system_key set) cannot be created or deleted by users,
-- and a user cannot turn a category into / out of a system one.
create policy "own rows: select" on public.categories for select to authenticated
  using (user_id = (select auth.uid()));
create policy "own rows: insert" on public.categories for insert to authenticated
  with check (user_id = (select auth.uid()) and system_key is null);
create policy "own rows: update" on public.categories for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own rows: delete" on public.categories for delete to authenticated
  using (user_id = (select auth.uid()) and system_key is null);

-- Column privileges: users may rename/re-icon categories but not change kind or system_key;
-- profiles are created by the signup trigger and users may only change their budget
-- (is_demo must never be flipped by the demo account itself).
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (monthly_budget) on public.profiles to authenticated;
revoke update on public.categories from anon, authenticated;
grant update (name, icon) on public.categories to authenticated;

-- ============================================================ signup: profile + default categories

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id) values (new.id);

  insert into public.categories (user_id, kind, system_key, name, icon)
  values
    (new.id, 'expense', 'an_uong',       'Ăn uống',       '🍜'),
    (new.id, 'expense', 'di_lai',        'Đi lại',        '⛽'),
    (new.id, 'expense', 'mua_sam',       'Mua sắm',       '🛒'),
    (new.id, 'expense', 'nha_o',         'Nhà ở',         '🏠'),
    (new.id, 'expense', 'dien_nuoc',     'Điện nước',     '💡'),
    (new.id, 'expense', 'gia_dinh',      'Gia đình',      '👪'),
    (new.id, 'expense', 'giai_tri',      'Giải trí',      '🎮'),
    (new.id, 'expense', 'suc_khoe',      'Sức khoẻ',      '💊'),
    (new.id, 'expense', 'hoc_tap',       'Học tập',       '📚'),
    (new.id, 'expense', 'lai_di_vay',    'Lãi đi vay',    '💸'),
    (new.id, 'expense', 'khac_chi',      'Khác',          '📦'),
    (new.id, 'income',  'luong',         'Lương',         '💰'),
    (new.id, 'income',  'lai_tiet_kiem', 'Lãi tiết kiệm', '🏦'),
    (new.id, 'income',  'lai_cho_muon',  'Lãi cho mượn',  '🤝'),
    (new.id, 'income',  'thuong',        'Thưởng',        '🎁'),
    (new.id, 'income',  'khac_thu',      'Khác',          '➕');

  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================ AI quota

-- Users can read their own usage, but only consume_ai_quota may write it.
revoke insert, update, delete on public.ai_usage from anon, authenticated;

-- Atomically counts one AI call for the current user in (bucket, day).
-- Limits are fixed here, not passed by the caller:
--   'user' → 100/day, 'demo' → 300/day, 'demo-session:<id>' → 15/day.
-- Returns false (and counts nothing) when the call would exceed the limit.
create function public.consume_ai_quota(p_bucket text, p_day date)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_limit int;
  v_count int;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if p_day is null then
    raise exception 'p_day is required' using errcode = '22004';
  end if;

  v_limit := case
    when p_bucket = 'user' then 100
    when p_bucket = 'demo' then 300
    when p_bucket like 'demo-session:_%' then 15
  end;
  if v_limit is null then
    raise exception 'unknown AI quota bucket: %', p_bucket using errcode = '22023';
  end if;

  insert into public.ai_usage as u (user_id, bucket, day, count)
  values (v_uid, p_bucket, p_day, 1)
  on conflict (user_id, bucket, day)
    do update set count = u.count + 1
    where u.count < v_limit
  returning u.count into v_count;

  return v_count is not null;
end;
$$;

revoke execute on function public.consume_ai_quota(text, date) from public, anon;
grant execute on function public.consume_ai_quota(text, date) to authenticated;

-- ============================================================ storage

insert into storage.buckets (id, name, public)
values ('receipts', 'receipts', false),
       ('backups', 'backups', false)
on conflict (id) do nothing;

create policy "own folder: select" on storage.objects for select to authenticated
  using (bucket_id in ('receipts', 'backups')
         and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own folder: insert" on storage.objects for insert to authenticated
  with check (bucket_id in ('receipts', 'backups')
              and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own folder: update" on storage.objects for update to authenticated
  using (bucket_id in ('receipts', 'backups')
         and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id in ('receipts', 'backups')
              and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own folder: delete" on storage.objects for delete to authenticated
  using (bucket_id in ('receipts', 'backups')
         and (storage.foldername(name))[1] = (select auth.uid())::text);
