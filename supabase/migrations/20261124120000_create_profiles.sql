begin;

-- Run once as the project migration owner (postgres in the Supabase SQL Editor).
create schema switch_private;
revoke all on schema switch_private from public, anon, authenticated;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default 'Участник SWITCH',
  avatar_path text,
  bio text not null default '',
  full_name text,
  city text,
  age smallint,
  is_listed boolean not null default false,
  created_at timestamptz not null default pg_catalog.statement_timestamp(),
  updated_at timestamptz not null default pg_catalog.statement_timestamp(),

  constraint profiles_display_name_check check (
    pg_catalog.char_length(display_name) between 2 and 100
    and display_name = pg_catalog.btrim(display_name)
    and display_name ~ '[^[:space:]]'
  ),
  constraint profiles_full_name_check check (
    full_name is null or pg_catalog.char_length(full_name) between 2 and 100
  ),
  constraint profiles_city_check check (city is null or pg_catalog.char_length(city) <= 80),
  constraint profiles_age_check check (age is null or age between 1 and 120),
  constraint profiles_bio_check check (pg_catalog.char_length(bio) <= 600),
  constraint profiles_avatar_path_check check (
    avatar_path is null or (
      pg_catalog.split_part(avatar_path, '/', 1) = id::text
      and avatar_path ~ '^[a-f0-9-]+/[A-Za-z0-9_-]{1,100}\.(webp|png|jpg|jpeg)$'
    )
  )
);

alter table public.profiles enable row level security;
revoke all on table public.profiles from public, anon, authenticated;
grant select on table public.profiles to authenticated;
grant update (display_name, avatar_path, bio, full_name, city, age, is_listed)
  on table public.profiles to authenticated;

create policy profiles_select_own
  on public.profiles for select to authenticated
  using ((select auth.uid()) = id);

create policy profiles_update_own
  on public.profiles for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create function switch_private.touch_profile_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
begin
  new.updated_at := pg_catalog.statement_timestamp();
  return new;
end;
$function$;

revoke all on function switch_private.touch_profile_updated_at() from public, anon, authenticated;

create trigger touch_profile_updated_at
  before update on public.profiles
  for each row execute function switch_private.touch_profile_updated_at();

-- Only the public display name may be seeded from untrusted Auth metadata.
create function switch_private.profile_display_name(metadata jsonb)
returns text
language sql
immutable
set search_path = ''
as $function$
  select case
    when pg_catalog.char_length(name) between 2 and 100 then name
    else 'Участник SWITCH'
  end
  from (
    select case
      when pg_catalog.jsonb_typeof(metadata -> 'display_name') = 'string'
      then pg_catalog.btrim(pg_catalog.regexp_replace(metadata ->> 'display_name', '[[:space:]]+', ' ', 'g'))
      else null
    end as name
  ) as normalized;
$function$;

revoke all on function switch_private.profile_display_name(jsonb) from public, anon, authenticated;

create function switch_private.create_profile_for_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  insert into public.profiles (id, display_name)
  values (new.id, switch_private.profile_display_name(new.raw_user_meta_data))
  on conflict (id) do nothing;

  -- Unexpected DB errors abort Auth and profile creation together.
  return new;
end;
$function$;

revoke all on function switch_private.create_profile_for_auth_user() from public, anon, authenticated;

create trigger switch_create_profile_after_signup
  after insert on auth.users
  for each row execute function switch_private.create_profile_for_auth_user();

-- Also create private-by-default profiles for accounts that already exist.
insert into public.profiles (id, display_name)
select id, switch_private.profile_display_name(raw_user_meta_data)
from auth.users
on conflict (id) do nothing;

-- Explicit read-only projection. Never return profiles.* from this RPC.
create function public.get_directory_profile(profile_id uuid)
returns table (id uuid, display_name text, avatar_path text)
language sql
stable
security definer
set search_path = ''
as $function$
  select p.id, p.display_name, p.avatar_path
  from public.profiles as p
  where p.id = profile_id
    and p.is_listed
    and (select auth.uid()) is not null;
$function$;

revoke all on function public.get_directory_profile(uuid) from public, anon, authenticated;
grant execute on function public.get_directory_profile(uuid) to authenticated;

commit;
