-- Run against a local migrated database as the migration owner.
begin;
insert into auth.users(id,raw_user_meta_data) values
 ('90000000-0000-4000-8000-000000000001','{"display_name":"Student"}'),
 ('90000000-0000-4000-8000-000000000002','{"display_name":"Teacher"}'),
 ('90000000-0000-4000-8000-000000000003','{"display_name":"Third"}');
update public.profiles set is_listed=true where id in
 ('90000000-0000-4000-8000-000000000001','90000000-0000-4000-8000-000000000002');
insert into public.user_skills(id,user_id,kind,title,category_code,level) values
 ('91000000-0000-4000-8000-000000000002','90000000-0000-4000-8000-000000000002','teach','Алгебра','study','advanced'),
 ('91000000-0000-4000-8000-000000000001','90000000-0000-4000-8000-000000000001','teach','Геометрия','study','advanced'),
 ('91000000-0000-4000-8000-000000000003','90000000-0000-4000-8000-000000000002','learn','Музыка','creative',null);

create function pg_temp.booking_user(target text) returns void language sql as $$
  select set_config('request.jwt.claim.sub',target,true),
    set_config('request.jwt.claims',json_build_object('sub',target,'role','authenticated')::text,true)
$$;
create function pg_temp.test_day() returns date language sql stable as $$
  select (statement_timestamp() at time zone 'UTC')::date + 2
$$;
create function pg_temp.test_slot() returns timestamptz language sql stable as $$
  select (pg_temp.test_day() + time '07:00') at time zone 'UTC'
$$;

set local role authenticated;
select pg_temp.booking_user('90000000-0000-4000-8000-000000000002');
do $$
declare days jsonb := (select jsonb_agg(jsonb_build_object('weekday',n,'intervals',
  '[{"start":600,"end":720},{"start":900,"end":960}]'::jsonb)) from generate_series(1,7) n);
  revision integer;
begin
  revision := public.save_teacher_schedule('Europe/Moscow',0,days,
    jsonb_build_array(jsonb_build_object('date',pg_temp.test_day()+1,'intervals','[]'::jsonb)));
  if revision <> 1 or (public.get_teacher_schedule()->>'timezone') is distinct from 'Europe/Moscow' then
    raise exception 'Schedule did not persist';
  end if;
  begin
    perform public.save_teacher_schedule('Europe/Moscow',0,days,'[]');
    raise exception using message='stale save accepted',errcode='XX000';
  exception when raise_exception then
    if sqlerrm <> 'SCHEDULE_CHANGED' then raise; end if;
  end;
end
$$;

select pg_temp.booking_user('90000000-0000-4000-8000-000000000001');
do $$
declare
  chat uuid;
  booking uuid;
  skill constant uuid := '91000000-0000-4000-8000-000000000002';
  retry_id constant uuid := '93000000-0000-4000-8000-000000000001';
  days jsonb := (select jsonb_agg(jsonb_build_object('weekday',n,'intervals','[{"start":420,"end":540}]'::jsonb)) from generate_series(1,7) n);
begin
  if public.get_teacher_schedule() is not null or exists(select 1 from public.teacher_schedule_exceptions) then
    raise exception 'Teacher schedule leaked';
  end if;
  perform public.save_teacher_schedule('UTC',0,days,'[]');
  chat := public.open_direct_conversation('90000000-0000-4000-8000-000000000002');
  perform set_config('switch_test.booking_chat',chat::text,true);
  if jsonb_array_length(public.get_booking_options(chat,pg_temp.test_day(),'UTC')->'slots') <> 3
    or jsonb_array_length(public.get_booking_options(chat,pg_temp.test_day()+1,'UTC')->'slots') <> 0
    or jsonb_array_length(public.get_booking_options(chat,pg_temp.test_day(),'UTC')->'skills') <> 1 then
    raise exception 'Timezone, exception or skill list mismatch';
  end if;
  begin
    perform public.request_booking(chat,'91000000-0000-4000-8000-000000000001',pg_temp.test_slot(),gen_random_uuid());
    raise exception using message='foreign skill accepted',errcode='XX000';
  exception when raise_exception then if sqlerrm <> 'SKILL_NOT_AVAILABLE' then raise; end if;
  end;
  begin
    perform public.request_booking(chat,skill,pg_temp.test_slot()-interval '30 minutes',gen_random_uuid());
    raise exception using message='outside schedule accepted',errcode='XX000';
  exception when raise_exception then if sqlerrm <> 'TIME_NOT_AVAILABLE' then raise; end if;
  end;
  begin
    perform public.request_booking(chat,skill,pg_temp.test_slot()-interval '3 days',gen_random_uuid());
    raise exception using message='past booking accepted',errcode='XX000';
  exception when raise_exception then if sqlerrm <> 'TIME_NOT_AVAILABLE' then raise; end if;
  end;
  booking := public.request_booking(chat,skill,pg_temp.test_slot(),retry_id);
  perform set_config('switch_test.booking_id',booking::text,true);
  if booking <> public.request_booking(chat,skill,pg_temp.test_slot(),retry_id)
    or jsonb_array_length(public.get_booking_options(chat,pg_temp.test_day(),'UTC')->'slots') <> 2 then
    raise exception 'Request not idempotent or occupancy not applied';
  end if;
  begin
    perform public.change_booking_status(booking,'confirmed');
    raise exception using message='student confirmed booking',errcode='XX000';
  exception when raise_exception then if sqlerrm <> 'INVALID_BOOKING_STATUS' then raise; end if;
  end;
end
$$;

select pg_temp.booking_user('90000000-0000-4000-8000-000000000003');
do $$
declare
  booking uuid := current_setting('switch_test.booking_id')::uuid;
  chat uuid;
