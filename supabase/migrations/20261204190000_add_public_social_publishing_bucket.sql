insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'studio-social-publishing',
  'studio-social-publishing',
  true,
  52428800,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set name = excluded.name,
    public = true,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "Founder can upload own approved social media"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'studio-social-publishing'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "Founder can manage own social publishing media"
on storage.objects for select to authenticated
using (
  bucket_id = 'studio-social-publishing'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "Founder can update own social publishing media"
on storage.objects for update to authenticated
using (
  bucket_id = 'studio-social-publishing'
  and (storage.foldername(name))[1] = (select auth.uid())::text
)
with check (
  bucket_id = 'studio-social-publishing'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "Founder can delete own social publishing media"
on storage.objects for delete to authenticated
using (
  bucket_id = 'studio-social-publishing'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
