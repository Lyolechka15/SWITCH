-- Run only on a local migrated PostgreSQL database from the migration-owner role.
begin;

insert into auth.users (id, raw_user_meta_data) values
  ('10000000-0000-4000-8000-000000000001', '{"display_name":"Viewer"}'),
  ('10000000-0000-4000-8000-000000000002', '{"display_name":"Listed mentor"}'),
  ('10000000-0000-4000-8000-000000000003', '{"display_name":"Hidden mentor"}');

update public.profiles
set is_listed = true, full_name = 'Private name', city = 'Private city', age = 20, bio = 'Private bio'
where id in ('10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002');

insert into public.user_skills (id, user_id, kind, title, category_code, level) values
  ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','teach','Own skill','design','beginner'),
  ('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','teach','Public skill','design','advanced'),
  ('20000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000002','learn','Learning skill','study',null),
  ('20000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000003','teach','Hidden skill','design','advanced');

set local role anon;
do $$
begin
  perform public.list_public_teaching_skills();
  raise exception 'Anonymous role can execute catalog RPC';
exception when insufficient_privilege then null;
end
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}', true);

do $$
declare
  result jsonb;
begin
  select jsonb_agg(to_jsonb(skill)) into result from public.list_public_teaching_skills() skill;
  if result is distinct from '[{
    "user_id":"10000000-0000-4000-8000-000000000002","display_name":"Listed mentor","avatar_path":null,
    "skill_id":"20000000-0000-4000-8000-000000000002","title":"Public skill","category_code":"design","level":"advanced"
  }]'::jsonb then
    raise exception 'Unexpected public catalog projection: %', result;
  end if;
  if not exists (select 1 from public.list_public_teaching_skills('10000000-0000-4000-8000-000000000002'))
    or exists (select 1 from public.list_public_teaching_skills('10000000-0000-4000-8000-000000000003'))
    or exists (select 1 from public.list_public_teaching_skills(null, '20000000-0000-4000-8000-000000000002')) then
    raise exception 'Mentor filter or cursor returned unexpected rows';
  end if;
  if exists (select 1 from public.profiles where id <> auth.uid())
    or exists (select 1 from public.user_skills where user_id <> auth.uid()) then
    raise exception 'Direct table RLS allows access to another user';
  end if;
end
$$;

reset role;
update public.profiles set is_listed = false where id = '10000000-0000-4000-8000-000000000002';
set local role authenticated;
do $$
begin
  if exists (select 1 from public.list_public_teaching_skills()) then
    raise exception 'Mentor remains listed after opting out';
  end if;
end
$$;

rollback;
