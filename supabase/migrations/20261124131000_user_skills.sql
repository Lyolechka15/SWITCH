begin;

create table public.skill_categories (
  code text primary key check (code ~ '^[a-z][a-z-]{1,30}$'),
  title text not null unique check (char_length(title) between 2 and 80)
);
insert into public.skill_categories (code,title) values
  ('development','Программирование'), ('design','Дизайн'), ('languages','Языки'),
  ('study','Учёба'), ('creative','Творчество'), ('business','Бизнес'), ('other','Другое');

create table public.user_skills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('teach','learn')),
  title text not null check (title = btrim(title) and char_length(title) between 1 and 60 and title ~ '[^[:space:]]'),
  category_code text not null references public.skill_categories(code) on delete restrict,
  level text check (level in ('beginner','intermediate','advanced')),
  created_at timestamptz not null default statement_timestamp(),
  constraint user_skills_level_by_kind check ((kind = 'teach' and level is not null) or (kind = 'learn' and level is null))
);
create unique index user_skills_unique_title on public.user_skills (user_id, kind, category_code, lower(title));
create index user_skills_category on public.user_skills (category_code, kind);
create index user_skills_owner_order on public.user_skills (user_id, created_at, id);

alter table public.skill_categories enable row level security;
alter table public.user_skills enable row level security;
revoke all on public.skill_categories, public.user_skills from public, anon, authenticated;
grant select on public.skill_categories, public.user_skills to authenticated;
grant insert (kind, title, category_code, level), update (title, category_code, level) on public.user_skills to authenticated;
grant delete on public.user_skills to authenticated;
create policy skill_categories_read on public.skill_categories for select to authenticated using (true);
create policy user_skills_read_own on public.user_skills for select to authenticated using (user_id = (select auth.uid()));
create policy user_skills_insert_own on public.user_skills for insert to authenticated with check (user_id = (select auth.uid()));
create policy user_skills_update_own on public.user_skills for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy user_skills_delete_own on public.user_skills for delete to authenticated using (user_id = (select auth.uid()));
commit;
