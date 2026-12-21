begin;
-- Project Signal: a shared service community plus occupation-checked groups.

-- Older communities are professional spaces by default. The shared community is explicitly open.
alter table public.communities
  add column if not exists access_type text not null default 'occupation_verified';
alter table public.communities drop constraint if exists communities_access_type_check;
alter table public.communities add constraint communities_access_type_check
  check (access_type in ('open','occupation_verified'));

create table if not exists public.community_occupation_requests (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  kyc_application_id uuid not null references public.kyc_applications(id) on delete cascade,
  community_name text not null check (char_length(btrim(community_name)) between 3 and 100),
  category_key text not null check (char_length(btrim(category_key)) between 2 and 80),
  verified_occupation text not null check (char_length(btrim(verified_occupation)) between 2 and 120),
  verified_category text not null check (verified_category in ('artisan','trader')),
  applicant_note text check (applicant_note is null or char_length(applicant_note) <= 1000),
  status text not null default 'pending' check (status in ('pending','approved','rejected','withdrawn','revoked')),
  review_reason text check (review_reason is null or char_length(review_reason) <= 1000),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status in ('pending','withdrawn') and reviewed_at is null)
      or (status in ('approved','rejected','revoked') and reviewed_at is not null))
);
create index if not exists community_occupation_requests_queue_idx
  on public.community_occupation_requests(status, created_at) where status='pending';
create index if not exists community_occupation_requests_user_idx
  on public.community_occupation_requests(user_id, created_at desc);
create unique index if not exists community_occupation_requests_one_open_idx
  on public.community_occupation_requests(community_id,user_id) where status in ('pending','approved');
create trigger community_occupation_requests_touch_updated_at
  before update on public.community_occupation_requests for each row execute function public.touch_updated_at();

-- Existing members of older professional spaces must re-confirm access under the new checks.
update public.community_memberships m set status='left'
  from public.communities c
  where c.id=m.community_id and c.access_type='occupation_verified' and m.status='active';

alter table public.community_occupation_requests enable row level security;
-- Preserve the app-wide trusted-device gate for every new public-schema table.
drop policy if exists verified_device_required on public.community_occupation_requests;
create policy verified_device_required on public.community_occupation_requests as restrictive
  for all to authenticated
  using ((select app_private.has_verified_session()))
  with check ((select app_private.has_verified_session()));
revoke all on table public.community_occupation_requests from anon, authenticated;
grant all on table public.community_occupation_requests to service_role;

-- Add access_type to the public directory without changing existing columns.
create or replace view public.community_directory with (security_barrier = true, security_invoker = true) as
  select id, slug, name, description, rules, category_key, created_at, access_type
  from public.communities where status = 'published';

-- Create the starting groups. Existing groups and their rules are not overwritten.
insert into public.communities(slug,name,description,rules,category_key,access_type,status)
values
 ('signal-service-community','General Service Community',
  'A shared place for customers, workers and local business owners to ask questions, share useful advice and find their way around Project Signal.',
  'Be respectful. Ask questions in good faith. Keep adverts in the right place. Do not spam, insult people, threaten anyone, post private details or pretend to be someone else. No scams, fake job offers or requests for passwords, PINs, one-time codes or bank details. Ask before sending someone a private message. Report problems to the moderators. Repeated or serious breaches can lead to removal.',
  'General services','open','published'),
 ('home-repairs-trades','Home Repairs & Trades',
  'For checked tradespeople who work on homes, buildings, plumbing, electrical jobs and other repairs.',
  'This group is for members whose trade has been checked. Share useful advice and real work experience. Do not claim skills or licences you do not have. Never post a customer''s address, messages or photos without permission. No scams, fake jobs, spam, insults or unsafe instructions. Put adverts in the right place and tell the truth about prices. Report problems to the moderators.',
  'Home repairs','occupation_verified','published'),
 ('learning-training','Learning & Training',
  'For checked tutors, trainers and people who provide learning or skills services.',
  'This group is for members whose work has been checked. Be honest about your training and experience. Do not promise certificates or jobs you cannot provide. Respect learners and protect their personal details. No fake courses, payment scams, spam or insults. Keep adverts relevant and report problems to the moderators.',
  'Learning','occupation_verified','published'),
 ('events-party-services','Events & Party Services',
  'For checked event planners, decorators, photographers, caterers and other event workers.',
  'This group is for members whose work has been checked. Be clear about prices, deposits, dates and what is included. Do not share a customer''s photos or event details without permission. No fake bookings, misleading offers, spam or insults. Keep adverts relevant and report problems to the moderators.',
  'Events','occupation_verified','published'),
 ('transport-delivery','Transport & Delivery',
  'For checked drivers, dispatch riders, delivery workers and other transport service providers.',
  'This group is for members whose work has been checked. Put safety first and follow the rules that apply to your work. Be honest about fares, delivery times and service areas. Do not share customers'' addresses or phone numbers. No fake jobs, unsafe requests, spam or insults. Report problems to the moderators.',
  'Transport','occupation_verified','published'),
 ('food-catering','Food & Catering',
  'For checked food sellers, cooks, bakers, caterers and other food service providers.',
  'This group is for members whose work has been checked. Be honest about ingredients, prices and delivery. Keep food handling safe and mention important allergy information when relevant. Do not make claims you cannot support. No scams, spam or insults. Report problems to the moderators.',
  'Food','occupation_verified','published'),
 ('technology-phone-repairs','Technology & Phone Repairs',
  'For checked phone repairers, computer technicians, developers and other technology service providers.',
  'This group is for members whose work has been checked. Never share a customer''s files, passwords, PINs or private information. Get permission before opening, copying or keeping someone''s data. Be honest about parts, prices and repairs. No scams, stolen-device deals, spam or insults. Report problems to the moderators.',
  'Technology','occupation_verified','published'),
 ('personal-care-beauty','Personal Care & Beauty',
  'For checked barbers, hairdressers, make-up artists, nail technicians and other personal care providers.',
  'This group is for members whose work has been checked. Treat everyone with respect and protect customer photos and personal details. Be clear about prices, appointments and hygiene. Do not make false claims about products or results. No scams, spam or insults. Report problems to the moderators.',
  'Personal services','occupation_verified','published'),
 ('other-local-services','Other Local Services',
  'For checked service providers whose work does not fit one of the other groups.',
  'This group is for members whose work has been checked. Describe your work honestly and keep advice useful. Do not share private customer details, make false claims or post misleading offers. No scams, spam, threats or insults. Report problems to the moderators.',
  'Other','occupation_verified','published')
