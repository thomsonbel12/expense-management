-- Ví Hiểu Ý: limit what the receipts bucket accepts.
-- The app shrinks every photo to at most 1568 px and re-encodes it as JPEG (quality 0.8)
-- before upload (src/lib/image/compress.ts), which comes out well under 1 MB; 2 MB leaves
-- room for noisy photos while stopping anyone (the public demo included) from parking
-- large or non-image files here.
update storage.buckets
set file_size_limit = 2097152,
    allowed_mime_types = array['image/jpeg']
where id = 'receipts';
