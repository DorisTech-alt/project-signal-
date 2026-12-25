-- Public Early Access waitlist, invite-code grants and server-applied early-user privileges.
-- Waitlist and grant tables are never readable by browser roles. The public landing page
-- submits only through join_waitlist; existing accounts redeem and auto-apply through the
-- authenticated current-user RPCs. All privileges are stored server-side; nothing is
-- unlocked by a client flag or a simulated store purchase.
begin;

create table public.waitlist_signups (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (char_length(email) between 5 and 254 and email = lower(btrim(email)) and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  name text check (name is null or char_length(btrim(name)) between 1 and 80),
  role_intent text not null default 'regular' check (role_intent in ('student','regular','provider','news_reporter','sponsor')),
  state text check (state is null or char_length(btrim(state)) between 2 and 60),
  country text not null default 'NG' check (country ~ '^[A-Z]{2}$'),
  referral_code text check (referral_code is null or char_length(btrim(referral_code)) between 2 and 40),
  status text not null default 'waiting' check (status in ('waiting','invited','accepted','declined')),
  consent_waitlist boolean not null default false,
  created_at timestamptz not null default now(),
  invited_at timestamptz,
  accepted_at timestamptz
);
create index waitlist_signups_status_idx on public.waitlist_signups(status, created_at desc);
create index waitlist_signups_created_idx on public.waitlist_signups(created_at desc);

create table public.early_access_grants (
  id uuid primary key default gen_random_uuid(),
  email text check (email is null or (char_length(email) between 5 and 254 and email = lower(btrim(email)))),
  invite_code text not null unique check (char_length(invite_code) between 6 and 40 and invite_code = upper(btrim(invite_code))),
  privilege_type text not null default 'early_supporter' check (privilege_type in ('early_supporter','priority_verification','plus_trial_days','boost_credit','combined')),
  privilege_value jsonb not null default '{}'::jsonb check (jsonb_typeof(privilege_value) = 'object' and octet_length(privilege_value::text) <= 2000),
  granted_at timestamptz not null default now(),
  granted_by uuid references auth.users(id) on delete set null,
  expires_at timestamptz,
  redeemed_by_user_id uuid references auth.users(id) on delete set null,
  redeemed_at timestamptz,
  status text not null default 'active' check (status in ('active','redeemed','expired','cancelled')),
  check ((redeemed_at is null) = (redeemed_by_user_id is null))
);
create index early_access_grants_email_idx on public.early_access_grants(email) where email is not null;
create index early_access_grants_status_idx on public.early_access_grants(status, expires_at);
create index early_access_grants_redeemed_idx on public.early_access_grants(redeemed_by_user_id) where redeemed_by_user_id is not null;

create table public.profile_badges (
  user_id uuid not null references auth.users(id) on delete cascade,
  badge_key text not null check (badge_key in ('early_supporter')),
  grant_id uuid references public.early_access_grants(id) on delete set null,
  awarded_at timestamptz not null default now(),
  primary key (user_id, badge_key)
);
create index profile_badges_grant_idx on public.profile_badges(grant_id) where grant_id is not null;

create table public.user_early_access_privileges (
  user_id uuid primary key references auth.users(id) on delete cascade,
  priority_verification boolean not null default false,
  plus_trial_until timestamptz,
  boost_credits integer not null default 0 check (boost_credits between 0 and 100),
  updated_at timestamptz not null default now()
);

alter table public.waitlist_signups enable row level security;
alter table public.early_access_grants enable row level security;
alter table public.profile_badges enable row level security;
alter table public.user_early_access_privileges enable row level security;

create policy verified_device_required on public.waitlist_signups as restrictive
  for all to authenticated using ((select app_private.has_verified_session()))
  with check ((select app_private.has_verified_session()));
create policy verified_device_required on public.early_access_grants as restrictive
  for all to authenticated using ((select app_private.has_verified_session()))
  with check ((select app_private.has_verified_session()));
create policy verified_device_required on public.profile_badges as restrictive
  for all to authenticated using ((select app_private.has_verified_session()))
  with check ((select app_private.has_verified_session()));
create policy verified_device_required on public.user_early_access_privileges as restrictive
  for all to authenticated using ((select app_private.has_verified_session()))
  with check ((select app_private.has_verified_session()));

revoke all on public.waitlist_signups,public.early_access_grants,public.profile_badges,public.user_early_access_privileges from public,anon,authenticated;
grant all on public.waitlist_signups,public.early_access_grants,public.profile_badges,public.user_early_access_privileges to service_role;

-- Public waitlist intake. Duplicate emails return the same minimal shape without
-- exposing whether the address was already stored, and the address is normalized.
create function public.join_waitlist(
  p_email text,
  p_name text,
  p_role_intent text,
  p_state text,
  p_country text,
  p_referral_code text,
  p_consent boolean
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_email text:=lower(btrim(coalesce(p_email,'')));
  v_name text:=nullif(btrim(coalesce(p_name,'')),'');
  v_role text:=coalesce(nullif(btrim(coalesce(p_role_intent,'')),''),'regular');
  v_state text:=nullif(btrim(coalesce(p_state,'')),'');
  v_country text:=upper(coalesce(nullif(btrim(coalesce(p_country,'')),''),'NG'));
  v_referral text:=nullif(upper(btrim(coalesce(p_referral_code,''))),'');
  v_id uuid;
begin
  if p_consent is distinct from true then
    raise exception 'waitlist_consent_required' using errcode='22023';
  end if;
  if char_length(v_email) not between 5 and 254 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'invalid_waitlist_email' using errcode='22023';
  end if;
  if v_name is not null and char_length(v_name) not between 1 and 80 then
    raise exception 'invalid_waitlist_name' using errcode='22023';
  end if;
  if v_role not in ('student','regular','provider','news_reporter','sponsor') then
    raise exception 'invalid_waitlist_role' using errcode='22023';
  end if;
  if v_state is not null and char_length(v_state) not between 2 and 60 then
    raise exception 'invalid_waitlist_state' using errcode='22023';
  end if;
  if v_country !~ '^[A-Z]{2}$' then
    raise exception 'invalid_waitlist_country' using errcode='22023';
  end if;
  if v_referral is not null and char_length(v_referral) not between 2 and 40 then
    raise exception 'invalid_waitlist_referral' using errcode='22023';
  end if;

  insert into public.waitlist_signups(email,name,role_intent,state,country,referral_code,consent_waitlist)
  values(v_email,v_name,v_role,v_state,v_country,v_referral,true)
  on conflict(email) do nothing
  returning id into v_id;

  if v_id is null then
    return jsonb_build_object('status','already_on_waitlist');
  end if;
  insert into public.audit_events(action,target_type,target_id,metadata)
    values('waitlist_signup_created','waitlist_signup',v_id,jsonb_build_object('role_intent',v_role,'country',v_country,'has_referral',v_referral is not null));
  return jsonb_build_object('status','joined');
end; $$;
revoke all on function public.join_waitlist(text,text,text,text,text,text,boolean) from public;
grant execute on function public.join_waitlist(text,text,text,text,text,text,boolean) to anon,authenticated,service_role;

-- Server-side privilege application. No client write can grant a badge, trial or credit.
create function app_private.apply_early_access_grant(
  p_user_id uuid,
  p_grant_id uuid,
  p_privilege_type text,
  p_privilege_value jsonb,
  p_expires_at timestamptz
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_value jsonb:=coalesce(p_privilege_value,'{}'::jsonb);
  v_badge boolean:=false;
  v_priority boolean:=false;
  v_plus_days integer:=0;
  v_boost_credits integer:=0;
  v_days_text text;
  v_ent public.ad_reduction_entitlements%rowtype;
  v_trial_until timestamptz;
  v_applied jsonb:='{}'::jsonb;
begin
  if p_privilege_type not in ('early_supporter','priority_verification','plus_trial_days','boost_credit','combined') then
    raise exception 'invalid_privilege_type' using errcode='22023';
  end if;
  if jsonb_typeof(v_value)<>'object' then
    raise exception 'invalid_privilege_value' using errcode='22023';
  end if;

  v_badge := p_privilege_type in ('early_supporter','combined') or coalesce((v_value->>'early_supporter')::boolean,false);
  v_priority := p_privilege_type='priority_verification' or (p_privilege_type='combined' and coalesce((v_value->>'priority_verification')::boolean,true));

  if p_privilege_type in ('plus_trial_days','combined') then
    v_days_text := case when p_privilege_type='plus_trial_days' then coalesce(v_value->>'days',v_value->>'plus_trial_days','14') else coalesce(v_value->>'plus_trial_days','14') end;
    v_plus_days := case when v_days_text ~ '^[0-9]{1,3}$' then greatest(1,least(v_days_text::integer,90)) else 14 end;
  end if;
  if p_privilege_type in ('boost_credit','combined') then
    v_days_text := case when p_privilege_type='boost_credit' then coalesce(v_value->>'credits',v_value->>'boost_credits','1') else coalesce(v_value->>'boost_credits','1') end;
    v_boost_credits := case when v_days_text ~ '^[0-9]{1,2}$' then greatest(0,least(v_days_text::integer,10)) else 1 end;
  end if;

  if v_badge then
    insert into public.profile_badges(user_id,badge_key,grant_id,awarded_at)
    values(p_user_id,'early_supporter',p_grant_id,now())
    on conflict(user_id,badge_key) do nothing;
    v_applied:=v_applied||jsonb_build_object('early_supporter',true,'badge','Early Supporter');
  end if;

  if v_priority or v_plus_days>0 or v_boost_credits>0 then
    insert into public.user_early_access_privileges(user_id,priority_verification,boost_credits,updated_at)
    values(p_user_id,v_priority,v_boost_credits,now())
    on conflict(user_id) do update set
      priority_verification=public.user_early_access_privileges.priority_verification or excluded.priority_verification,
      boost_credits=least(100,public.user_early_access_privileges.boost_credits+excluded.boost_credits),
      updated_at=now();
  end if;
  if v_priority then v_applied:=v_applied||jsonb_build_object('priority_verification',true); end if;

  if v_plus_days>0 then
    select * into v_ent from public.ad_reduction_entitlements where user_id=p_user_id for update;
    if not found then
      insert into public.ad_reduction_entitlements(user_id,tier,status,starts_at,ends_at)
      values(p_user_id,'plus','active',now(),now()+make_interval(days=>v_plus_days))
      returning * into v_ent;
    elsif v_ent.tier='premium' and v_ent.status='active' and (v_ent.ends_at is null or v_ent.ends_at>now()) then
      -- Never downgrade an active Premium plan to a Plus trial.
      null;
    elsif v_ent.tier='plus' and v_ent.status='active' and (v_ent.ends_at is null or v_ent.ends_at>now()) then
      update public.ad_reduction_entitlements
      set ends_at=greatest(coalesce(ends_at,now()),now()+make_interval(days=>v_plus_days)),updated_at=now()
      where user_id=p_user_id returning * into v_ent;
    else
      update public.ad_reduction_entitlements
      set tier='plus',status='active',starts_at=now(),ends_at=now()+make_interval(days=>v_plus_days),updated_at=now()
      where user_id=p_user_id returning * into v_ent;
    end if;
    v_trial_until:=v_ent.ends_at;
    update public.user_early_access_privileges
    set plus_trial_until=greatest(coalesce(plus_trial_until,now()),v_trial_until),updated_at=now()
    where user_id=p_user_id;
    v_applied:=v_applied||jsonb_build_object('plus_trial_days',v_plus_days,'plus_trial_until',v_trial_until);
  end if;
  if v_boost_credits>0 then
    v_applied:=v_applied||jsonb_build_object('boost_credits',v_boost_credits);
  end if;

  return v_applied;
end; $$;
revoke all on function app_private.apply_early_access_grant(uuid,uuid,text,jsonb,timestamptz) from public,anon,authenticated;

create function public.get_my_early_access_status()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  v_user uuid:=auth.uid();
  v_badge boolean:=false;
  v_priv public.user_early_access_privileges%rowtype;
  v_types jsonb:='[]'::jsonb;
  v_privileges jsonb:='[]'::jsonb;
  v_expires timestamptz;
  v_count integer:=0;
begin
  if v_user is null then raise exception 'sign_in_required' using errcode='42501'; end if;
  v_badge:=exists(select 1 from public.profile_badges where user_id=v_user and badge_key='early_supporter');
  select * into v_priv from public.user_early_access_privileges where user_id=v_user;
  select coalesce(jsonb_agg(distinct g.privilege_type),'[]'::jsonb),count(*)::integer,max(g.expires_at)
    into v_types,v_count,v_expires
    from public.early_access_grants g where g.redeemed_by_user_id=v_user;
  if v_badge then v_privileges:=v_privileges||'"early_supporter"'::jsonb; end if;
  if coalesce(v_priv.priority_verification,false) then v_privileges:=v_privileges||'"priority_verification"'::jsonb; end if;
  if coalesce(v_priv.plus_trial_until,now()-interval '1 second')>now() then v_privileges:=v_privileges||'"plus_trial_days"'::jsonb; end if;
  if coalesce(v_priv.boost_credits,0)>0 then v_privileges:=v_privileges||'"boost_credit"'::jsonb; end if;
  return jsonb_build_object(
    'is_early_supporter',v_badge,
    'early_supporter',v_badge,
    'badge',case when v_badge then 'Early Supporter' else null end,
    'priority_verification',coalesce(v_priv.priority_verification,false),
    'plus_trial_until',v_priv.plus_trial_until,
    'boost_credits',coalesce(v_priv.boost_credits,0),
    'privileges',v_privileges,
    'redeemed_privilege_types',v_types,
    'redeemed_count',v_count,
    'expires_at',v_expires
  );
end; $$;
revoke all on function public.get_my_early_access_status() from public,anon;
grant execute on function public.get_my_early_access_status() to authenticated,service_role;

create function public.redeem_early_access(p_invite_code text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_user uuid:=auth.uid();
  v_code text:=upper(btrim(coalesce(p_invite_code,'')));
  v_email text;
  v_grant public.early_access_grants%rowtype;
  v_applied jsonb;
begin
  if v_user is null then raise exception 'sign_in_required' using errcode='42501'; end if;
  if char_length(v_code) not between 6 and 40 then
    raise exception 'invalid_invite_code' using errcode='22023';
  end if;
  select lower(btrim(coalesce(u.email,''))) into v_email from auth.users u where u.id=v_user;
  if v_email is null or v_email='' then
    raise exception 'account_email_required' using errcode='42501';
  end if;

  select * into v_grant from public.early_access_grants where invite_code=v_code for update;
  if not found then raise exception 'invite_code_unavailable' using errcode='P0002'; end if;
  if v_grant.status='redeemed' then raise exception 'invite_already_redeemed' using errcode='23505'; end if;
  if v_grant.status='cancelled' then raise exception 'invite_code_unavailable' using errcode='P0002'; end if;
  if v_grant.status='expired' or (v_grant.expires_at is not null and v_grant.expires_at<=now()) then
    raise exception 'invite_code_expired' using errcode='22023';
  end if;
  if v_grant.email is not null and lower(btrim(v_grant.email))<>v_email then
    raise exception 'invite_email_mismatch' using errcode='42501';
  end if;

  v_applied:=app_private.apply_early_access_grant(v_user,v_grant.id,v_grant.privilege_type,v_grant.privilege_value,v_grant.expires_at);
  update public.early_access_grants
  set status='redeemed',redeemed_by_user_id=v_user,redeemed_at=now()
  where id=v_grant.id;
  insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata)
    values(v_user,'early_access_redeemed','early_access_grant',v_grant.id,
      jsonb_build_object('privilege_type',v_grant.privilege_type,'applied',v_applied));
  return public.get_my_early_access_status()||jsonb_build_object(
    'redeemed',true,
    'privilege_type',v_grant.privilege_type,
    'applied',v_applied
  );
end; $$;
revoke all on function public.redeem_early_access(text) from public,anon;
grant execute on function public.redeem_early_access(text) to authenticated,service_role;

-- Auto-apply matching active email grants after login or signup. Called by the
-- signed-in client and is safe to repeat because redemption is transactional.
create function public.apply_early_access_for_current_user()
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_user uuid:=auth.uid();
  v_email text;
  v_grant public.early_access_grants%rowtype;
  v_applied jsonb;
  v_list jsonb:='[]'::jsonb;
  v_count integer:=0;
begin
  if v_user is null then raise exception 'sign_in_required' using errcode='42501'; end if;
  select lower(btrim(coalesce(u.email,''))) into v_email from auth.users u where u.id=v_user;
  if v_email is null or v_email='' then
    return public.get_my_early_access_status()||jsonb_build_object('applied',0,'applied_grants','[]'::jsonb);
  end if;
  for v_grant in
    select * from public.early_access_grants
    where status='active' and email is not null and lower(btrim(email))=v_email
      and (expires_at is null or expires_at>now())
    order by granted_at asc
    for update
  loop
    v_applied:=app_private.apply_early_access_grant(v_user,v_grant.id,v_grant.privilege_type,v_grant.privilege_value,v_grant.expires_at);
    update public.early_access_grants
    set status='redeemed',redeemed_by_user_id=v_user,redeemed_at=now()
    where id=v_grant.id;
    insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata)
      values(v_user,'early_access_auto_applied','early_access_grant',v_grant.id,
        jsonb_build_object('privilege_type',v_grant.privilege_type,'applied',v_applied));
    v_list:=v_list||jsonb_build_array(jsonb_build_object('grant_id',v_grant.id,'privilege_type',v_grant.privilege_type));
    v_count:=v_count+1;
  end loop;
  return public.get_my_early_access_status()||jsonb_build_object('applied',v_count,'applied_grants',v_list);
end; $$;
revoke all on function public.apply_early_access_for_current_user() from public,anon;
grant execute on function public.apply_early_access_for_current_user() to authenticated,service_role;

-- Web-only administrator RPCs, service_role only. The product API additionally
-- requires an administrator role with AAL2 before calling them.
create function public.admin_list_waitlist(p_actor_id uuid,p_status text default null,p_limit integer default 100)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_status text:=nullif(btrim(coalesce(p_status,'')),''); v_limit integer:=greatest(1,least(coalesce(p_limit,100),500)); v_rows jsonb;
begin
  if not public.service_user_has_role(p_actor_id,'admin') then raise exception 'admin_required' using errcode='42501'; end if;
  if v_status is not null and v_status not in ('waiting','invited','accepted','declined') then raise exception 'invalid_waitlist_status' using errcode='22023'; end if;
  select coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) into v_rows from (
    select id,email,name,role_intent,state,country,referral_code,status,consent_waitlist,created_at,invited_at,accepted_at
    from public.waitlist_signups
    where v_status is null or status=v_status
    order by created_at desc limit v_limit
  ) r;
  insert into public.audit_events(actor_user_id,action,target_type,metadata)
    values(p_actor_id,'waitlist_listed','waitlist_signup',jsonb_build_object('status_filter',v_status,'limit',v_limit));
  return jsonb_build_object('signups',v_rows);
end; $$;
revoke all on function public.admin_list_waitlist(uuid,text,integer) from public,anon,authenticated;
grant execute on function public.admin_list_waitlist(uuid,text,integer) to service_role;

create function public.admin_update_waitlist_status(p_actor_id uuid,p_signup_id uuid,p_status text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_status text:=btrim(coalesce(p_status,'')); v_row public.waitlist_signups%rowtype;
begin
  if not public.service_user_has_role(p_actor_id,'admin') then raise exception 'admin_required' using errcode='42501'; end if;
  if v_status not in ('waiting','invited','accepted','declined') then raise exception 'invalid_waitlist_status' using errcode='22023'; end if;
  update public.waitlist_signups
  set status=v_status,
      invited_at=case when v_status in ('invited','accepted') then coalesce(invited_at,now()) else invited_at end,
      accepted_at=case when v_status='accepted' then coalesce(accepted_at,now()) else accepted_at end
  where id=p_signup_id returning * into v_row;
  if not found then raise exception 'waitlist_signup_unavailable' using errcode='P0002'; end if;
  insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata)
    values(p_actor_id,'waitlist_status_updated','waitlist_signup',p_signup_id,jsonb_build_object('status',v_status));
  return jsonb_build_object('id',v_row.id,'status',v_row.status,'invited_at',v_row.invited_at,'accepted_at',v_row.accepted_at);
end; $$;
revoke all on function public.admin_update_waitlist_status(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.admin_update_waitlist_status(uuid,uuid,text) to service_role;

create function public.admin_generate_early_access_grant(
  p_actor_id uuid,
  p_email text,
  p_privilege_type text,
  p_privilege_value jsonb default '{}'::jsonb,
  p_expires_at timestamptz default null,
  p_invite_code text default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_email text:=nullif(lower(btrim(coalesce(p_email,''))),'');
  v_type text:=coalesce(nullif(btrim(coalesce(p_privilege_type,'')),''),'early_supporter');
  v_value jsonb:=coalesce(p_privilege_value,'{}'::jsonb);
  v_code text:=nullif(upper(btrim(coalesce(p_invite_code,''))),'');
  v_row public.early_access_grants%rowtype;
begin
  if not public.service_user_has_role(p_actor_id,'admin') then raise exception 'admin_required' using errcode='42501'; end if;
  if v_email is not null and (char_length(v_email) not between 5 and 254 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$') then
    raise exception 'invalid_grant_email' using errcode='22023';
  end if;
  if v_type not in ('early_supporter','priority_verification','plus_trial_days','boost_credit','combined') then
    raise exception 'invalid_privilege_type' using errcode='22023';
  end if;
  if jsonb_typeof(v_value)<>'object' or octet_length(v_value::text)>2000 then
    raise exception 'invalid_privilege_value' using errcode='22023';
  end if;
  if p_expires_at is not null and p_expires_at<=now() then
    raise exception 'invalid_grant_expiry' using errcode='22023';
  end if;
  if v_code is null then
    loop
      v_code:='SIGNAL-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,8));
      exit when not exists(select 1 from public.early_access_grants where invite_code=v_code);
    end loop;
  elsif char_length(v_code) not between 6 and 40 then
    raise exception 'invalid_invite_code' using errcode='22023';
  elsif exists(select 1 from public.early_access_grants where invite_code=v_code) then
    raise exception 'invite_code_exists' using errcode='23505';
  end if;
  insert into public.early_access_grants(email,invite_code,privilege_type,privilege_value,granted_by,expires_at)
  values(v_email,v_code,v_type,v_value,p_actor_id,p_expires_at)
  returning * into v_row;
  insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata)
    values(p_actor_id,'early_access_grant_created','early_access_grant',v_row.id,
      jsonb_build_object('privilege_type',v_type,'has_email',v_email is not null,'expires_at',p_expires_at));
  return jsonb_build_object(
    'id',v_row.id,'email',v_row.email,'invite_code',v_row.invite_code,
    'privilege_type',v_row.privilege_type,'privilege_value',v_row.privilege_value,
    'status',v_row.status,'expires_at',v_row.expires_at,'granted_at',v_row.granted_at
  );
end; $$;
revoke all on function public.admin_generate_early_access_grant(uuid,text,text,jsonb,timestamptz,text) from public,anon,authenticated;
grant execute on function public.admin_generate_early_access_grant(uuid,text,text,jsonb,timestamptz,text) to service_role;

create function public.admin_generate_invite_codes(
  p_actor_id uuid,
  p_count integer,
  p_privilege_type text,
  p_privilege_value jsonb default '{}'::jsonb,
  p_expires_at timestamptz default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_count integer:=greatest(1,least(coalesce(p_count,1),50)); v_list jsonb:='[]'::jsonb; v_grant jsonb; i integer;
begin
  if not public.service_user_has_role(p_actor_id,'admin') then raise exception 'admin_required' using errcode='42501'; end if;
  for i in 1..v_count loop
    v_grant:=public.admin_generate_early_access_grant(p_actor_id,null,p_privilege_type,p_privilege_value,p_expires_at,null);
    v_list:=v_list||jsonb_build_array(v_grant);
  end loop;
  insert into public.audit_events(actor_user_id,action,target_type,metadata)
    values(p_actor_id,'early_access_codes_generated','early_access_grant',jsonb_build_object('count',v_count,'privilege_type',p_privilege_type));
  return jsonb_build_object('grants',v_list);
end; $$;
revoke all on function public.admin_generate_invite_codes(uuid,integer,text,jsonb,timestamptz) from public,anon,authenticated;
grant execute on function public.admin_generate_invite_codes(uuid,integer,text,jsonb,timestamptz) to service_role;

create function public.admin_list_early_access_grants(p_actor_id uuid,p_limit integer default 100)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_limit integer:=greatest(1,least(coalesce(p_limit,100),500)); v_rows jsonb;
begin
  if not public.service_user_has_role(p_actor_id,'admin') then raise exception 'admin_required' using errcode='42501'; end if;
  select coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) into v_rows from (
    select id,email,invite_code,privilege_type,privilege_value,granted_at,granted_by,expires_at,redeemed_by_user_id,redeemed_at,status
    from public.early_access_grants order by granted_at desc limit v_limit
  ) r;
  return jsonb_build_object('grants',v_rows);
end; $$;
revoke all on function public.admin_list_early_access_grants(uuid,integer) from public,anon,authenticated;
grant execute on function public.admin_list_early_access_grants(uuid,integer) to service_role;

-- Surface the server-side Early Supporter badge on private profile details.
create or replace function public.get_profile_details(p_user_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v public.profiles%rowtype;
begin
  select * into v from public.profiles where id=p_user_id;
  if not found then raise exception 'profile_unavailable' using errcode='P0002'; end if;
  return jsonb_build_object(
    'userId',v.id,
    'displayName',v.display_name,
    'username',v.username,
    'bio',v.bio,
    'schoolAttended',v.school_attended,
    'relationshipStatus',v.relationship_status,
    'city',v.city,
    'stateName',v.state_name,
    'country',v.country,
    'visibility',v.visibility,
    'locationPermission',v.location_permission,
    'hasPhoto',v.photo_object_path is not null,
    'earlySupporter',exists(select 1 from public.profile_badges b where b.user_id=p_user_id and b.badge_key='early_supporter')
  );
end; $$;
revoke all on function public.get_profile_details(uuid) from public,anon,authenticated;
grant execute on function public.get_profile_details(uuid) to service_role;

commit;
