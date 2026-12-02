drop policy if exists "Players read their own receipts" on storage.objects;
create policy "Players read their own receipts" on storage.objects for select to authenticated
using (
  bucket_id = 'expense-receipts'
  and (storage.foldername(name))[1] = 'claims'
  and (storage.foldername(name))[2] = (select auth.uid()::text)
);

drop policy if exists "Anyone uploads registration photos" on storage.objects;
create policy "Anyone uploads registration photos" on storage.objects for insert to anon, authenticated
with check (
  bucket_id = 'player-files'
  and name ~ '^registrations/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp)$'
);