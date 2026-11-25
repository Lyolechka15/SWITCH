begin;

create schema if not exists extensions;
create extension if not exists btree_gist with schema extensions;
set local search_path = pg_catalog, public, extensions;

create table public.teacher_schedules (
  teacher_id uuid primary key references public.profiles(id) on delete cascade,
  timezone text not null,
  revision integer not null default 1,
  updated_at timestamptz not null default clock_timestamp()
);
create table public.teacher_schedule_weekdays (
  teacher_id uuid references public.teacher_schedules(teacher_id) on delete cascade,
  weekday integer check (weekday between 1 and 7),
  periods int4multirange not null,
  primary key (teacher_id, weekday)
);
create table public.teacher_schedule_exceptions (
  teacher_id uuid references public.teacher_schedules(teacher_id) on delete cascade,
  local_day date,
  periods int4multirange not null,
  primary key (teacher_id, local_day)
);

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  skill_id uuid references public.user_skills(id) on delete set null,
  original_skill_id uuid not null,
  skill_title text not null,
  request_id uuid not null,
  status text not null default 'pending' check (status in ('pending','confirmed','declined','cancelled','completed')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  check (student_id <> teacher_id and ends_at > starts_at),
  unique (student_id, request_id)
);
create index bookings_teacher on public.bookings (teacher_id, starts_at, id);
create index bookings_student on public.bookings (student_id, starts_at, id);
create index bookings_chat on public.bookings (conversation_id, starts_at, id);
create index bookings_skill on public.bookings (skill_id);

-- A single exclusion constraint covers both roles, even across separate conversations.
create table switch_private.booking_occupancy (
  booking_id uuid references public.bookings(id) on delete cascade,
  person_id uuid references public.profiles(id) on delete cascade,
  occupied tstzrange not null,
  primary key (booking_id, person_id),
  exclude using gist (person_id with =, occupied with &&)
);

alter table public.teacher_schedules enable row level security;
alter table public.teacher_schedule_weekdays enable row level security;
alter table public.teacher_schedule_exceptions enable row level security;
alter table public.bookings enable row level security;
alter table switch_private.booking_occupancy enable row level security;
revoke all on public.teacher_schedules, public.teacher_schedule_weekdays, public.teacher_schedule_exceptions, public.bookings,
  switch_private.booking_occupancy from public, anon, authenticated;
grant select on public.teacher_schedules, public.teacher_schedule_weekdays, public.teacher_schedule_exceptions, public.bookings to authenticated;
create policy schedule_own on public.teacher_schedules for select to authenticated using (teacher_id = (select auth.uid()));
create policy weekdays_own on public.teacher_schedule_weekdays for select to authenticated using (teacher_id = (select auth.uid()));
create policy exceptions_own on public.teacher_schedule_exceptions for select to authenticated using (teacher_id = (select auth.uid()));
create policy bookings_participants on public.bookings for select to authenticated
  using ((select auth.uid()) in (teacher_id, student_id));

create function switch_private.validate_schedule_periods(values_json jsonb)
returns int4multirange language plpgsql immutable set search_path = ''
as $$
declare
  item jsonb;
  min_start integer;
  min_end integer;
  period int4range;
  result int4multirange := '{}'::int4multirange;
begin
  if jsonb_typeof(values_json) is distinct from 'array' or jsonb_array_length(values_json) > 10 then
    raise exception 'INVALID_SCHEDULE_INTERVALS';
  end if;
  for item in select value from jsonb_array_elements(values_json) loop
    min_start := (item->>'start')::integer;
    min_end := (item->>'end')::integer;
    if min_start is null or min_end is null or min_start < 0 or min_end > 1440 or min_end - min_start < 60 then
      raise exception 'INVALID_SCHEDULE_INTERVALS';
    end if;
    period := int4range(min_start,min_end,'[)');
    if result && int4multirange(period) then raise exception 'OVERLAPPING_SCHEDULE_INTERVALS'; end if;
    result := result + int4multirange(period);
  end loop;
  return result;
end
$$;

create function public.save_teacher_schedule(schedule_zone text, expected_revision integer, weekdays jsonb, exceptions jsonb)
returns integer language plpgsql volatile security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  current_revision integer;
  item jsonb;
  exception_day date;
