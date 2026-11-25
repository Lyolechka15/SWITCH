begin;

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  event_type text not null check (event_type in (
    'new_message', 'booking_created', 'booking_confirmed', 'booking_cancelled',
    'lesson_reminder', 'hours_credited', 'hours_debited', 'review_received', 'system'
  )),
  related_id uuid,
  source_id uuid not null,
  title text not null check (char_length(title) between 1 and 200),
  body text not null check (char_length(body) <= 600),
  created_at timestamptz not null default clock_timestamp(),
  read_at timestamptz,
  unique (recipient_id, event_type, source_id),
  check (event_type <> 'new_message' or related_id is not null)
);
create index notifications_feed on public.notifications (recipient_id, created_at desc, id desc);
create index notifications_unread on public.notifications (recipient_id) where read_at is null;

alter table public.notifications enable row level security;
revoke all on public.notifications from public, anon, authenticated;
grant select on public.notifications to authenticated;
create policy notifications_own_select on public.notifications for select to authenticated
  using (recipient_id = (select auth.uid()));

create function public.mark_notifications_read(notification_id uuid default null)
returns void language sql volatile security definer set search_path = ''
as $$
  update public.notifications n set read_at = pg_catalog.statement_timestamp()
  where n.recipient_id = (select auth.uid()) and n.read_at is null
    and (notification_id is null or n.id = notification_id)
$$;
revoke all on function public.mark_notifications_read(uuid) from public, anon, authenticated;
grant execute on function public.mark_notifications_read(uuid) to authenticated;

create function switch_private.signal_notification_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform realtime.send('{}'::jsonb, 'notification_changed', 'switch-chat:' || new.recipient_id::text, true);
  return null;
end
$$;
revoke all on function switch_private.signal_notification_change() from public, anon, authenticated;
-- A statement-level signal also keeps bulk marking to one event per recipient.
create trigger signal_notification_insert after insert on public.notifications
  for each row execute function switch_private.signal_notification_change();

create function switch_private.signal_notification_reads()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare recipient uuid;
begin
  for recipient in select distinct n.recipient_id from updated_notifications n loop
    perform realtime.send('{}'::jsonb, 'notification_changed', 'switch-chat:' || recipient::text, true);
  end loop;
  return null;
end
$$;
revoke all on function switch_private.signal_notification_reads() from public, anon, authenticated;
create trigger signal_notification_update after update on public.notifications
  referencing new table as updated_notifications
  for each statement execute function switch_private.signal_notification_reads();

create function switch_private.create_message_notification()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.notifications (recipient_id, event_type, related_id, source_id, title, body)
    select cm.user_id, 'new_message', new.conversation_id, new.id,
      'Сообщение от ' || p.display_name, pg_catalog.left(new.body, 240)
    from public.conversation_members cm
    join public.profiles p on p.id = new.sender_id
    where cm.conversation_id = new.conversation_id and cm.user_id <> new.sender_id
    on conflict (recipient_id, event_type, source_id) do nothing;
  return null;
end
$$;
revoke all on function switch_private.create_message_notification() from public, anon, authenticated;
create trigger create_message_notification after insert on public.messages
  for each row execute function switch_private.create_message_notification();

notify pgrst, 'reload schema';
commit;
