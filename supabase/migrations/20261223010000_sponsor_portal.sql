-- Project Signal Sponsor Portal.
-- Sponsor profiles and contribution requests are server-only; only the privacy-gated
-- showcase view exposes approved/fulfilled contributions to the public feed endpoint.
begin;

alter table public.app_media drop constraint if exists app_media_purpose_check;
alter table public.app_media add constraint app_media_purpose_check
  check (purpose in ('chat','news','social','sponsor'));
alter table public.app_media drop constraint if exists app_media_destination_check;
alter table public.app_media add constraint app_media_destination_check
  check (
    (purpose='chat' and num_nonnulls(thread_id,community_id)=1)
    or (purpose in ('news','social','sponsor') and thread_id is null and community_id is null)
  );

create table public.sponsor_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  organisation_name text not null check (char_length(btrim(organisation_name)) between 2 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger sponsor_profiles_touch_updated_at
  before update on public.sponsor_profiles
  for each row execute function public.touch_updated_at();

create table public.sponsor_requests (
  id uuid primary key default gen_random_uuid(),
  sponsor_id uuid not null references auth.users(id) on delete cascade,
  item_title text not null check (char_length(btrim(item_title)) between 2 and 120),
  quantity text not null check (char_length(btrim(quantity)) between 1 and 60),
  institution_id uuid references public.institutions(id) on delete set null,
  institution_name text not null check (char_length(btrim(institution_name)) between 2 and 160),
  state_name text not null check (state_name in (
    'Abia','Adamawa','Akwa Ibom','Anambra','Bauchi','Bayelsa','Benue','Borno',
    'Cross River','Delta','Ebonyi','Edo','Ekiti','Enugu','Federal Capital Territory',
    'Gombe','Imo','Jigawa','Kaduna','Kano','Katsina','Kebbi','Kogi','Kwara',
    'Lagos','Nasarawa','Niger','Ogun','Ondo','Osun','Oyo','Plateau','Rivers',
    'Sokoto','Taraba','Yobe','Zamfara'
  )),
  category text not null check (category in (
    'Books and supplies','Technology','School infrastructure','Learning support','Sports and arts','Other'
  )),
  estimated_value_kobo bigint not null check (estimated_value_kobo between 100 and 100000000000),
  note text check (note is null or char_length(note) <= 1000),
  photo_id uuid references public.app_media(id) on delete set null,
  status text not null default 'pending_review'
    check (status in ('pending_review','approved','fulfilled','declined')),
  review_reason text check (review_reason is null or char_length(review_reason) <= 1000),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  fulfilled_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (status in ('pending_review','declined') and published_at is null)
    or (status in ('approved','fulfilled') and published_at is not null)
  )
);
create index sponsor_requests_sponsor_idx
  on public.sponsor_requests(sponsor_id,created_at desc,id desc);
create index sponsor_requests_showcase_idx
  on public.sponsor_requests(published_at desc,id desc)
  where status in ('approved','fulfilled') and published_at is not null;
create index sponsor_requests_review_idx
  on public.sponsor_requests(created_at,id)
  where status='pending_review';
create trigger sponsor_requests_touch_updated_at
  before update on public.sponsor_requests
  for each row execute function public.touch_updated_at();

alter table public.sponsor_profiles enable row level security;
alter table public.sponsor_requests enable row level security;
create policy verified_device_required on public.sponsor_profiles
  as restrictive for all to authenticated
  using ((select app_private.has_verified_session()))
  with check ((select app_private.has_verified_session()));
create policy verified_device_required on public.sponsor_requests
  as restrictive for all to authenticated
  using ((select app_private.has_verified_session()))
  with check ((select app_private.has_verified_session()));
revoke all on public.sponsor_profiles, public.sponsor_requests from public, anon, authenticated;
grant all on public.sponsor_profiles, public.sponsor_requests to service_role;