begin
  if me is null then raise insufficient_privilege; end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = schedule_zone)
    or jsonb_typeof(weekdays) is distinct from 'array' or jsonb_array_length(weekdays) > 7
    or jsonb_typeof(exceptions) is distinct from 'array' or jsonb_array_length(exceptions) > 366
    then raise exception 'INVALID_SCHEDULE'; end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('schedule:' || me::text,0));
  select s.revision into current_revision from public.teacher_schedules s where s.teacher_id=me for update;
  if coalesce(current_revision,0) is distinct from expected_revision then raise exception 'SCHEDULE_CHANGED'; end if;
  current_revision := expected_revision+1;
  insert into public.teacher_schedules as s (teacher_id,timezone,revision) values (me,schedule_zone,current_revision)
    on conflict (teacher_id) do update set timezone=excluded.timezone,revision=excluded.revision,updated_at=clock_timestamp();
  delete from public.teacher_schedule_weekdays w where w.teacher_id=me;
  delete from public.teacher_schedule_exceptions e where e.teacher_id=me;
  for item in select value from jsonb_array_elements(weekdays) loop
    insert into public.teacher_schedule_weekdays values
      (me,(item->>'weekday')::integer,switch_private.validate_schedule_periods(item->'intervals'));
  end loop;
  for item in select value from jsonb_array_elements(exceptions) loop
    exception_day := (item->>'date')::date;
    if not pg_catalog.isfinite(exception_day) then raise exception 'INVALID_SCHEDULE'; end if;
    insert into public.teacher_schedule_exceptions values
      (me,exception_day,switch_private.validate_schedule_periods(item->'intervals'));
  end loop;
  return current_revision;
end
$$;

create function public.get_teacher_schedule()
returns jsonb language sql stable security invoker set search_path = ''
as $$
  select jsonb_build_object(
    'timezone',s.timezone,'revision',s.revision,
    'weekdays', coalesce((
      select jsonb_agg(jsonb_build_object('weekday',w.weekday,'intervals',coalesce((
        select jsonb_agg(jsonb_build_object('start',lower(r),'end',upper(r)) order by lower(r)) from unnest(w.periods) r
      ),'[]'::jsonb)) order by w.weekday)
      from public.teacher_schedule_weekdays w where w.teacher_id=s.teacher_id
    ),'[]'::jsonb),
    'exceptions', coalesce((
      select jsonb_agg(jsonb_build_object('date',e.local_day,'intervals',coalesce((
        select jsonb_agg(jsonb_build_object('start',lower(r),'end',upper(r)) order by lower(r)) from unnest(e.periods) r
      ),'[]'::jsonb)) order by e.local_day)
      from public.teacher_schedule_exceptions e where e.teacher_id=s.teacher_id
    ),'[]'::jsonb)
  ) from public.teacher_schedules s where s.teacher_id=(select auth.uid())
$$;

create function switch_private.lesson_minutes()
returns integer language sql immutable set search_path = ''
as $$ select 60 $$;

create function switch_private.teacher_slots(mentor uuid, window_from timestamptz, window_until timestamptz)
returns table (slot_start timestamptz, slot_end timestamptz)
language sql stable set search_path = ''
as $$
  select actual.starts,actual.ends
  from public.teacher_schedules s
  cross join lateral generate_series(0, ((window_until at time zone s.timezone)::date - (window_from at time zone s.timezone)::date)) d
  cross join lateral (select (window_from at time zone s.timezone)::date + d as local_day) day
  left join public.teacher_schedule_exceptions ex on ex.teacher_id=s.teacher_id and ex.local_day=day.local_day
  left join public.teacher_schedule_weekdays wd on wd.teacher_id=s.teacher_id
    and wd.weekday=extract(isodow from day.local_day)::integer
  cross join lateral unnest(coalesce(ex.periods,wd.periods)) period
  cross join lateral generate_series(lower(period),upper(period)-switch_private.lesson_minutes(),switch_private.lesson_minutes()) minute
  cross join lateral (select day.local_day + make_interval(mins => minute) as wall_start) wall
  cross join lateral (select wall.wall_start at time zone s.timezone as starts,
    (wall.wall_start + make_interval(mins => switch_private.lesson_minutes())) at time zone s.timezone as ends) actual
  where s.teacher_id=mentor and actual.starts>=window_from and actual.starts<window_until
    and actual.starts at time zone s.timezone = wall.wall_start
    and actual.ends at time zone s.timezone = wall.wall_start + make_interval(mins => switch_private.lesson_minutes())
    and actual.ends-actual.starts = make_interval(mins => switch_private.lesson_minutes())
