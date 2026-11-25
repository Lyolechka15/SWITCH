begin;
create table public.hour_packages (
  hours integer primary key check (hours > 0),
  price_minor integer not null check (price_minor > 0),
  currency text not null default 'RUB' check (currency = 'RUB'),
  active boolean not null default true
);
insert into public.hour_packages(hours,price_minor) values (1,19900),(3,54900),(5,84900),(10,149000);

create table public.hour_purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.wallets(user_id),
  package_hours integer not null references public.hour_packages(hours),
  amount_minor integer not null check (amount_minor > 0),
  currency text not null check (currency = 'RUB'),
  provider text not null check (btrim(provider) <> ''),
  provider_payment_id text check (btrim(provider_payment_id) <> ''),
  status text not null default 'pending' check (status in ('pending','succeeded','failed','cancelled')),
  created_at timestamptz not null default clock_timestamp(),
  settled_at timestamptz,
  unique (provider,provider_payment_id),
  check ((status = 'succeeded') = (settled_at is not null))
);
create index hour_purchases_owner on public.hour_purchases(user_id,created_at desc);

create table switch_private.hour_ad_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.wallets(user_id),
  provider text not null check (btrim(provider) <> ''),
  provider_event_id text check (btrim(provider_event_id) <> ''),
  created_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null default (clock_timestamp() + interval '30 minutes'),
  unique (provider,provider_event_id),
  check (expires_at > created_at)
);

alter table public.hour_packages enable row level security;
alter table public.hour_purchases enable row level security;
alter table switch_private.hour_ad_sessions enable row level security;
revoke all on public.hour_packages,public.hour_purchases,switch_private.hour_ad_sessions from public,anon,authenticated;
grant select on public.hour_packages to authenticated;
grant select (id,user_id,package_hours,amount_minor,currency,status,created_at,settled_at) on public.hour_purchases to authenticated;
create policy hour_packages_active on public.hour_packages for select to authenticated using (active);
create policy hour_purchases_own on public.hour_purchases for select to authenticated using (user_id=(select auth.uid()));

alter table public.hour_transactions
  drop constraint hour_transactions_kind_check,
  drop constraint hour_transactions_check,
  add column purchase_id uuid unique references public.hour_purchases(id),
  add column ad_session_id uuid unique references switch_private.hour_ad_sessions(id),
  add constraint hour_transactions_kind_check check (kind in ('welcome','reserve','refund','spent','earned','purchase','ad_reward')),
  add constraint hour_transactions_source_check check (
    (booking_id is not null) = (kind in ('reserve','refund','spent','earned'))
    and (purchase_id is not null) = (kind='purchase')
    and (ad_session_id is not null) = (kind='ad_reward')
  );
create index hour_transactions_ad_cooldown on public.hour_transactions(user_id,created_at desc) where kind='ad_reward';

alter table public.notifications drop constraint notifications_event_type_check;
alter table public.notifications add constraint notifications_event_type_check check (event_type in (
  'new_message','booking_created','booking_confirmed','booking_declined','booking_cancelled','booking_completed',
  'lesson_reminder','hours_credited','hours_debited','review_received','system','hours_welcome','hours_returned',
  'lesson_confirmation_required','hours_purchase','hours_ad_reward'
));

-- Only a future trusted backend can call these functions. They do not authenticate provider callbacks.
create function switch_private.create_hours_purchase(owner_id uuid, requested_hours integer, payment_provider text)
returns uuid language sql volatile security definer set search_path=''
as $$
  insert into public.hour_purchases(user_id,package_hours,amount_minor,currency,provider)
    select owner_id,p.hours,p.price_minor,p.currency,payment_provider from public.hour_packages p
    where p.hours=requested_hours and p.active
    returning id
$$;