create or replace function public.save_sponsor_profile(
  p_user_id uuid,
  p_organisation_name text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_name text:=btrim(coalesce(p_organisation_name,'')); v_row public.sponsor_profiles%rowtype;
begin
  if p_user_id is null or char_length(v_name) not between 2 and 120 then
    raise exception 'invalid_sponsor_profile' using errcode='22023';
  end if;
  if not exists(select 1 from public.profiles where id=p_user_id and adult_verified_at is not null)
     or exists(select 1 from public.account_restrictions where user_id=p_user_id and suspended) then
    raise exception 'verified_active_account_required' using errcode='42501';
  end if;
  insert into public.sponsor_profiles(user_id,organisation_name)
    values(p_user_id,v_name)
    on conflict (user_id) do update set organisation_name=excluded.organisation_name
    returning * into v_row;
  return jsonb_build_object('organisation_name',v_row.organisation_name,'updated_at',v_row.updated_at);
end; $$;
revoke all on function public.save_sponsor_profile(uuid,text) from public,anon,authenticated;
grant execute on function public.save_sponsor_profile(uuid,text) to service_role;

create or replace function public.create_sponsor_request(
  p_user_id uuid,
  p_item_title text,
  p_quantity text,
  p_institution_id uuid,
  p_institution_name text,
  p_state_name text,
  p_category text,
  p_estimated_value_kobo bigint,
  p_note text,
  p_photo_id uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_title text:=btrim(coalesce(p_item_title,''));
  v_quantity text:=btrim(coalesce(p_quantity,''));
  v_note text:=nullif(btrim(coalesce(p_note,'')),'');
  v_institution public.institutions%rowtype;
  v_name text; v_state text; v_media public.app_media%rowtype;
  v_id uuid;
begin
  if p_user_id is null or char_length(v_title) not between 2 and 120 or char_length(v_quantity) not between 1 and 60 then
    raise exception 'invalid_sponsor_request' using errcode='22023';
  end if;
  if p_category not in ('Books and supplies','Technology','School infrastructure','Learning support','Sports and arts','Other') then
    raise exception 'invalid_sponsor_category' using errcode='22023';
  end if;
  if p_estimated_value_kobo is null or p_estimated_value_kobo not between 100 and 100000000000 then
    raise exception 'invalid_sponsor_value' using errcode='22023';
  end if;
  if v_note is not null and char_length(v_note)>1000 then
    raise exception 'invalid_sponsor_note' using errcode='22023';
  end if;
  if not exists(select 1 from public.profiles where id=p_user_id and adult_verified_at is not null)
     or exists(select 1 from public.account_restrictions where user_id=p_user_id and suspended)
     or not exists(select 1 from public.sponsor_profiles where user_id=p_user_id) then
    raise exception 'verified_sponsor_profile_required' using errcode='42501';
  end if;
  if (select count(*) from public.sponsor_requests where sponsor_id=p_user_id and created_at>now()-interval '1 hour')>=10 then
    raise exception 'sponsor_request_rate_limited' using errcode='P0001';
  end if;

  if p_institution_id is not null then
    select * into v_institution from public.institutions where id=p_institution_id;
    if not found or v_institution.status<>'active' or v_institution.approval_status<>'approved' then
      raise exception 'institution_unavailable' using errcode='42501';
    end if;
    v_name:=v_institution.name;
    v_state:=coalesce(nullif(btrim(coalesce(p_state_name,'')),''),v_institution.state_name);
  else
    v_name:=btrim(coalesce(p_institution_name,''));
    v_state:=btrim(coalesce(p_state_name,''));
  end if;
  if char_length(coalesce(v_name,'')) not between 2 and 160 then
    raise exception 'institution_name_required' using errcode='22023';
  end if;
  if v_state is null or v_state not in (
    'Abia','Adamawa','Akwa Ibom','Anambra','Bauchi','Bayelsa','Benue','Borno',
    'Cross River','Delta','Ebonyi','Edo','Ekiti','Enugu','Federal Capital Territory',
    'Gombe','Imo','Jigawa','Kaduna','Kano','Katsina','Kebbi','Kogi','Kwara',
    'Lagos','Nasarawa','Niger','Ogun','Ondo','Osun','Oyo','Plateau','Rivers',
    'Sokoto','Taraba','Yobe','Zamfara'
  ) then
    raise exception 'nigerian_state_required' using errcode='22023';
  end if;

  if p_photo_id is not null then
    select * into v_media from public.app_media where id=p_photo_id for update;
    if not found or v_media.owner_id<>p_user_id or v_media.purpose<>'sponsor'
       or v_media.received_at is null or v_media.purged_at is not null
       or v_media.bound_at is not null or v_media.created_at<now()-interval '2 hours' then
      raise exception 'sponsor_photo_unavailable' using errcode='42501';
    end if;
    update public.app_media set bound_at=now() where id=p_photo_id;
  end if;

  insert into public.sponsor_requests(
    sponsor_id,item_title,quantity,institution_id,institution_name,state_name,
    category,estimated_value_kobo,note,photo_id
  ) values(
    p_user_id,v_title,v_quantity,p_institution_id,v_name,v_state,
    p_category,p_estimated_value_kobo,v_note,p_photo_id
  ) returning id into v_id;
  return jsonb_build_object(
    'id',v_id,'status','pending_review',
    'institution_name',v_name,'state_name',v_state,
    'estimated_value_kobo',p_estimated_value_kobo
  );
end; $$;
revoke all on function public.create_sponsor_request(uuid,text,text,uuid,text,text,text,bigint,text,uuid) from public,anon,authenticated;
grant execute on function public.create_sponsor_request(uuid,text,text,uuid,text,text,text,bigint,text,uuid) to service_role;

create or replace function public.review_sponsor_request(
  p_actor_id uuid,
  p_request_id uuid,
  p_decision text,
  p_reason text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_req public.sponsor_requests%rowtype; v_status text; v_reason text:=btrim(coalesce(p_reason,''));
begin
  if not public.service_user_has_role(p_actor_id,'admin') then
    raise exception 'admin_required' using errcode='42501';
  end if;
  if p_decision not in ('approve','decline','fulfill') then
    raise exception 'invalid_review_decision' using errcode='22023';
  end if;
  if char_length(v_reason) not between 5 and 1000 then
    raise exception 'review_reason_required' using errcode='22023';
  end if;
  select * into v_req from public.sponsor_requests where id=p_request_id for update;
  if not found then raise exception 'sponsor_request_not_found' using errcode='P0002'; end if;
  if v_req.sponsor_id=p_actor_id then raise exception 'self_review_not_allowed' using errcode='42501'; end if;
  v_status:=case p_decision when 'approve' then 'approved' when 'decline' then 'declined' else 'fulfilled' end;
  if p_decision='approve' and v_req.status<>'pending_review' then
    raise exception 'sponsor_request_not_pending' using errcode='P0001';
  elsif p_decision='decline' and v_req.status not in ('pending_review','approved') then
    raise exception 'sponsor_request_not_reviewable' using errcode='P0001';
  elsif p_decision='fulfill' and v_req.status<>'approved' then
    raise exception 'sponsor_request_not_approved' using errcode='P0001';
  end if;
  update public.sponsor_requests
  set status=v_status,
      review_reason=v_reason,
      reviewed_by=p_actor_id,
      reviewed_at=now(),
      published_at=case when v_status in ('approved','fulfilled') then coalesce(published_at,now()) else null end,
      fulfilled_at=case when v_status='fulfilled' then now() else fulfilled_at end
  where id=p_request_id;
  insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata)
    values(p_actor_id,'sponsor_request_reviewed','sponsor_request',p_request_id,jsonb_build_object('decision',p_decision,'reason',v_reason));
  insert into public.app_notifications(user_id,actor_id,title,body,kind)
    values(v_req.sponsor_id,p_actor_id,'Sponsor request update',
      'Your sponsored contribution is now '||replace(v_status,'_',' ')||'. Open the Sponsor Portal for details.','review');
  return jsonb_build_object('id',p_request_id,'status',v_status);
end; $$;
revoke all on function public.review_sponsor_request(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.review_sponsor_request(uuid,uuid,text,text) to service_role;

create view public.sponsor_showcase_feed with (security_barrier=true,security_invoker=true) as
select r.id,
       s.organisation_name as sponsor_name,
       r.item_title, r.quantity, r.institution_name, r.state_name,
       r.category, r.estimated_value_kobo, r.status,
       r.published_at, r.fulfilled_at,
       (r.photo_id is not null and exists(
         select 1 from public.app_media m where m.id=r.photo_id and m.purged_at is null
       )) as has_photo
from public.sponsor_requests r
join public.sponsor_profiles s on s.user_id=r.sponsor_id
where r.status in ('approved','fulfilled') and r.published_at is not null;
revoke all on public.sponsor_showcase_feed from public,anon,authenticated;
grant select on public.sponsor_showcase_feed to service_role;

create or replace function public.read_app_feed(p_feed text,p_user_id uuid default null,p_limit integer default 50)
returns jsonb language plpgsql security definer set search_path='' as $function$
declare v_order text;v_result jsonb;v_previous text:=current_setting('request.jwt.claim.sub',true);v_limit integer:=greatest(1,least(coalesce(p_limit,50),100));
begin
 case p_feed
 when 'need_summary_feed' then v_order:='published_at';
 when 'public_proposal_feed' then v_order:='published_at';
 when 'service_listing_feed' then v_order:='created_at';
 when 'service_review_feed' then v_order:='created_at';
 when 'community_directory' then v_order:='created_at';
 when 'community_post_feed' then v_order:='created_at';
 when 'social_post_feed' then v_order:='created_at';
 when 'social_following_post_feed' then v_order:='created_at';
 when 'news_feed' then v_order:='published_at';
 when 'funded_campaign_feed' then v_order:='ends_at';
 when 'crypto_campaign_feed' then v_order:='reviewed_at';
 when 'sponsor_showcase_feed' then v_order:='published_at';
 else raise exception 'unknown_feed' using errcode='22023'; end case;
 if p_feed in ('community_post_feed','social_post_feed','social_following_post_feed','funded_campaign_feed') and p_user_id is null then raise exception 'sign_in_required' using errcode='42501'; end if;
 if p_user_id is not null and exists(select 1 from public.account_restrictions where user_id=p_user_id and suspended) then raise exception 'account_suspended' using errcode='42501';end if;
 perform set_config('request.jwt.claim.sub',coalesce(p_user_id::text,''),true);
 execute format('select coalesce(jsonb_agg(to_jsonb(q)),''[]''::jsonb) from (select * from public.%I order by %I desc,id desc limit $1) q',p_feed,v_order) into v_result using v_limit;
 perform set_config('request.jwt.claim.sub',coalesce(v_previous,''),true);
 return v_result;
end; $function$;
revoke all on function public.read_app_feed(text,uuid,integer) from public,anon,authenticated;
grant execute on function public.read_app_feed(text,uuid,integer) to service_role;

commit;