$$;

create function public.get_booking_options(chat_id uuid, selected_day date, viewer_zone text)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  mentor uuid;
  window_from timestamptz;
  window_until timestamptz;
begin
  select case when c.member_a_id=me then c.member_b_id else c.member_a_id end into mentor
    from public.conversations c join public.profiles p on p.id=case when c.member_a_id=me then c.member_b_id else c.member_a_id end
    where c.id=chat_id and me in (c.member_a_id,c.member_b_id) and p.is_listed;
  if not found then return jsonb_build_object('skills','[]'::jsonb,'slots','[]'::jsonb); end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name=viewer_zone)
    or selected_day is null or selected_day < (statement_timestamp() at time zone viewer_zone)::date
    or selected_day > (statement_timestamp() at time zone viewer_zone)::date + 60
    then raise exception 'INVALID_BOOKING_DAY'; end if;
  window_from := selected_day::timestamp at time zone viewer_zone;
  window_until := (selected_day+1)::timestamp at time zone viewer_zone;
  return jsonb_build_object(
    'skills', coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'title',s.title) order by s.title,s.id)
      from public.user_skills s where s.user_id=mentor and s.kind='teach'),'[]'::jsonb),
    'slots', coalesce((select jsonb_agg(ts.slot_start order by ts.slot_start)
      from switch_private.teacher_slots(mentor,window_from,window_until) ts
      where ts.slot_start>statement_timestamp()
      and not exists (select 1 from switch_private.booking_occupancy o where o.person_id in (me,mentor)
        and o.occupied && tstzrange(ts.slot_start,ts.slot_end,'[)'))),'[]'::jsonb)
  );
end
$$;

create function public.request_booking(chat_id uuid, requested_skill uuid, starts timestamptz, client_request uuid)
returns uuid language plpgsql volatile security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  mentor uuid;
  title text;
  finish timestamptz;
  booked public.bookings;
begin
  if me is null or client_request is null or requested_skill is null or starts is null then raise insufficient_privilege; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('booking:' || me::text || client_request::text,0));
  select b.* into booked from public.bookings b where b.student_id=me and b.request_id=client_request;
  if found then
    if booked.conversation_id=chat_id and booked.starts_at=starts
      and booked.original_skill_id=requested_skill then return booked.id; end if;
    raise exception 'REQUEST_ALREADY_USED';
  end if;
  select case when c.member_a_id=me then c.member_b_id else c.member_a_id end into mentor
    from public.conversations c where c.id=chat_id and me in (c.member_a_id,c.member_b_id);
  if not found or mentor=me then raise insufficient_privilege; end if;

  perform 1 from public.profiles p where p.id=mentor and p.is_listed for share;
  if not found then raise exception 'SKILL_NOT_AVAILABLE'; end if;
  select s.title into title from public.user_skills s where s.id=requested_skill and s.user_id=mentor and s.kind='teach' for share;
  if not found then raise exception 'SKILL_NOT_AVAILABLE'; end if;
  perform 1 from public.teacher_schedules s where s.teacher_id=mentor for share;
  if not found then raise exception 'TIME_NOT_AVAILABLE'; end if;
  if starts <= clock_timestamp() or starts > clock_timestamp() + interval '62 days' then raise exception 'TIME_NOT_AVAILABLE'; end if;
  select ts.slot_end into finish from switch_private.teacher_slots(mentor,starts,starts + interval '1 second') ts
    where ts.slot_start=starts;
  if not found then raise exception 'TIME_NOT_AVAILABLE'; end if;

  insert into public.bookings (conversation_id,teacher_id,student_id,skill_id,original_skill_id,skill_title,request_id,starts_at,ends_at)
    values (chat_id,mentor,me,requested_skill,requested_skill,title,client_request,starts,finish) returning * into booked;
  insert into switch_private.booking_occupancy (booking_id,person_id,occupied)
    select booked.id, person, tstzrange(starts,finish,'[)') from unnest(array[me,mentor]) person order by person;
  return booked.id;
exception when exclusion_violation then
  raise exception using message='TIME_NOT_AVAILABLE',errcode='23P01';
end
$$;

create function public.change_booking_status(target_id uuid, next_status text)
returns void language plpgsql volatile security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  booked public.bookings;
  allowed boolean;
