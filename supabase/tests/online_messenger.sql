-- Run only against a local migrated database.
begin;
insert into auth.users(id, raw_user_meta_data) values
 ('30000000-0000-4000-8000-000000000001','{"display_name":"Alice"}'),
 ('30000000-0000-4000-8000-000000000002','{"display_name":"Bob"}'),
 ('30000000-0000-4000-8000-000000000003','{"display_name":"Charlie"}');
update public.profiles set is_listed = true, bio = 'Private bio' where id <> '30000000-0000-4000-8000-000000000003';

create function pg_temp.use_user(target text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', target, true),
         set_config('request.jwt.claims', json_build_object('sub',target,'role','authenticated')::text,true)
$$;

set local role authenticated;
select pg_temp.use_user('30000000-0000-4000-8000-000000000001');

do $$
declare
  chat uuid;
  other constant uuid := '30000000-0000-4000-8000-000000000002';
  first_id constant uuid := '40000000-0000-4000-8000-000000000001';
  first public.messages;
  second public.messages;
begin
  chat := public.open_direct_conversation(other);
  perform set_config('switch_test.chat',chat::text,true);
  if chat is distinct from public.open_direct_conversation(other) then raise exception 'Duplicate conversation'; end if;
  begin
    perform public.open_direct_conversation(auth.uid());
    raise exception 'Self conversation accepted';
  exception when insufficient_privilege then null;
  end;
  first := public.send_chat_message(chat, first_id, 'Hello Bob');
  second := public.send_chat_message(chat, first_id, 'Hello Bob');
  if first.id <> second.id or first.sender_id <> auth.uid() or first.seq <> 1 then raise exception 'Retry or sender mismatch'; end if;
  begin
    insert into public.messages(conversation_id,sender_id,request_id,seq,body)
    values (chat,other,gen_random_uuid(),2,'Forged');
    raise exception 'Sender forgery allowed';
  exception when insufficient_privilege then null;
  end;
end
$$;

select pg_temp.use_user('30000000-0000-4000-8000-000000000002');
do $$
declare chat uuid := current_setting('switch_test.chat')::uuid;
begin
  if (select unread_count from public.list_chat_inbox()) is distinct from 1 then raise exception 'Bob unread mismatch'; end if;
  if not exists (select 1 from public.messages where conversation_id=chat and body='Hello Bob') then raise exception 'Bob could not read'; end if;
  if public.open_direct_conversation('30000000-0000-4000-8000-000000000001') <> chat then raise exception 'Reverse pair duplicated'; end if;
  perform public.read_chat_through(chat,2); -- Nonexistent message cannot change the marker.
  if (select read_seq from public.list_chat_inbox()) is distinct from 0 then raise exception 'Future read marker accepted'; end if;
  perform public.read_chat_through(chat,1);
  if (select unread_count from public.list_chat_inbox()) is distinct from 0 then raise exception 'Unread count not cleared'; end if;
  perform public.send_chat_message(chat, '40000000-0000-4000-8000-000000000002','Hello Alice');
  update public.profiles set is_listed=false where id=auth.uid();
  begin
    update public.conversation_members set read_seq=0 where conversation_id=chat and user_id<>auth.uid();
    raise exception 'Foreign read state changed';
  exception when insufficient_privilege then null;
  end;
end
$$;

select pg_temp.use_user('30000000-0000-4000-8000-000000000001');
do $$
declare chat uuid := current_setting('switch_test.chat')::uuid;
begin
  if (select count(*) from public.messages) <> 2
    or (select last_body from public.list_chat_inbox()) is distinct from 'Hello Alice'
    or (select display_name from public.list_chat_inbox()) is distinct from 'Bob'
    or (select unread_count from public.list_chat_inbox()) is distinct from 1
    or (select peer_read_seq from public.list_chat_inbox()) is distinct from 2 then
    raise exception 'Reply, persistence, peer identity or unread receipt mismatch';
  end if;
  if public.open_direct_conversation('30000000-0000-4000-8000-000000000002') <> chat then raise exception 'Hidden peer lost existing chat'; end if;
end
$$;

select pg_temp.use_user('30000000-0000-4000-8000-000000000003');
do $$
declare chat uuid := current_setting('switch_test.chat')::uuid;
begin
  if exists (select 1 from public.conversations) or exists (select 1 from public.messages)
    or exists (select 1 from public.conversation_members) or exists (select 1 from public.list_chat_inbox()) then
    raise exception 'Third user can see private conversation';
  end if;
  begin
    perform public.send_chat_message(chat, gen_random_uuid(),'Intrusion');
    raise exception 'Third user can send';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.read_chat_through(chat,1);
    raise exception 'Third user can update read marker';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.conversation_members(conversation_id,user_id) values (chat,auth.uid());
    raise exception 'Third user can join existing conversation';
  exception when insufficient_privilege then null;
  end;
end
$$;

set local role anon;
do $$
begin
  perform public.list_chat_inbox();
  raise exception 'Anonymous RPC is available';
exception when insufficient_privilege then null;
end
$$;
rollback;
