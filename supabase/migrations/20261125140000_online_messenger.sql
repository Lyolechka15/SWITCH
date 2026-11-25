begin;

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  member_a_id uuid not null references public.profiles(id) on delete cascade,
  member_b_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default clock_timestamp(),
  last_seq integer not null default 0 check (last_seq >= 0),
  check (member_a_id < member_b_id),
  unique (member_a_id, member_b_id)
);
create index conversations_member_b on public.conversations (member_b_id);

create table public.conversation_members (
  conversation_id uuid references public.conversations(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  read_seq integer not null default 0 check (read_seq >= 0),
  changed_at timestamptz not null default clock_timestamp(),
  primary key (conversation_id, user_id)
);
create index conversation_members_user on public.conversation_members (user_id, conversation_id);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null,
  sender_id uuid not null,
  request_id uuid not null,
  seq integer not null check (seq > 0),
  body text not null check (char_length(body) between 1 and 4000 and body ~ '[^[:space:]]'),
  created_at timestamptz not null default clock_timestamp(),
  foreign key (conversation_id, sender_id) references public.conversation_members(conversation_id,user_id) on delete cascade,
  unique (conversation_id, seq),
  unique (sender_id, request_id)
);
create index messages_sender_in_conversation on public.messages (conversation_id, sender_id, seq);

-- Participant check bypasses the membership table policy without a recursive lookup.
create function switch_private.is_chat_member(chat_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.conversations c
    where c.id = chat_id and (select auth.uid()) in (c.member_a_id,c.member_b_id)
  )
$$;
grant usage on schema switch_private to authenticated;
revoke all on function switch_private.is_chat_member(uuid) from public, anon, authenticated;
grant execute on function switch_private.is_chat_member(uuid) to authenticated;

alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;

revoke all on public.conversations, public.conversation_members, public.messages from public, anon, authenticated;
grant select on public.conversations, public.conversation_members, public.messages to authenticated;
create policy conversations_participant on public.conversations for select to authenticated
  using ((select auth.uid()) in (member_a_id, member_b_id));
create policy conversation_members_participant on public.conversation_members for select to authenticated
  using (switch_private.is_chat_member(conversation_id));
create policy messages_participant on public.messages for select to authenticated
  using (switch_private.is_chat_member(conversation_id));

create function public.open_direct_conversation(peer_id uuid)
returns uuid language plpgsql volatile security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  chat_id uuid;
  member_a uuid := least(me,peer_id);
  member_b uuid := greatest(me,peer_id);
begin
  if me is null or peer_id is null or me = peer_id then
    raise exception using message = 'Invalid conversation participant', errcode = '42501';
  end if;
  select c.id into chat_id from public.conversations c
    where c.member_a_id = member_a and c.member_b_id = member_b;
  if chat_id is not null then return chat_id; end if;
  if not exists (select 1 from public.profiles p where p.id = peer_id and p.is_listed) then
    raise exception using message = 'Participant unavailable', errcode = '42501';
  end if;
  insert into public.conversations (member_a_id,member_b_id) values (member_a,member_b)
    on conflict (member_a_id,member_b_id) do nothing returning id into chat_id;
  if chat_id is null then
    select c.id into strict chat_id from public.conversations c
      where c.member_a_id = member_a and c.member_b_id = member_b;
  end if;
  insert into public.conversation_members (conversation_id,user_id)
    values (chat_id,member_a),(chat_id,member_b) on conflict do nothing;
  return chat_id;
end
$$;

create function public.send_chat_message(chat_id uuid, client_id uuid, message_body text)
returns public.messages language plpgsql volatile security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  next_seq integer;
  sent public.messages;
