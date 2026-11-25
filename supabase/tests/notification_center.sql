-- Run only against a local migrated database.
begin;
insert into auth.users(id, raw_user_meta_data) values
 ('60000000-0000-4000-8000-000000000001','{"display_name":"Alice"}'),
 ('60000000-0000-4000-8000-000000000002','{"display_name":"Bob"}'),
 ('60000000-0000-4000-8000-000000000003','{"display_name":"Charlie"}');
update public.profiles set is_listed = true where id in
 ('60000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002');

create function pg_temp.notification_user(target text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', target, true),
         set_config('request.jwt.claims', json_build_object('sub',target,'role','authenticated')::text,true)
$$;

set local role authenticated;
select pg_temp.notification_user('60000000-0000-4000-8000-000000000001');

do $$
declare
  chat uuid;
  request constant uuid := '70000000-0000-4000-8000-000000000001';
begin
  chat := public.open_direct_conversation('60000000-0000-4000-8000-000000000002');
  perform set_config('switch_test.chat',chat::text,true);
  perform public.send_chat_message(chat,request,'Тестовое сообщение');
  perform public.send_chat_message(chat,request,'Тестовое сообщение');
  if exists(select 1 from public.notifications) then raise exception 'Sender sees recipient notification'; end if;
end
$$;

select pg_temp.notification_user('60000000-0000-4000-8000-000000000002');
do $$
declare
  chat uuid := current_setting('switch_test.chat')::uuid;
  notification public.notifications;
begin
  select * into strict notification from public.notifications;
  if notification.event_type <> 'new_message' or notification.related_id <> chat or notification.read_at is not null
    or notification.body <> 'Тестовое сообщение' or notification.title <> 'Сообщение от Alice'
    or notification.source_id <> (select id from public.messages where conversation_id = chat)
    then raise exception 'Notification mismatch'; end if;
  perform set_config('switch_test.notification',notification.id::text,true);
end
$$;

select pg_temp.notification_user('60000000-0000-4000-8000-000000000003');
do $$
begin
  if exists(select 1 from public.notifications) then raise exception 'Other account can read notifications'; end if;
  perform public.mark_notifications_read(current_setting('switch_test.notification')::uuid);
  perform public.mark_notifications_read();
  begin
    insert into public.notifications(recipient_id,event_type,source_id,title,body)
      values (auth.uid(),'system',gen_random_uuid(),'Forged','');
    raise exception 'Client created notification';
  exception when insufficient_privilege then null;
  end;
end
$$;

select pg_temp.notification_user('60000000-0000-4000-8000-000000000002');
do $$
declare notification uuid := current_setting('switch_test.notification')::uuid;
begin
  if (select read_at from public.notifications where id=notification) is not null then
    raise exception 'Other account marked notification';
  end if;
  begin
    update public.notifications set title='Forged';
    raise exception 'Client edited notification content';
  exception when insufficient_privilege then null;
  end;
  perform public.mark_notifications_read(notification);
  if (select read_at from public.notifications where id=notification) is null
    or (select unread_count from public.list_chat_inbox()) <> 1 then
    raise exception 'Notification read state affected chat or was not saved';
  end if;
  perform public.send_chat_message(current_setting('switch_test.chat')::uuid,gen_random_uuid(),'Ответ');
end
$$;

select pg_temp.notification_user('60000000-0000-4000-8000-000000000001');
do $$
begin
  if (select count(*) from public.notifications where read_at is null) <> 1 then raise exception 'Reply notification missing'; end if;
  perform public.mark_notifications_read();
  if exists(select 1 from public.notifications where read_at is null) then raise exception 'Bulk read failed'; end if;
end
$$;

set local role anon;
do $$
begin
  perform public.mark_notifications_read();
  raise exception 'Anonymous RPC available';
exception when insufficient_privilege then null;
end
$$;
rollback;