on conflict (slug) do nothing;

-- Application intake: only an already-approved artisan/trader verification can request a trade-group place.
create or replace function public.request_community_occupation_access(
  p_user_id uuid, p_community_id uuid, p_note text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  c public.communities%rowtype;
  k public.kyc_applications%rowtype;
  existing public.community_occupation_requests%rowtype;
  v_id uuid;
begin
  if p_note is not null and char_length(btrim(p_note)) > 1000 then
    raise exception 'note_too_long' using errcode='22023';
  end if;
  select * into c from public.communities where id=p_community_id and status='published' for update;
  if not found or c.access_type <> 'occupation_verified' then
    raise exception 'professional_group_unavailable' using errcode='P0002';
  end if;
  if not exists(select 1 from public.profiles where id=p_user_id and adult_verified_at is not null) then
    raise exception 'account_verification_required' using errcode='42501';
  end if;
  select * into k from public.kyc_applications
   where user_id=p_user_id and status='approved' and category in ('artisan','trader')
   order by reviewed_at desc nulls last, created_at desc limit 1;
  if not found then raise exception 'approved_trade_verification_required' using errcode='42501'; end if;

  select * into existing from public.community_occupation_requests
   where community_id=p_community_id and user_id=p_user_id and status in ('pending','approved') limit 1;
  if found then return jsonb_build_object('id',existing.id,'status',existing.status); end if;

  insert into public.community_occupation_requests(
    community_id,user_id,kyc_application_id,community_name,category_key,
    verified_occupation,verified_category,applicant_note,status
  ) values (
    c.id,p_user_id,k.id,c.name,c.category_key,k.occupation,k.category,nullif(btrim(coalesce(p_note,'')),''),'pending'
  ) returning id into v_id;
  insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata)
    values(p_user_id,'community_occupation_access_requested','community_occupation_request',v_id,
      jsonb_build_object('community_id',c.id,'category_key',c.category_key));
  return jsonb_build_object('id',v_id,'status','pending');
