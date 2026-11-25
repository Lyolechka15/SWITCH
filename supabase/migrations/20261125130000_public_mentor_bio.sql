begin;

alter table public.profiles add column is_bio_public boolean not null default false;
grant update (is_bio_public) on public.profiles to authenticated;

create function public.get_public_mentor_bio(mentor_id uuid)
returns text
language sql stable security definer
set search_path = ''
as $$
  select nullif(pg_catalog.btrim(p.bio), '')
  from public.profiles p
  where p.id = mentor_id
    and (select auth.uid()) is not null
    and p.is_listed
    and p.is_bio_public
    and exists (select 1 from public.user_skills s where s.user_id = p.id and s.kind = 'teach')
$$;

revoke all on function public.get_public_mentor_bio(uuid) from public, anon, authenticated;
grant execute on function public.get_public_mentor_bio(uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
