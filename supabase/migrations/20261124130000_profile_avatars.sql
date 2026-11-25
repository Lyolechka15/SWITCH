begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profile-avatars', 'profile-avatars', false, 5242880, array['image/jpeg','image/png','image/webp']);

create policy switch_avatars_read on storage.objects
for select to authenticated
using (
  bucket_id = 'profile-avatars' and
  (select auth.uid()) is not null and
  (
    pg_catalog.split_part(name, '/', 1) = (select auth.uid())::text
    or case when name ~ '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/[A-Za-z0-9_-]{1,100}\.(jpeg|jpg|png|webp)$'
      then exists (
        select 1
        from public.get_directory_profile(pg_catalog.split_part(name, '/', 1)::uuid) p
        where p.avatar_path = name
      )
      else false
    end
  )
);

create policy switch_avatars_insert_own on storage.objects
for insert to authenticated
with check (
  bucket_id = 'profile-avatars'
  and pg_catalog.split_part(name, '/', 1) = (select auth.uid())::text
  and name ~ '^[a-f0-9-]+/[A-Za-z0-9_-]{1,100}\.(jpeg|jpg|png|webp)$'
);

create policy switch_avatars_delete_own on storage.objects
for delete to authenticated
using (
  bucket_id = 'profile-avatars'
  and pg_catalog.split_part(name, '/', 1) = (select auth.uid())::text
  and not exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.avatar_path = name)
);

-- Replacement uses INSERT of a new version, a profile UPDATE, then DELETE of the old version.
-- No UPDATE permission on Storage objects is needed for this flow.
-- Restrictive guards keep this bucket private even if another module has a broad permissive policy.
create policy switch_avatars_guard_select on storage.objects
as restrictive for select to authenticated
using (
  bucket_id <> 'profile-avatars' or (
    bucket_id = 'profile-avatars' and
    (select auth.uid()) is not null and
    (
      pg_catalog.split_part(name, '/', 1) = (select auth.uid())::text
      or case when name ~ '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/[A-Za-z0-9_-]{1,100}\.(jpeg|jpg|png|webp)$'
        then exists (
          select 1
          from public.get_directory_profile(pg_catalog.split_part(name, '/', 1)::uuid) p
          where p.avatar_path = name
        )
        else false
      end
    )
  )
);

create policy switch_avatars_guard_insert on storage.objects
as restrictive for insert to authenticated
with check (
  bucket_id <> 'profile-avatars' or (
    bucket_id = 'profile-avatars'
    and pg_catalog.split_part(name, '/', 1) = (select auth.uid())::text
    and name ~ '^[a-f0-9-]+/[A-Za-z0-9_-]{1,100}\.(jpeg|jpg|png|webp)$'
  )
);

create policy switch_avatars_guard_delete on storage.objects
as restrictive for delete to authenticated
using (
  bucket_id <> 'profile-avatars' or (
    bucket_id = 'profile-avatars'
    and pg_catalog.split_part(name, '/', 1) = (select auth.uid())::text
    and not exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.avatar_path = name)
  )
);

create policy switch_avatars_no_update on storage.objects
as restrictive for update to authenticated
using (bucket_id <> 'profile-avatars')
with check (bucket_id <> 'profile-avatars');

create policy switch_avatars_no_anon on storage.objects
as restrictive for all to anon
using (bucket_id <> 'profile-avatars')
with check (bucket_id <> 'profile-avatars');

commit;
