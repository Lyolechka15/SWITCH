begin;

create extension if not exists pg_cron;

create table public.wallets (
  user_id uuid primary key references public.profiles(id) on delete restrict,
  available_minutes bigint not null default 0 check (available_minutes >= 0),
  reserved_minutes bigint not null default 0 check (reserved_minutes >= 0),
  earned_minutes bigint not null default 0 check (earned_minutes >= 0)
);
alter table public.bookings
  add column cost_minutes integer check (cost_minutes > 0),
  add column teacher_confirmed_at timestamptz,
  add column student_confirmed_at timestamptz;

create table public.hour_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.wallets(user_id),
  booking_id uuid references public.bookings(id) on delete restrict,
  lesson_title text,
  kind text not null check (kind in ('welcome','reserve','refund','spent','earned')),
  minutes integer not null check (minutes > 0),
  created_at timestamptz not null default clock_timestamp(),
  check ((kind = 'welcome') = (booking_id is null)),
  unique (booking_id, kind)
);
create unique index hour_transactions_welcome_once on public.hour_transactions(user_id) where kind='welcome';
create index hour_transactions_history on public.hour_transactions(user_id,created_at desc,id desc);

create function switch_private.reject_hour_transaction_edit()
returns trigger language plpgsql set search_path=''
as $$
begin
  raise exception 'HOUR_TRANSACTIONS_ARE_APPEND_ONLY';
end
$$;
revoke all on function switch_private.reject_hour_transaction_edit() from public, anon, authenticated;
create trigger reject_hour_transaction_edit before update or delete on public.hour_transactions
  for each row execute function switch_private.reject_hour_transaction_edit();

alter table public.wallets enable row level security;
alter table public.hour_transactions enable row level security;
revoke all on public.wallets, public.hour_transactions from public, anon, authenticated;
grant select on public.wallets, public.hour_transactions to authenticated;
create policy wallets_own on public.wallets for select to authenticated using (user_id=(select auth.uid()));
create policy hour_transactions_own on public.hour_transactions for select to authenticated using (user_id=(select auth.uid()));

alter table public.notifications drop constraint notifications_event_type_check;
alter table public.notifications add constraint notifications_event_type_check check (event_type in (
  'new_message','booking_created','booking_confirmed','booking_declined','booking_cancelled','booking_completed',
  'lesson_reminder','hours_credited','hours_debited','review_received','system',
  'hours_welcome','hours_returned','lesson_confirmation_required'
));

create function switch_private.hour_event(owner_id uuid, operation text, amount integer, lesson_id uuid, title_snapshot text)
returns void language plpgsql security definer set search_path=''
as $$
declare
  event_id uuid;
  notice_type text;
  heading text;
begin
  insert into public.hour_transactions(user_id,kind,minutes,booking_id,lesson_title)
    values(owner_id,operation,amount,lesson_id,title_snapshot) on conflict do nothing returning id into event_id;
  if event_id is null then return; end if;
  update public.wallets set
    available_minutes=available_minutes + case operation when 'welcome' then amount when 'reserve' then -amount
      when 'refund' then amount when 'earned' then amount else 0 end,
    reserved_minutes=reserved_minutes + case operation when 'reserve' then amount when 'refund' then -amount
      when 'spent' then -amount else 0 end,
    earned_minutes=earned_minutes + case when operation='earned' then amount else 0 end
    where user_id=owner_id and (operation <> 'reserve' or available_minutes>=amount);
  if not found then raise exception 'INSUFFICIENT_HOURS'; end if;
  notice_type := case operation when 'welcome' then 'hours_welcome' when 'refund' then 'hours_returned'
    when 'earned' then 'hours_credited' end;
  heading := case operation when 'welcome' then 'Приветственный бонус · 3 SWITCH Hours'
    when 'refund' then 'SWITCH Hours возвращены' when 'earned' then 'Начислены SWITCH Hours' end;
  if notice_type is not null then
    insert into public.notifications(recipient_id,event_type,related_id,source_id,title,body)
      values(owner_id,notice_type,lesson_id,event_id,heading,coalesce(title_snapshot,''));
  end if;
  if operation <> 'welcome' then
    perform realtime.send('{}'::jsonb,'wallet_changed','switch-chat:' || owner_id::text,true);
  end if;
end
$$;

create function switch_private.init_wallet(owner_id uuid)
returns void language plpgsql security definer set search_path=''
as $$
begin
  insert into public.wallets(user_id) values(owner_id) on conflict do nothing;
  perform switch_private.hour_event(owner_id,'welcome',180,null,null);
end
$$;
create function switch_private.init_profile_wallet()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
  perform switch_private.init_wallet(new.id);
  return null;
end
$$;
create trigger init_profile_wallet after insert on public.profiles
  for each row execute function switch_private.init_profile_wallet();
do $$
declare owner_id uuid;
begin
  for owner_id in select id from public.profiles order by id loop
    perform switch_private.init_wallet(owner_id);
  end loop;
end
$$;

-- Rows created before this migration keep a null price, including active bookings.
create function switch_private.price_new_booking()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
  new.cost_minutes := (extract(epoch from new.ends_at-new.starts_at)/60)::integer;
  return new;
end
$$;
create trigger price_new_booking before insert on public.bookings
  for each row execute function switch_private.price_new_booking();

