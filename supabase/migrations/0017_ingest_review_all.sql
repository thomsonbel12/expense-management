-- 0017: "Luôn chờ xác nhận". With it on, every bank notice waits in Chờ xác nhận instead of being
-- recorded on its own; the skip words then only label why.
alter table public.profiles add column ingest_review_all boolean not null default false;
grant update (ingest_review_all) on public.profiles to authenticated;
