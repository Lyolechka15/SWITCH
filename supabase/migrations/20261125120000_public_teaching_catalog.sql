begin;

create index user_skills_teaching_by_id on public.user_skills (id) where kind = 'teach';
create index user_skills_teaching_by_owner on public.user_skills (user_id, id) where kind = 'teach';

create function public.list_public_teaching_skills(mentor_id uuid default null, after_skill_id uuid default null)
returns table (
  user_id uuid,
  display_name text,
  avatar_path text,
  skill_id uuid,
  title text,
  category_code text,
  level text
)
language sql stable security definer
set search_path = ''
as $$
  select p.id, p.display_name, p.avatar_path, s.id, s.title, s.category_code, s.level
  from public.user_skills as s
  join public.profiles as p on p.id = s.user_id
  where (select auth.uid()) is not null
    and p.id <> (select auth.uid())
    and p.is_listed
    and s.kind = 'teach'
    and (mentor_id is null or p.id = mentor_id)
    and (after_skill_id is null or s.id > after_skill_id)
  order by s.id
  limit 200
$$;

revoke all on function public.list_public_teaching_skills(uuid, uuid) from public, anon, authenticated;
grant execute on function public.list_public_teaching_skills(uuid, uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