begin
  select b.* into booked from public.bookings b where b.id=target_id and me in (b.student_id,b.teacher_id) for update;
  if not found then raise insufficient_privilege; end if;
  if booked.status=next_status then return; end if;
  allowed := case next_status
    when 'confirmed' then booked.status='pending' and me=booked.teacher_id and booked.starts_at>clock_timestamp()
    when 'declined' then booked.status='pending' and me=booked.teacher_id
    when 'cancelled' then booked.status='pending' or (booked.status='confirmed' and booked.starts_at>clock_timestamp())
    when 'completed' then booked.status='confirmed' and me=booked.teacher_id and booked.ends_at<=clock_timestamp()
    else false end;
  if not allowed then raise exception 'INVALID_BOOKING_STATUS'; end if;
  update public.bookings set status=next_status,updated_at=clock_timestamp() where id=booked.id;
  if next_status in ('declined','cancelled','completed') then
    delete from switch_private.booking_occupancy where booking_id=booked.id;
  end if;
end
$$;

create function public.get_my_bookings(only_chat uuid default null)
returns table (
  id uuid, conversation_id uuid, skill_title text, status text, starts_at timestamptz, ends_at timestamptz,
  role text, peer_id uuid, peer_name text, avatar_path text
)
language sql stable security definer set search_path = ''
as $$
  select b.id,b.conversation_id,b.skill_title,b.status,b.starts_at,b.ends_at,
    case when b.teacher_id=(select auth.uid()) then 'teacher' else 'student' end,
    p.id,p.display_name,case when p.is_listed then p.avatar_path end
  from public.bookings b
  join public.profiles p on p.id=case when b.teacher_id=(select auth.uid()) then b.student_id else b.teacher_id end
  where (select auth.uid()) in (b.student_id,b.teacher_id) and (only_chat is null or b.conversation_id=only_chat)
$$;

alter table public.notifications drop constraint notifications_event_type_check;
alter table public.notifications add constraint notifications_event_type_check check (event_type in (
  'new_message','booking_created','booking_confirmed','booking_declined','booking_cancelled','booking_completed',
  'lesson_reminder','hours_credited','hours_debited','review_received','system'
));

create function switch_private.notify_booking()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  recipient uuid;
  kind text;
  heading text;
begin
  if tg_op='UPDATE' and old.status=new.status then return null; end if;
  recipient := case when me=new.teacher_id then new.student_id when me=new.student_id then new.teacher_id end;
  kind := case new.status
    when 'pending' then 'booking_created' when 'confirmed' then 'booking_confirmed' when 'declined' then 'booking_declined'
    when 'cancelled' then 'booking_cancelled' when 'completed' then 'booking_completed' end;
  heading := case new.status
    when 'pending' then 'Новая заявка на занятие' when 'confirmed' then 'Занятие подтверждено'
    when 'declined' then 'Заявка отклонена' when 'cancelled' then 'Занятие отменено' when 'completed' then 'Занятие завершено' end;
  if recipient is not null then
    insert into public.notifications (recipient_id,event_type,related_id,source_id,title,body)
      values (recipient,kind,new.id,new.id,heading,new.skill_title)
      on conflict (recipient_id,event_type,source_id) do nothing;
  end if;
  perform realtime.send('{}'::jsonb,'booking_changed','switch-chat:' || new.teacher_id::text,true);
  perform realtime.send('{}'::jsonb,'booking_changed','switch-chat:' || new.student_id::text,true);
  return null;
end
$$;
create trigger notify_booking after insert or update of status on public.bookings
  for each row execute function switch_private.notify_booking();

revoke all on function switch_private.validate_schedule_periods(jsonb), switch_private.lesson_minutes(),
  switch_private.teacher_slots(uuid,timestamptz,timestamptz), switch_private.notify_booking() from public, anon, authenticated;
revoke all on function public.save_teacher_schedule(text,integer,jsonb,jsonb), public.get_teacher_schedule(),
  public.get_booking_options(uuid,date,text), public.request_booking(uuid,uuid,timestamptz,uuid),
  public.change_booking_status(uuid,text), public.get_my_bookings(uuid) from public, anon, authenticated;
grant execute on function public.save_teacher_schedule(text,integer,jsonb,jsonb), public.get_teacher_schedule(),
  public.get_booking_options(uuid,date,text), public.request_booking(uuid,uuid,timestamptz,uuid),
  public.change_booking_status(uuid,text), public.get_my_bookings(uuid) to authenticated;

notify pgrst,'reload schema';
commit;