begin
  select c.last_seq + 1 into next_seq from public.conversations c
    where c.id = chat_id and me in (c.member_a_id,c.member_b_id) for update;
  if not found then raise exception using message = 'Conversation unavailable', errcode = '42501'; end if;
  select m.* into sent from public.messages m where m.sender_id = me and m.request_id = client_id;
  if found then
    if sent.conversation_id <> chat_id or sent.body is distinct from pg_catalog.btrim(message_body) then
      raise exception using message = 'Message request already used', errcode = '22023';
    end if;
    return sent;
  end if;
  insert into public.messages (conversation_id,sender_id,request_id,seq,body)
    values (chat_id,me,client_id,next_seq,pg_catalog.btrim(message_body))
    returning * into sent;
  update public.conversations set last_seq = next_seq where id = chat_id;
  update public.conversation_members cm
  set changed_at = clock_timestamp(), read_seq = case
    when cm.user_id = me and not exists (
      select 1 from public.messages m where m.conversation_id = chat_id and m.sender_id <> me and m.seq > cm.read_seq
    ) then next_seq else cm.read_seq end
  where cm.conversation_id = chat_id;
  return sent;
end
$$;

create function public.read_chat_through(chat_id uuid, seen_seq integer)
returns void language plpgsql volatile security definer set search_path = ''
as $$
begin
  if not switch_private.is_chat_member(chat_id) then
    raise exception using message = 'Conversation unavailable', errcode = '42501';
  end if;
  update public.conversation_members cm
  set read_seq = seen_seq, changed_at = clock_timestamp()
  where cm.conversation_id = chat_id and cm.user_id = (select auth.uid()) and cm.read_seq < seen_seq
    and exists (select 1 from public.messages m where m.conversation_id = chat_id and m.seq = seen_seq);
end
$$;

create function public.list_chat_inbox(after_chat_id uuid default null)
returns table (
  conversation_id uuid, peer_id uuid, display_name text, avatar_path text,
  last_body text, last_at timestamptz, last_seq integer, read_seq integer, peer_read_seq integer, unread_count integer
)
language sql stable security definer set search_path = ''
as $$
  select c.id, p.id, p.display_name, case when p.is_listed then p.avatar_path end,
    latest.body, coalesce(latest.created_at,c.created_at), c.last_seq, own.read_seq, peer.read_seq,
    (select count(*)::integer from public.messages m
      where m.conversation_id = c.id and m.sender_id = p.id and m.seq > own.read_seq)
  from public.conversation_members own
  join public.conversations c on c.id = own.conversation_id
  join public.conversation_members peer on peer.conversation_id = c.id and peer.user_id <> own.user_id
  join public.profiles p on p.id = peer.user_id
  left join public.messages latest on latest.conversation_id = c.id and latest.seq = c.last_seq
  where own.user_id = (select auth.uid()) and (after_chat_id is null or c.id > after_chat_id)
  order by c.id
  limit 100
$$;

revoke all on function public.open_direct_conversation(uuid), public.send_chat_message(uuid,uuid,text),
  public.read_chat_through(uuid,integer), public.list_chat_inbox(uuid) from public, anon, authenticated;
grant execute on function public.open_direct_conversation(uuid), public.send_chat_message(uuid,uuid,text),
  public.read_chat_through(uuid,integer), public.list_chat_inbox(uuid) to authenticated;

-- Broadcast only a refresh signal. Message rows remain behind Data API RLS.
create policy switch_chat_receive on realtime.messages for select to authenticated
  using (extension = 'broadcast' and (select realtime.topic()) = 'switch-chat:' || (select auth.uid())::text);
create policy switch_chat_receive_only_own on realtime.messages as restrictive for select to anon, authenticated
  using (
    (select realtime.topic()) not like 'switch-chat:%'
    or (extension = 'broadcast' and (select realtime.topic()) = 'switch-chat:' || (select auth.uid())::text)
  );
create policy switch_chat_no_client_broadcast on realtime.messages as restrictive for insert to anon, authenticated
  with check ((select realtime.topic()) not like 'switch-chat:%');

create function switch_private.notify_chat_member()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform realtime.send('{}'::jsonb, 'chat_changed', 'switch-chat:' || coalesce(new.user_id,old.user_id)::text, true);
  return null;
end
$$;
revoke all on function switch_private.notify_chat_member() from public, anon, authenticated;
create trigger notify_chat_member
  after insert or update or delete on public.conversation_members
  for each row execute function switch_private.notify_chat_member();
notify pgrst, 'reload schema';
commit;