begin
  if exists(select 1 from public.bookings) or exists(select 1 from public.get_my_bookings()) then
    raise exception 'Unrelated booking was exposed';
  end if;
  begin
    perform public.change_booking_status(booking,'cancelled');
    raise exception 'Third party cancelled booking';
  exception when insufficient_privilege then null;
  end;
  chat := public.open_direct_conversation('90000000-0000-4000-8000-000000000002');
  begin
    perform public.request_booking(chat,'91000000-0000-4000-8000-000000000002',pg_temp.test_slot(),gen_random_uuid());
    raise exception 'Double booking accepted';
  exception when exclusion_violation then null;
  end;
  chat := public.open_direct_conversation('90000000-0000-4000-8000-000000000001');
  begin
    perform public.request_booking(chat,'91000000-0000-4000-8000-000000000001',pg_temp.test_slot(),gen_random_uuid());
    raise exception 'A booking in different role accepted';
  exception when exclusion_violation then null;
  end;
end
$$;

select pg_temp.booking_user('90000000-0000-4000-8000-000000000002');
do $$
declare booking uuid := current_setting('switch_test.booking_id')::uuid;
begin
  if (select count(*) from public.notifications where event_type='booking_created' and related_id=booking) <> 1
    or (select role from public.get_my_bookings() where id=booking) is distinct from 'teacher' then
    raise exception 'Teacher notification or booking projection missing';
  end if;
  perform public.change_booking_status(booking,'confirmed');
  perform public.change_booking_status(booking,'confirmed');
  begin
    perform public.change_booking_status(booking,'completed');
    raise exception using message='early completion accepted',errcode='XX000';
  exception when raise_exception then if sqlerrm <> 'INVALID_BOOKING_STATUS' then raise; end if;
  end;
end
$$;

select pg_temp.booking_user('90000000-0000-4000-8000-000000000001');
do $$
declare
  booking uuid := current_setting('switch_test.booking_id')::uuid;
  chat uuid := current_setting('switch_test.booking_chat')::uuid;
  next_booking uuid;
begin
  if (select status from public.get_my_bookings() where id=booking) is distinct from 'confirmed'
    or (select role from public.get_my_bookings() where id=booking) is distinct from 'student'
    or (select count(*) from public.notifications where event_type='booking_confirmed' and related_id=booking) <> 1 then
    raise exception 'Shared state or idempotent confirmation notification failed';
  end if;
  perform public.change_booking_status(booking,'cancelled');
  if jsonb_array_length(public.get_booking_options(chat,pg_temp.test_day(),'UTC')->'slots') <> 3 then
    raise exception 'Cancellation did not release slot';
  end if;
  next_booking := public.request_booking(chat,'91000000-0000-4000-8000-000000000002',pg_temp.test_slot(),gen_random_uuid());
  perform set_config('switch_test.next_booking',next_booking::text,true);
end
$$;

select pg_temp.booking_user('90000000-0000-4000-8000-000000000002');
do $$
declare
  booking uuid := current_setting('switch_test.booking_id')::uuid;
begin
  if (select count(*) from public.notifications where event_type='booking_cancelled' and related_id=booking) <> 1 then
    raise exception 'Cancellation notification missing';
  end if;
  perform public.change_booking_status(current_setting('switch_test.next_booking')::uuid,'declined');
end
$$;

select pg_temp.booking_user('90000000-0000-4000-8000-000000000001');
do $$
begin
  if jsonb_array_length(public.get_booking_options(current_setting('switch_test.booking_chat')::uuid,pg_temp.test_day(),'UTC')->'slots') <> 3
    or (select count(*) from public.notifications where event_type='booking_declined'
      and related_id=current_setting('switch_test.next_booking')::uuid) <> 1 then
    raise exception 'Declining did not release slot or notify student';
  end if;
end
$$;

reset role;
insert into public.bookings (id,conversation_id,teacher_id,student_id,skill_id,original_skill_id,skill_title,request_id,status,starts_at,ends_at)
values ('94000000-0000-4000-8000-000000000001',current_setting('switch_test.booking_chat')::uuid,
  '90000000-0000-4000-8000-000000000002','90000000-0000-4000-8000-000000000001',
  '91000000-0000-4000-8000-000000000002','91000000-0000-4000-8000-000000000002','Алгебра',gen_random_uuid(),
  'confirmed',statement_timestamp()-interval '2 hours',statement_timestamp()-interval '1 hour');
set local role authenticated;
select pg_temp.booking_user('90000000-0000-4000-8000-000000000002');
select public.change_booking_status('94000000-0000-4000-8000-000000000001','completed');
select pg_temp.booking_user('90000000-0000-4000-8000-000000000001');
do $$
begin
  if (select count(*) from public.notifications where event_type='booking_completed'
    and related_id='94000000-0000-4000-8000-000000000001') <> 1 then
    raise exception 'Completion notification missing';
  end if;
end
$$;

reset role;
update public.teacher_schedules set timezone='America/New_York' where teacher_id='90000000-0000-4000-8000-000000000002';
insert into public.teacher_schedule_exceptions(teacher_id,local_day,periods)
values ('90000000-0000-4000-8000-000000000002','2027-03-14','{[60,240)}');
do $$
begin
  if (select array_agg(slot_start order by slot_start) from switch_private.teacher_slots(
    '90000000-0000-4000-8000-000000000002','2027-03-14 05:00+00','2027-03-15 04:00+00'
  )) is distinct from array['2027-03-14 07:00+00'::timestamptz] then
    raise exception 'Nonexistent DST hour exposed';
  end if;
end
$$;

set local role anon;
do $$
begin
  perform public.get_my_bookings();
  raise exception 'Anonymous booking API available';
exception when insufficient_privilege then null;
end
$$;
rollback;
