-- Run on a local database after the wallet migration. All fixtures are rolled back.
begin;
insert into auth.users(id,raw_user_meta_data) values
 ('96000000-0000-4000-8000-000000000001','{"display_name":"Student"}'),
 ('96000000-0000-4000-8000-000000000002','{"display_name":"Teacher"}'),
 ('96000000-0000-4000-8000-000000000003','{"display_name":"Third"}');

select switch_private.init_wallet('96000000-0000-4000-8000-000000000001');
do $$
begin
  if (select count(*) from public.hour_transactions where kind='welcome' and user_id::text like '9600%') <> 3
    or (select count(*) from public.wallets where available_minutes=180 and user_id::text like '9600%') <> 3 then
    raise exception 'Welcome credit missing or repeated';
  end if;
end
$$;
update public.profiles set is_listed=true where id='96000000-0000-4000-8000-000000000002';
insert into public.user_skills(id,user_id,kind,title,category_code,level) values
 ('96100000-0000-4000-8000-000000000001','96000000-0000-4000-8000-000000000002','teach','Алгебра','study','advanced');

create function pg_temp.wallet_user(value text) returns void language sql as $$
  select set_config('request.jwt.claim.sub',value,true),
    set_config('request.jwt.claims',json_build_object('sub',value,'role','authenticated')::text,true)
$$;
create function pg_temp.wallet_slot(hour_num integer) returns timestamptz language sql stable as $$
  select ((statement_timestamp() at time zone 'UTC')::date+2 + make_time(hour_num,0,0)) at time zone 'UTC'
$$;

set local role authenticated;
select pg_temp.wallet_user('96000000-0000-4000-8000-000000000002');
select public.save_teacher_schedule('UTC',0,
  (select jsonb_agg(jsonb_build_object('weekday',n,'intervals','[{"start":540,"end":900}]'::jsonb)) from generate_series(1,7) n),'[]');

select pg_temp.wallet_user('96000000-0000-4000-8000-000000000001');
do $$
declare
  chat uuid := public.open_direct_conversation('96000000-0000-4000-8000-000000000002');
  skill constant uuid := '96100000-0000-4000-8000-000000000001';
  request_id uuid := gen_random_uuid();
  target uuid;
begin
  target := public.request_booking(chat,skill,pg_temp.wallet_slot(9),request_id);
  if target<>public.request_booking(chat,skill,pg_temp.wallet_slot(9),request_id) then raise exception 'Retry duplicated'; end if;
  perform set_config('switch.wallet.cancel',target::text,true);
  target := public.request_booking(chat,skill,pg_temp.wallet_slot(10),gen_random_uuid());
  perform set_config('switch.wallet.decline',target::text,true);
  target := public.request_booking(chat,skill,pg_temp.wallet_slot(11),gen_random_uuid());
  perform set_config('switch.wallet.complete',target::text,true);
  if (select available_minutes from public.wallets)<>0 or (select reserved_minutes from public.wallets)<>180
    or (select count(*) from public.hour_transactions where kind='reserve')<>3 then raise exception 'Reserve mismatch'; end if;
  begin
    perform public.request_booking(chat,skill,pg_temp.wallet_slot(12),gen_random_uuid());
    raise exception using errcode='XX000', message='Insufficient balance accepted';
  exception when raise_exception then if sqlerrm<>'INSUFFICIENT_HOURS' then raise; end if;
  end;
  perform public.change_booking_status(current_setting('switch.wallet.cancel')::uuid,'cancelled');
  perform public.change_booking_status(current_setting('switch.wallet.cancel')::uuid,'cancelled');
  if (select available_minutes from public.wallets)<>60 or (select reserved_minutes from public.wallets)<>120
    or (select count(*) from public.hour_transactions where kind='refund')<>1 then raise exception 'Cancellation refund mismatch'; end if;
  begin
    update public.wallets set available_minutes=999;
    raise exception 'Client edited balance';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.hour_transactions(user_id,kind,minutes) values(auth.uid(),'welcome',999);
    raise exception 'Client minted hours';
  exception when insufficient_privilege then null;
  end;