create function switch_private.apply_booking_hours()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
  if tg_op='INSERT' then
    perform switch_private.hour_event(new.student_id,'reserve',new.cost_minutes,new.id,new.skill_title);
    return null;
  end if;
  if new.status=old.status then return null; end if;
  if new.status='completed' and (new.teacher_confirmed_at is null or new.student_confirmed_at is null) then
    raise exception 'BOTH_CONFIRMATIONS_REQUIRED';
  end if;
  if new.cost_minutes is null then return null; end if;
  if new.status in ('cancelled','declined') then
    perform switch_private.hour_event(new.student_id,'refund',new.cost_minutes,new.id,new.skill_title);
  elsif new.status='completed' then
    perform 1 from public.wallets w where w.user_id in (new.student_id,new.teacher_id) order by w.user_id for update;
    perform switch_private.hour_event(new.student_id,'spent',new.cost_minutes,new.id,new.skill_title);
    perform switch_private.hour_event(new.teacher_id,'earned',new.cost_minutes,new.id,new.skill_title);
  end if;
  return null;
end
$$;
create trigger apply_booking_hours after insert or update of status on public.bookings
  for each row execute function switch_private.apply_booking_hours();

create function public.confirm_booking_delivery(target_id uuid)
returns void language plpgsql volatile security definer set search_path=''
as $$
declare
  me uuid := auth.uid();
  booked public.bookings;
  now_at timestamptz := clock_timestamp();
begin
  select b.* into booked from public.bookings b
    where b.id=target_id and me in (b.teacher_id,b.student_id) for update;
  if not found then raise insufficient_privilege; end if;
  if booked.status='completed' then return; end if;
  if booked.status<>'confirmed' or booked.ends_at>now_at then raise exception 'INVALID_BOOKING_STATUS'; end if;
  if (me=booked.teacher_id and booked.teacher_confirmed_at is not null)
    or (me=booked.student_id and booked.student_confirmed_at is not null) then return; end if;
  if me=booked.teacher_id then booked.teacher_confirmed_at := now_at;
  else booked.student_confirmed_at := now_at; end if;

  if booked.teacher_confirmed_at is not null and booked.student_confirmed_at is not null then
    update public.bookings set teacher_confirmed_at=booked.teacher_confirmed_at,
      student_confirmed_at=booked.student_confirmed_at,status='completed',updated_at=now_at where id=target_id;
    delete from switch_private.booking_occupancy where booking_id=target_id;
    insert into public.notifications(recipient_id,event_type,related_id,source_id,title,body)
      values(me,'booking_completed',booked.id,booked.id,'Занятие завершено',booked.skill_title)
      on conflict (recipient_id,event_type,source_id) do nothing;
  else
    update public.bookings set teacher_confirmed_at=booked.teacher_confirmed_at,
      student_confirmed_at=booked.student_confirmed_at,updated_at=now_at where id=target_id;
    perform realtime.send('{}'::jsonb,'booking_changed','switch-chat:' || booked.teacher_id::text,true);
    perform realtime.send('{}'::jsonb,'booking_changed','switch-chat:' || booked.student_id::text,true);
  end if;
end
$$;

-- Preserve the projection and add only booking metadata, never wallet data.
drop function public.get_my_bookings(uuid);
create function public.get_my_bookings(only_chat uuid default null)
returns table (
  id uuid,conversation_id uuid,skill_title text,status text,starts_at timestamptz,ends_at timestamptz,
  role text,peer_id uuid,peer_name text,avatar_path text,cost_minutes integer,
  teacher_confirmed_at timestamptz,student_confirmed_at timestamptz
)
language sql stable security definer set search_path=''
as $$
  select b.id,b.conversation_id,b.skill_title,b.status,b.starts_at,b.ends_at,
    case when b.teacher_id=(select auth.uid()) then 'teacher' else 'student' end,
    p.id,p.display_name,case when p.is_listed then p.avatar_path end,b.cost_minutes,
    b.teacher_confirmed_at,b.student_confirmed_at
  from public.bookings b
  join public.profiles p on p.id=case when b.teacher_id=(select auth.uid()) then b.student_id else b.teacher_id end
  where (select auth.uid()) in (b.student_id,b.teacher_id) and (only_chat is null or b.conversation_id=only_chat)
$$;

create function switch_private.remind_lesson_confirmation()
returns void language sql volatile security definer set search_path=''
as $$
  insert into public.notifications(recipient_id,event_type,related_id,source_id,title,body)
  select participant.user_id,'lesson_confirmation_required',b.id,b.id,'Подтвердите проведение занятия',b.skill_title
  from public.bookings b
  cross join lateral (values(b.teacher_id,b.teacher_confirmed_at),(b.student_id,b.student_confirmed_at)) participant(user_id,confirmed_at)
  where b.status='confirmed' and b.ends_at<=statement_timestamp() and participant.confirmed_at is null
  on conflict (recipient_id,event_type,source_id) do nothing
$$;
create index bookings_unfinished_lesson_end on public.bookings(ends_at) where status='confirmed';
revoke all on function switch_private.hour_event(uuid,text,integer,uuid,text), switch_private.init_wallet(uuid),
  switch_private.init_profile_wallet(), switch_private.price_new_booking(), switch_private.apply_booking_hours(),
  switch_private.remind_lesson_confirmation() from public, anon, authenticated;
revoke all on function public.confirm_booking_delivery(uuid),public.get_my_bookings(uuid) from public, anon, authenticated;
grant execute on function public.confirm_booking_delivery(uuid),public.get_my_bookings(uuid) to authenticated;

select cron.schedule('switch-lesson-confirmation','* * * * *','select switch_private.remind_lesson_confirmation()');
notify pgrst,'reload schema';
commit;
