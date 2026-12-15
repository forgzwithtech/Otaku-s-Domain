-- =====================================================================
-- Otaku's Domain: Cosplay Showdown   (run in Supabase > SQL Editor)
-- Safe to run more than once.
-- =====================================================================

-- 1) PUBLIC STORAGE BUCKET for cosplay photos (5 MB cap, images only)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cosplay-entries', 'cosplay-entries', true, 5242880,
        array['image/webp','image/jpeg','image/png'])
on conflict (id) do update
  set public = true,
      file_size_limit = 5242880,
      allowed_mime_types = array['image/webp','image/jpeg','image/png'];

-- 2) STORAGE POLICIES: a logged-in user can only write inside their OWN folder  <user-id>/...
drop policy if exists "cosplay_insert_own_folder" on storage.objects;
create policy "cosplay_insert_own_folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'cosplay-entries' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "cosplay_update_own_folder" on storage.objects;
create policy "cosplay_update_own_folder" on storage.objects
  for update to authenticated
  using      (bucket_id = 'cosplay-entries' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'cosplay-entries' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "cosplay_delete_own_folder" on storage.objects;
create policy "cosplay_delete_own_folder" on storage.objects
  for delete to authenticated
  using (bucket_id = 'cosplay-entries' and (storage.foldername(name))[1] = auth.uid()::text);

-- 3) LOCK DOWN THE NEW TABLES (run AFTER "dotnet ef database update" has created them).
-- Your .NET API connects as the postgres role, which bypasses RLS, so it keeps working.
-- With RLS on and no policies, nobody can read/write these tables through the public
-- Supabase REST API using the anon key (which would expose WhatsApp numbers + emails).
alter table public."CosplayEntries" enable row level security;
alter table public."CosplayVotes"   enable row level security;