end
$$;

select pg_temp.wallet_user('96000000-0000-4000-8000-000000000002');
select public.change_booking_status(current_setting('switch.wallet.decline')::uuid,'declined');
select public.change_booking_status(current_setting('switch.wallet.decline')::uuid,'declined');
select public.change_booking_status(current_setting('switch.wallet.complete')::uuid,'confirmed');
do $$
begin
  if exists(select 1 from public.hour_transactions where kind <> 'welcome')
    or (select available_minutes from public.wallets)<>180 then raise exception 'Foreign ledger visible'; end if;
  begin
    perform public.confirm_booking_delivery(current_setting('switch.wallet.complete')::uuid);
    raise exception using errcode='XX000',message='Early confirmation accepted';
  exception when raise_exception then if sqlerrm<>'INVALID_BOOKING_STATUS' then raise; end if;
  end;
end
$$;

reset role;
update public.bookings set starts_at=statement_timestamp()-interval '2 hours',ends_at=statement_timestamp()-interval '1 hour'
where id=current_setting('switch.wallet.complete')::uuid;
select switch_private.remind_lesson_confirmation();
select switch_private.remind_lesson_confirmation();

set local role authenticated;
select pg_temp.wallet_user('96000000-0000-4000-8000-000000000001');
do $$
declare target uuid := current_setting('switch.wallet.complete')::uuid;
begin
  if (select count(*) from public.notifications where event_type='lesson_confirmation_required' and related_id=target)<>1
    or (select count(*) from public.notifications where event_type='hours_returned')<>2 then raise exception 'Wallet notifications mismatch'; end if;
  perform public.confirm_booking_delivery(target);
  perform public.confirm_booking_delivery(target);
  if (select status from public.bookings where id=target)<>'confirmed'
    or (select available_minutes from public.wallets)<>120 or (select reserved_minutes from public.wallets)<>60
    or exists(select 1 from public.hour_transactions where kind='spent') then raise exception 'Settled on first confirmation'; end if;
end
$$;

select pg_temp.wallet_user('96000000-0000-4000-8000-000000000003');
do $$
begin
  if exists(select 1 from public.hour_transactions where booking_id is not null)
    or (select count(*) from public.wallets)<>1 then raise exception 'Foreign wallet read'; end if;
  begin
    perform public.confirm_booking_delivery(current_setting('switch.wallet.complete')::uuid);
    raise exception 'Nonparticipant confirmed';
  exception when insufficient_privilege then null;
  end;
end
$$;

select pg_temp.wallet_user('96000000-0000-4000-8000-000000000002');
do $$
declare target uuid := current_setting('switch.wallet.complete')::uuid;
begin
  begin
    perform public.change_booking_status(target,'completed');
    raise exception using errcode='XX000',message='Legacy completion bypassed confirmations';
  exception when raise_exception then if sqlerrm<>'BOTH_CONFIRMATIONS_REQUIRED' then raise; end if;
  end;
  perform public.confirm_booking_delivery(target);
  perform public.confirm_booking_delivery(target);
  if (select status from public.bookings where id=target)<>'completed'
    or (select available_minutes from public.wallets)<>240 or (select earned_minutes from public.wallets)<>60
    or (select count(*) from public.hour_transactions where kind='earned')<>1
    or (select count(*) from public.notifications where event_type='hours_credited' and related_id=target)<>1 then
    raise exception 'Settlement or teacher credit mismatch';
  end if;
end
$$;

select pg_temp.wallet_user('96000000-0000-4000-8000-000000000001');
do $$
begin
  if (select available_minutes from public.wallets)<>120 or (select reserved_minutes from public.wallets)<>0
    or (select count(*) from public.hour_transactions where kind='spent')<>1 then raise exception 'Student settlement mismatch'; end if;
end
$$;
rollback;