end; $$;
revoke all on function public.request_community_occupation_access(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.request_community_occupation_access(uuid,uuid,text) to service_role;

create or replace function public.review_community_occupation_request(
  p_actor_id uuid, p_request_id uuid, p_decision text, p_reason text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r public.community_occupation_requests%rowtype;
  c public.communities%rowtype;
  m_status text;
  v_status text;
begin
  if not (public.service_user_has_role(p_actor_id,'admin') or public.service_user_has_role(p_actor_id,'community_moderator')) then
    raise exception 'community_reviewer_required' using errcode='42501';
  end if;
  if p_decision not in ('approve','reject') or char_length(btrim(coalesce(p_reason,''))) not between 5 and 1000 then
    raise exception 'decision_and_reason_required' using errcode='22023';
  end if;
  select * into r from public.community_occupation_requests where id=p_request_id for update;
  if not found or r.status<>'pending' or r.user_id=p_actor_id then
    raise exception 'request_not_reviewable' using errcode='42501';
  end if;
  select * into c from public.communities where id=r.community_id for update;
  if not found or c.status<>'published' or c.access_type<>'occupation_verified' then
    raise exception 'professional_group_unavailable' using errcode='P0002';
  end if;
  if p_decision='approve' then
    if not exists(select 1 from public.kyc_applications k join public.profiles p on p.id=k.user_id
      where k.id=r.kyc_application_id and k.user_id=r.user_id and k.status='approved'
      and k.category in ('artisan','trader') and p.adult_verified_at is not null) then
      raise exception 'trade_verification_no_longer_valid' using errcode='42501';
    end if;
    select status into m_status from public.community_memberships where community_id=r.community_id and user_id=r.user_id for update;
    if m_status in ('muted','removed','banned') then
      raise exception 'membership_restricted' using errcode='42501';
    end if;
    v_status:='approved';
    insert into public.community_memberships(community_id,user_id,status,rules_version)
      values(r.community_id,r.user_id,'active',1)
      on conflict(community_id,user_id) do update set status='active';
  else
    v_status:='rejected';
  end if;
  update public.community_occupation_requests set status=v_status,review_reason=btrim(p_reason),reviewed_by=p_actor_id,reviewed_at=now()
    where id=r.id;
  insert into public.app_notifications(user_id,actor_id,title,body,kind)
    values(r.user_id,p_actor_id,
      case when v_status='approved' then 'Group access approved' else 'Group request update' end,
      case when v_status='approved' then format('You have been added to %s.',c.name)
        else left(format('Your request to join %s was declined. Reason: %s',c.name,btrim(p_reason)),1000) end,
      'review');
  insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata)
    values(p_actor_id,'community_occupation_access_reviewed','community_occupation_request',r.id,
      jsonb_build_object('decision',v_status,'community_id',r.community_id,'member_id',r.user_id));
  return jsonb_build_object('id',r.id,'status',v_status);
end; $$;
revoke all on function public.review_community_occupation_request(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.review_community_occupation_request(uuid,uuid,text,text) to service_role;

-- Update the join guard: verified trade-group approval cannot be bypassed by calling Join directly.
create or replace function public.set_community_membership(p_user_id uuid,p_community_id uuid,p_join boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_status text; v_access_type text;
begin
  if p_join is null then raise exception 'membership_action_required' using errcode='22023'; end if;
  select access_type into v_access_type from public.communities
    where id=p_community_id and (not p_join or status='published') for update;
  if not found then raise exception 'community_unavailable' using errcode='P0002'; end if;
  select status into v_status from public.community_memberships where community_id=p_community_id and user_id=p_user_id for update;
  if v_status in ('muted','removed','banned') then raise exception 'membership_restricted' using errcode='42501'; end if;
  if p_join then
    if not exists(select 1 from public.profiles where id=p_user_id and adult_verified_at is not null) then
      raise exception 'adult_verification_required' using errcode='42501';
    end if;
    if v_access_type='occupation_verified' and not exists(
      select 1 from public.community_occupation_requests r
      join public.kyc_applications k on k.id=r.kyc_application_id and k.user_id=r.user_id
      where r.community_id=p_community_id and r.user_id=p_user_id and r.status='approved'
        and k.status='approved' and k.category in ('artisan','trader')
    ) then raise exception 'approved_trade_group_access_required' using errcode='42501'; end if;
    insert into public.community_memberships(community_id,user_id,status) values(p_community_id,p_user_id,'active')
      on conflict(community_id,user_id) do update set status='active';
  else
    if v_status is null or v_status='left' then return jsonb_build_object('status','left'); end if;
    update public.community_memberships set status='left' where community_id=p_community_id and user_id=p_user_id;
  end if;
  insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata)
    values(p_user_id,case when p_join then 'community_joined' else 'community_left' end,'community',p_community_id,'{}');
  return jsonb_build_object('status',case when p_join then 'active' else 'left' end);
end; $$;
revoke all on function public.set_community_membership(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.set_community_membership(uuid,uuid,boolean) to service_role;

-- If checked business status is withdrawn, remove access to trade-only groups.
create or replace function app_private.revoke_trade_community_access_after_kyc_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_still_verified boolean;
begin
  if old.status='approved' and (new.status<>'approved' or new.category not in ('artisan','trader')) then
    select exists(select 1 from public.kyc_applications k where k.user_id=new.user_id
      and k.status='approved' and k.category in ('artisan','trader')) into v_still_verified;
    if not v_still_verified then
      update public.community_memberships m set status='removed'
        from public.communities c where c.id=m.community_id and c.access_type='occupation_verified'
          and m.user_id=new.user_id and m.status in ('active','muted');
      update public.community_occupation_requests set status='revoked',review_reason='Trade verification is no longer active.',reviewed_by=coalesce(new.reviewed_by,new.user_id),reviewed_at=now()
        where user_id=new.user_id and status='approved';
      insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata)
        values(coalesce(new.reviewed_by,new.user_id),'community_trade_access_revoked','user',new.user_id,
          jsonb_build_object('kyc_application_id',new.id));
    end if;
  end if;
  return new;
end; $$;
revoke all on function app_private.revoke_trade_community_access_after_kyc_change() from public,anon,authenticated;
drop trigger if exists revoke_trade_community_access_after_kyc_change on public.kyc_applications;
create trigger revoke_trade_community_access_after_kyc_change after update of status, category on public.kyc_applications
  for each row execute function app_private.revoke_trade_community_access_after_kyc_change();

commit;
