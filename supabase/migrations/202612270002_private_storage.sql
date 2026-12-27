-- Private media buckets. Every object path begins with its organisation UUID.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('animal-media', 'animal-media', false, 10485760, array['image/jpeg','image/png','image/webp']),
  ('farm-documents', 'farm-documents', false, 20971520, array['application/pdf','image/jpeg','image/png']),
  ('financial-evidence', 'financial-evidence', false, 20971520, array['application/pdf','image/jpeg','image/png'])
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "organisation members read private farm files"
on storage.objects for select to authenticated
using (
  bucket_id in ('animal-media','farm-documents','financial-evidence')
  and exists (
    select 1 from public.memberships m
    where m.organization_id::text = (storage.foldername(name))[1]
      and m.user_id = (select auth.uid()) and m.is_active
  )
);

create policy "farm roles upload private farm files"
on storage.objects for insert to authenticated
with check (
  bucket_id in ('animal-media','farm-documents','financial-evidence')
  and exists (
    select 1 from public.memberships m
    where m.organization_id::text = (storage.foldername(name))[1]
      and m.user_id = (select auth.uid()) and m.is_active
      and m.role in ('owner','admin','farm_manager','veterinarian','worker','finance')
  )
);

create policy "farm roles update private farm files"
on storage.objects for update to authenticated
using (
  bucket_id in ('animal-media','farm-documents','financial-evidence')
  and exists (
    select 1 from public.memberships m
    where m.organization_id::text = (storage.foldername(name))[1]
      and m.user_id = (select auth.uid()) and m.is_active
      and m.role in ('owner','admin','farm_manager','veterinarian','worker','finance')
  )
)
with check (
  bucket_id in ('animal-media','farm-documents','financial-evidence')
  and exists (
    select 1 from public.memberships m
    where m.organization_id::text = (storage.foldername(name))[1]
      and m.user_id = (select auth.uid()) and m.is_active
      and m.role in ('owner','admin','farm_manager','veterinarian','worker','finance')
  )
);

create policy "farm admins delete private farm files"
on storage.objects for delete to authenticated
using (
  bucket_id in ('animal-media','farm-documents','financial-evidence')
  and exists (
    select 1 from public.memberships m
    where m.organization_id::text = (storage.foldername(name))[1]
      and m.user_id = (select auth.uid()) and m.is_active
      and m.role in ('owner','admin','farm_manager')
  )
);