create function switch_private.credit_external_hours(owner_id uuid, operation text, amount integer, purchase uuid, ad_session uuid)
returns void language plpgsql security definer set search_path=''
as $$
declare operation_id uuid;
begin
  insert into public.hour_transactions(user_id,kind,minutes,purchase_id,ad_session_id)
    values(owner_id,operation,amount,purchase,ad_session)
    returning id into operation_id;
  update public.wallets set available_minutes=available_minutes+amount where user_id=owner_id;
  insert into public.notifications(recipient_id,event_type,source_id,title,body)
    values(owner_id,case when operation='ad_reward' then 'hours_ad_reward' else 'hours_purchase' end,
      operation_id,case when operation='ad_reward' then 'Еженедельный рекламный бонус' else 'Покупка SWITCH Hours' end,
      case when operation='ad_reward' then '+1 SWITCH Hour' else '+' || (amount/60)::text || ' SWITCH Hours' end);
  perform realtime.send('{}'::jsonb,'wallet_changed','switch-chat:' || owner_id::text,true);
end
$$;

create function switch_private.settle_verified_hours_payment(order_id uuid, verified_provider text, verified_payment text,
  verified_amount integer, verified_currency text)
returns void language plpgsql security definer set search_path=''
as $$
declare purchase public.hour_purchases;
begin
  select * into strict purchase from public.hour_purchases where id=order_id for update;
  if verified_payment is null or purchase.provider is distinct from verified_provider
    or purchase.provider_payment_id is distinct from verified_payment or purchase.amount_minor is distinct from verified_amount
    or purchase.currency is distinct from verified_currency then raise exception 'PAYMENT_MISMATCH'; end if;
  if purchase.status='succeeded' then return; end if;
  if purchase.status<>'pending' then raise exception 'PAYMENT_NOT_PENDING'; end if;
  perform switch_private.credit_external_hours(purchase.user_id,'purchase',purchase.package_hours*60,purchase.id,null);
  update public.hour_purchases set status='succeeded',settled_at=clock_timestamp() where id=order_id;
end
$$;

create function switch_private.open_hour_ad_session(owner_id uuid, ad_provider text)
returns uuid language plpgsql security definer set search_path=''
as $$
declare
  last_credit timestamptz;
  session_id uuid;
begin
  perform 1 from public.wallets where user_id=owner_id for update;
  if not found then raise exception 'WALLET_MISSING'; end if;
  select max(t.created_at) into last_credit from public.hour_transactions t
    where t.user_id=owner_id and t.kind='ad_reward';
  if last_credit+interval '168 hours'>clock_timestamp() then raise exception 'AD_COOLDOWN'; end if;
  insert into switch_private.hour_ad_sessions(user_id,provider)
    values(owner_id,ad_provider) returning id into session_id;
  return session_id;
end
$$;

create function switch_private.settle_verified_ad_reward(session_id uuid, verified_provider text, verified_event text,
  completed_at timestamptz)
returns void language plpgsql security definer set search_path=''
as $$
declare
  attempt switch_private.hour_ad_sessions;
  last_credit timestamptz;
begin
  select * into strict attempt from switch_private.hour_ad_sessions where id=session_id for update;
  if attempt.provider is distinct from verified_provider or verified_event is null or btrim(verified_event)=''
    then raise exception 'AD_EVENT_MISMATCH'; end if;
  if attempt.provider_event_id=verified_event then return; end if;
  if attempt.provider_event_id is not null or completed_at is null or completed_at<attempt.created_at
    or completed_at>attempt.expires_at or completed_at>clock_timestamp()
    or clock_timestamp()>attempt.expires_at+interval '24 hours' then raise exception 'INVALID_AD_COMPLETION'; end if;

  perform 1 from public.wallets where user_id=attempt.user_id for update;
  select max(t.created_at) into last_credit from public.hour_transactions t
    where t.user_id=attempt.user_id and t.kind='ad_reward';
  if last_credit is not null and completed_at<last_credit+interval '168 hours' then raise exception 'AD_COOLDOWN'; end if;
  update switch_private.hour_ad_sessions set provider_event_id=verified_event where id=session_id;
  perform switch_private.credit_external_hours(attempt.user_id,'ad_reward',60,null,attempt.id);
end
$$;
revoke all on function switch_private.create_hours_purchase(uuid,integer,text),
  switch_private.credit_external_hours(uuid,text,integer,uuid,uuid),
  switch_private.settle_verified_hours_payment(uuid,text,text,integer,text),
  switch_private.open_hour_ad_session(uuid,text),
  switch_private.settle_verified_ad_reward(uuid,text,text,timestamptz) from public,anon,authenticated;

notify pgrst,'reload schema';
commit;
