-- receipts bucket: size and type limits (the public demo can upload to it).
begin;
select plan(3);

select is((select public from storage.buckets where id = 'receipts'), false, 'receipts bucket is private');
select is((select file_size_limit from storage.buckets where id = 'receipts'), 2097152::bigint,
  'receipts bucket takes files up to 2 MB');
select is((select allowed_mime_types from storage.buckets where id = 'receipts'), array['image/jpeg']::text[],
  'receipts bucket takes only JPEG');

select * from finish();
rollback;
