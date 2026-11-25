-- Local fixture. All changes are rolled back.
begin;
insert into auth.users(id) values ('99000000-0000-4000-8000-000000000001'),('99000000-0000-4000-8000-000000000002');
do $$
declare
  owner_id constant uuid := '99000000-0000-4000-8000-000000000001';
  purchase uuid;
  attempt uuid;
  other_attempt uuid;
begin
  purchase := switch_private.create_hours_purchase(owner_id,10,'local-test');
  update public.hour_purchases set provider_payment_id='payment-1' where id=purchase;
  begin
    perform switch_private.settle_verified_hours_payment(purchase,'local-test','payment-1',1,'RUB');
    raise exception using errcode='XX000',message='Incorrect payment accepted';
  exception when raise_exception then if sqlerrm<>'PAYMENT_MISMATCH' then raise; end if;
  end;
  perform switch_private.settle_verified_hours_payment(purchase,'local-test','payment-1',149000,'RUB');
  perform switch_private.settle_verified_hours_payment(purchase,'local-test','payment-1',149000,'RUB');
  attempt := switch_private.open_hour_ad_session(owner_id,'local-test');
  insert into switch_private.hour_ad_sessions(user_id,provider) values(owner_id,'local-test') returning id into other_attempt;
  begin
    perform switch_private.settle_verified_ad_reward(attempt,'wrong-ad-provider','same-event',clock_timestamp());
    raise exception using errcode='XX000',message='Incorrect provider accepted';
  exception when raise_exception then if sqlerrm<>'AD_EVENT_MISMATCH' then raise; end if;
  end;
  perform switch_private.settle_verified_ad_reward(attempt,'local-test','same-event',clock_timestamp());
  perform switch_private.settle_verified_ad_reward(attempt,'local-test','same-event',clock_timestamp());
  begin
    perform switch_private.settle_verified_ad_reward(other_attempt,'local-test','another-event',clock_timestamp());
    raise exception using errcode='XX000',message='Cooldown bypassed';
  exception when raise_exception then if sqlerrm<>'AD_COOLDOWN' then raise; end if;
  end;
  begin
    perform switch_private.open_hour_ad_session(owner_id,'local-test');
    raise exception using errcode='XX000',message='Session was issued during cooldown';
  exception when raise_exception then if sqlerrm<>'AD_COOLDOWN' then raise; end if;
  end;
  if (select available_minutes from public.wallets where user_id=owner_id)<>840
    or (select count(*) from public.hour_transactions where user_id=owner_id and kind in ('purchase','ad_reward'))<>2
    or (select count(*) from public.notifications where recipient_id=owner_id and event_type in ('hours_purchase','hours_ad_reward'))<>2
    or (select earned_minutes from public.wallets where user_id=owner_id)<>0 then
    raise exception 'Credit, idempotency or notifications mismatch';
  end if;
end
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub','99000000-0000-4000-8000-000000000002',true);
do $$
begin
  if (select count(*) from public.hour_packages)<>4 or exists(select id from public.hour_purchases) then
    raise exception 'Incorrect tariff visibility or RLS';
  end if;
  begin
    perform switch_private.create_hours_purchase(auth.uid(),1,'invalid');
    raise exception 'Client can create a purchase';
  exception when insufficient_privilege then null;
  end;
  begin
    perform switch_private.settle_verified_ad_reward(gen_random_uuid(),'invalid','fabricated',clock_timestamp());
    raise exception 'Client can award ad credit';
  exception when insufficient_privilege then null;
  end;
end
$$;
rollback;
