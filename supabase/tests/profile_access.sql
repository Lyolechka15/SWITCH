-- Run only against a disposable local database after applying the three migrations.
begin;

insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-4000-8100-000000000001', '{"display_name":"Владелец"}'),
  ('00000000-0000-4000-8100-000000000002', '{"display_name":"Посетитель"}');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8100-000000000001', true);

insert into public.user_skills (kind, title, category_code, level)
values ('teach', 'Тестовый навык', 'study', 'advanced');
insert into storage.objects (bucket_id, name) values
  ('profile-avatars', '00000000-0000-4000-8100-000000000001/current.webp'),
  ('profile-avatars', '00000000-0000-4000-8100-000000000001/old.webp');
update public.profiles set avatar_path = '00000000-0000-4000-8100-000000000001/current.webp';

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8100-000000000002', true);
do $test$
begin
  if exists (select 1 from public.user_skills where title = 'Тестовый навык')
      or exists (select 1 from storage.objects where bucket_id = 'profile-avatars') then
    raise exception 'Private skills or avatar visible to another account';
  end if;
  update public.user_skills set title = 'Изменён';
  if found then raise exception 'Another account changed a skill'; end if;
  begin
    insert into storage.objects (bucket_id, name)
      values ('profile-avatars', '00000000-0000-4000-8100-000000000001/foreign.webp');
    raise exception 'Another account uploaded into the owner directory';
  exception when insufficient_privilege then null;
  end;
end;
$test$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8100-000000000001', true);
update public.profiles set is_listed = true;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8100-000000000002', true);
do $test$
begin
  if (select array_agg(name order by name) from storage.objects where bucket_id = 'profile-avatars')
    is distinct from array['00000000-0000-4000-8100-000000000001/current.webp'] then
    raise exception 'The directory leaked another file or hid the current avatar';
  end if;
  delete from storage.objects where bucket_id = 'profile-avatars';
  if found then raise exception 'Another account deleted the avatar'; end if;
end;
$test$;

reset role;
rollback;
