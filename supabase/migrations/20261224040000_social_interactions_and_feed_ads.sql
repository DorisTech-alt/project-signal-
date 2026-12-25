-- Project Signal social interactions and native in-feed sponsor cards.
-- All writes remain mediated by authenticated Edge Functions / service-role RPCs.
begin;

alter table public.social_posts add column if not exists edited_at timestamptz;

alter table public.social_comments
  add column if not exists parent_id uuid references public.social_comments(id) on delete set null;
alter table public.social_comments drop constraint if exists social_comments_parent_check;
alter table public.social_comments add constraint social_comments_parent_check
  check (parent_id is null or parent_id <> id);
create index if not exists social_comments_parent_idx on public.social_comments(parent_id) where parent_id is not null;

create table public.social_post_saves (
  post_id uuid not null references public.social_posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(post_id,user_id)
);
create index social_post_saves_user_idx on public.social_post_saves(user_id,created_at desc);

create table public.social_post_hides (
  post_id uuid not null references public.social_posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(post_id,user_id)
);
create index social_post_hides_user_idx on public.social_post_hides(user_id,created_at desc);

create table public.social_author_mutes (
  muter_id uuid not null references auth.users(id) on delete cascade,
  muted_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(muter_id,muted_id),
  check(muter_id<>muted_id)
);
create index social_author_mutes_muter_idx on public.social_author_mutes(muter_id,created_at desc);

create table public.feed_ad_campaigns (
  id uuid primary key default gen_random_uuid(),
  sponsor_name text not null check(char_length(btrim(sponsor_name)) between 2 and 120),
  headline text not null check(char_length(btrim(headline)) between 2 and 140),
  body text not null check(char_length(btrim(body)) between 2 and 400),
  cta_label text not null default 'Learn more' check(char_length(btrim(cta_label)) between 2 and 40),
  destination_url text not null check(destination_url ~ '^https://[^[:space:]]+$'),
  surfaces text[] not null check(
    cardinality(surfaces) > 0
    and surfaces <@ array['discover','news','markets','sponsor']::text[]
  ),
  label text not null default 'Sponsored' check(label in ('Sponsored','Promoted')),
  status text not null default 'draft' check(status in ('draft','active','paused','ended')),
  starts_at timestamptz,
  ends_at timestamptz,
  priority integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check(ends_at is null or starts_at is null or ends_at > starts_at)
);
create index feed_ad_campaigns_active_idx on public.feed_ad_campaigns(status,priority desc,created_at desc);
create index feed_ad_campaigns_surfaces_idx on public.feed_ad_campaigns using gin(surfaces);
create trigger feed_ad_campaigns_touch_updated_at before update on public.feed_ad_campaigns
  for each row execute function public.touch_updated_at();

create table public.ad_reduction_entitlements (
  user_id uuid primary key references auth.users(id) on delete cascade,
  tier text not null check(tier in ('plus','premium')),
  status text not null default 'active' check(status in ('active','expired','revoked')),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check(ends_at is null or ends_at > starts_at)
);
create trigger ad_reduction_entitlements_touch_updated_at before update on public.ad_reduction_entitlements
  for each row execute function public.touch_updated_at();

alter table public.social_post_saves enable row level security;
alter table public.social_post_hides enable row level security;
alter table public.social_author_mutes enable row level security;
alter table public.feed_ad_campaigns enable row level security;
alter table public.ad_reduction_entitlements enable row level security;
create policy verified_device_required on public.social_post_saves as restrictive
  for all to authenticated using ((select app_private.has_verified_session()))
  with check ((select app_private.has_verified_session()));
create policy verified_device_required on public.social_post_hides as restrictive
  for all to authenticated using ((select app_private.has_verified_session()))
  with check ((select app_private.has_verified_session()));
create policy verified_device_required on public.social_author_mutes as restrictive
  for all to authenticated using ((select app_private.has_verified_session()))
  with check ((select app_private.has_verified_session()));
create policy verified_device_required on public.feed_ad_campaigns as restrictive
  for all to authenticated using ((select app_private.has_verified_session()))
  with check ((select app_private.has_verified_session()));
create policy verified_device_required on public.ad_reduction_entitlements as restrictive
  for all to authenticated using ((select app_private.has_verified_session()))
  with check ((select app_private.has_verified_session()));
revoke all on public.social_post_saves,public.social_post_hides,public.social_author_mutes,public.feed_ad_campaigns,public.ad_reduction_entitlements from public,anon,authenticated;
grant all on public.social_post_saves,public.social_post_hides,public.social_author_mutes,public.feed_ad_campaigns,public.ad_reduction_entitlements to service_role;

alter table public.reports drop constraint if exists reports_target_type_check;
alter table public.reports add constraint reports_target_type_check
  check (target_type in ('need','provider','proposal','pilot','service_listing','community','community_post','news_article','earning_campaign','crypto_campaign','social_post','social_comment'));

drop view if exists public.social_following_post_feed;
drop view if exists public.social_post_feed;
create view public.social_post_feed with (security_barrier=true,security_invoker=true) as
 select p.id,p.author_id,coalesce(nullif(btrim(pr.display_name),''),'Project Signal member') as author_name,
        nullif(btrim(pr.username),'') as author_handle,
        p.body,p.media_id,p.created_at,p.edited_at,
        (select count(*)::integer from public.social_post_likes l where l.post_id=p.id) as like_count,
        (select count(*)::integer from public.social_comments c where c.post_id=p.id and c.status='published') as comment_count,
        exists(select 1 from public.social_post_likes mine where mine.post_id=p.id and mine.user_id=(select auth.uid())) as liked_by_me,
        exists(select 1 from public.social_post_saves saved where saved.post_id=p.id and saved.user_id=(select auth.uid())) as saved_by_me
 from public.social_posts p join public.profiles pr on pr.id=p.author_id
 where p.status='published'
 and not exists(select 1 from public.user_blocks b where (b.blocker_id=(select auth.uid()) and b.blocked_id=p.author_id) or (b.blocker_id=p.author_id and b.blocked_id=(select auth.uid())))
 and not exists(select 1 from public.social_post_hides h where h.post_id=p.id and h.user_id=(select auth.uid()))
 and not exists(select 1 from public.social_author_mutes m where m.muter_id=(select auth.uid()) and m.muted_id=p.author_id);
revoke all on public.social_post_feed from public,anon,authenticated;
grant select on public.social_post_feed to service_role;

create view public.social_following_post_feed with (security_barrier=true,security_invoker=true) as
 select p.* from public.social_post_feed p
 where exists(select 1 from public.social_follows f where f.follower_id=(select auth.uid()) and f.followed_id=p.author_id);
revoke all on public.social_following_post_feed from public,anon,authenticated;
grant select on public.social_following_post_feed to service_role;

create or replace function public.submit_report(
  p_user_id uuid, p_idempotency_key text, p_payload_hash text,
  p_target_type text, p_target_id uuid, p_reason_code text, p_details text
) returns jsonb language plpgsql security definer set search_path = '' as $report$
declare v_existing public.idempotency_records%rowtype; v_report_id uuid; v_case_id uuid; v_response jsonb; v_target_exists boolean := false;
begin
  if p_user_id is null then raise exception 'reporter_required' using errcode='22023'; end if;
  if p_idempotency_key is null or char_length(p_idempotency_key)<8 or char_length(p_idempotency_key)>200 then raise exception 'invalid_idempotency_key' using errcode='22023'; end if;
  if p_payload_hash is null or p_payload_hash !~ '^[0-9a-f]{64}$' then raise exception 'invalid_payload_hash' using errcode='22023'; end if;
  if p_target_type not in ('need','provider','proposal','pilot','service_listing','community','community_post','news_article','earning_campaign','crypto_campaign','social_post','social_comment') then raise exception 'invalid_report_target' using errcode='22023'; end if;
  if p_reason_code not in ('privacy','misleading_terms','harassment','safety','spam','other') then raise exception 'invalid_report_reason' using errcode='22023'; end if;
  if p_details is not null and char_length(p_details)>2000 then raise exception 'report_details_too_long' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text||':submit_report:'||p_idempotency_key,0));
  select * into v_existing from public.idempotency_records ir where ir.user_id=p_user_id and ir.operation='submit_report' and ir.idempotency_key=p_idempotency_key;
  if found then if v_existing.payload_hash<>p_payload_hash then raise exception 'idempotency_key_reused_with_different_payload' using errcode='22023'; end if; return v_existing.response_json; end if;
  if (select count(*) from public.reports r where r.reporter_id=p_user_id and r.created_at>now()-interval '1 hour')>=10 then raise exception 'report_rate_limited' using errcode='P0001'; end if;
  if p_target_type='need' then select exists(select 1 from public.need_summary_feed f where f.id=p_target_id) into v_target_exists;
  elsif p_target_type='provider' then select exists(select 1 from public.public_proposal_feed f where f.provider_profile_id=p_target_id) into v_target_exists;
  elsif p_target_type='proposal' then select exists(select 1 from public.public_proposal_feed f where f.id=p_target_id) into v_target_exists;
  elsif p_target_type='pilot' then select exists(select 1 from public.pilots pi join public.public_proposal_feed f on f.id=pi.proposal_id where pi.id=p_target_id and pi.status in ('planned','running','completed')) into v_target_exists;
  elsif p_target_type='service_listing' then select exists(select 1 from public.service_listing_feed f where f.id=p_target_id) into v_target_exists;
  elsif p_target_type='community' then select exists(select 1 from public.community_directory c where c.id=p_target_id) into v_target_exists;
  elsif p_target_type='community_post' then select exists(select 1 from public.community_post_feed p where p.id=p_target_id) into v_target_exists;
  elsif p_target_type='social_post' then select exists(select 1 from public.social_post_feed p where p.id=p_target_id) into v_target_exists;
  elsif p_target_type='social_comment' then select exists(
    select 1 from public.social_comments c join public.social_posts p on p.id=c.post_id
    left join public.social_comments parent on parent.id=c.parent_id
    where c.id=p_target_id and c.status='published' and p.status='published'
      and not exists(select 1 from public.user_blocks b where (b.blocker_id=p_user_id and b.blocked_id in (c.author_id,p.author_id,coalesce(parent.author_id,c.author_id))) or (b.blocker_id in (c.author_id,p.author_id,coalesce(parent.author_id,c.author_id)) and b.blocked_id=p_user_id))
      and not exists(select 1 from public.social_post_hides h where h.post_id=p.id and h.user_id=p_user_id)
      and not exists(select 1 from public.social_author_mutes m where m.muter_id=p_user_id and m.muted_id in (c.author_id,p.author_id,coalesce(parent.author_id,c.author_id)))
   ) into v_target_exists;
  elsif p_target_type='news_article' then select exists(select 1 from public.news_feed n where n.id=p_target_id) into v_target_exists;
  elsif p_target_type='earning_campaign' then select exists(select 1 from public.funded_campaign_feed c where c.id=p_target_id) into v_target_exists;
  elsif p_target_type='crypto_campaign' then select exists(select 1 from public.crypto_campaign_feed c where c.id=p_target_id) into v_target_exists;
  end if;
  if not coalesce(v_target_exists,false) then raise exception 'report_target_not_available' using errcode='P0002'; end if;
  insert into public.reports(reporter_id,target_type,target_id,reason_code,details,status)
    values(p_user_id,p_target_type,p_target_id,p_reason_code,nullif(btrim(coalesce(p_details,'')),''),'open') returning id into v_report_id;
  insert into public.moderation_cases(report_id,severity,status)
    values(v_report_id,case when p_reason_code='safety' then 'urgent' when p_reason_code in ('privacy','harassment') then 'high' else 'normal' end,'open') returning id into v_case_id;
  insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata)
    values(p_user_id,'report_submitted','report',v_report_id,jsonb_build_object('reason_code',p_reason_code,'target_type',p_target_type,'case_id',v_case_id));
  v_response:=jsonb_build_object('report_id',v_report_id,'status','open','case_id',v_case_id);
  insert into public.idempotency_records(user_id,operation,idempotency_key,payload_hash,response_json)
    values(p_user_id,'submit_report',p_idempotency_key,p_payload_hash,v_response);
  return v_response;
end; $report$;
revoke all on function public.submit_report(uuid,text,text,text,uuid,text,text) from public, anon, authenticated;
grant execute on function public.submit_report(uuid,text,text,text,uuid,text,text) to service_role;

create or replace function public.set_social_post_save(p_user_id uuid,p_post_id uuid,p_saved boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_author uuid;
begin
 if p_user_id is null or p_post_id is null or p_saved is null then raise exception 'invalid_save_request' using errcode='22023';end if;
 if not exists(select 1 from public.profiles where id=p_user_id and adult_verified_at is not null)
    or exists(select 1 from public.account_restrictions where user_id=p_user_id and suspended) then
   raise exception 'verified_active_account_required' using errcode='42501';
 end if;
 select author_id into v_author from public.social_posts where id=p_post_id and status='published';
 if not found then raise exception 'post_unavailable' using errcode='P0002';end if;
 if exists(select 1 from public.user_blocks where (blocker_id=p_user_id and blocked_id=v_author) or (blocker_id=v_author and blocked_id=p_user_id)) then
   raise exception 'save_not_allowed' using errcode='42501';
 end if;
 if p_saved then
   insert into public.social_post_saves(post_id,user_id) values(p_post_id,p_user_id) on conflict do nothing;
 else
   delete from public.social_post_saves where post_id=p_post_id and user_id=p_user_id;
 end if;
 return jsonb_build_object('post_id',p_post_id,'saved',exists(select 1 from public.social_post_saves where post_id=p_post_id and user_id=p_user_id));
end; $$;
revoke all on function public.set_social_post_save(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.set_social_post_save(uuid,uuid,boolean) to service_role;

create or replace function public.set_social_post_hide(p_user_id uuid,p_post_id uuid,p_hidden boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if p_user_id is null or p_post_id is null or p_hidden is null then raise exception 'invalid_hide_request' using errcode='22023';end if;
 if not exists(select 1 from public.profiles where id=p_user_id and adult_verified_at is not null)
    or exists(select 1 from public.account_restrictions where user_id=p_user_id and suspended) then
   raise exception 'verified_active_account_required' using errcode='42501';
 end if;
 if p_hidden and not exists(select 1 from public.social_posts where id=p_post_id and status='published') then
   raise exception 'post_unavailable' using errcode='P0002';
 end if;
 if p_hidden then
   insert into public.social_post_hides(post_id,user_id) values(p_post_id,p_user_id) on conflict do nothing;
 else
   delete from public.social_post_hides where post_id=p_post_id and user_id=p_user_id;
 end if;
 return jsonb_build_object('post_id',p_post_id,'hidden',exists(select 1 from public.social_post_hides where post_id=p_post_id and user_id=p_user_id));
end; $$;
revoke all on function public.set_social_post_hide(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.set_social_post_hide(uuid,uuid,boolean) to service_role;

create or replace function public.set_social_author_mute(p_user_id uuid,p_author_id uuid,p_muted boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if p_user_id is null or p_author_id is null or p_muted is null then raise exception 'invalid_mute_request' using errcode='22023';end if;
 if p_user_id=p_author_id then raise exception 'cannot_mute_self' using errcode='22023';end if;
 if not exists(select 1 from public.profiles where id=p_user_id and adult_verified_at is not null)
    or exists(select 1 from public.account_restrictions where user_id=p_user_id and suspended) then
   raise exception 'verified_active_account_required' using errcode='42501';
 end if;
 if not exists(select 1 from public.profiles where id=p_author_id) then raise exception 'profile_unavailable' using errcode='P0002';end if;
 if p_muted then
   insert into public.social_author_mutes(muter_id,muted_id) values(p_user_id,p_author_id) on conflict do nothing;
 else
   delete from public.social_author_mutes where muter_id=p_user_id and muted_id=p_author_id;
 end if;
 return jsonb_build_object('author_id',p_author_id,'muted',exists(select 1 from public.social_author_mutes where muter_id=p_user_id and muted_id=p_author_id));
end; $$;
revoke all on function public.set_social_author_mute(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.set_social_author_mute(uuid,uuid,boolean) to service_role;

create or replace function public.update_social_post(p_user_id uuid,p_post_id uuid,p_body text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_author uuid;v_status text;v_media_id uuid;v_body text:=btrim(coalesce(p_body,''));v_edited_at timestamptz;
begin
 if p_user_id is null or p_post_id is null then raise exception 'invalid_post' using errcode='22023';end if;
 if not exists(select 1 from public.profiles where id=p_user_id and adult_verified_at is not null)
    or exists(select 1 from public.account_restrictions where user_id=p_user_id and suspended) then
   raise exception 'verified_active_account_required' using errcode='42501';
 end if;
 select author_id,status,media_id into v_author,v_status,v_media_id from public.social_posts where id=p_post_id for update;
 if not found or v_status<>'published' then raise exception 'post_unavailable' using errcode='P0002';end if;
 if v_author<>p_user_id then raise exception 'post_not_owned' using errcode='42501';end if;
 if (char_length(v_body) not between 1 and 2400) and (v_body<>'' or v_media_id is null) then
   raise exception 'invalid_post' using errcode='22023';
 end if;
 update public.social_posts set body=v_body,edited_at=now() where id=p_post_id returning edited_at into v_edited_at;
 return jsonb_build_object('id',p_post_id,'body',v_body,'edited_at',v_edited_at);
end; $$;
revoke all on function public.update_social_post(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.update_social_post(uuid,uuid,text) to service_role;

create or replace function public.delete_social_post(p_user_id uuid,p_post_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_author uuid;v_status text;
begin
 if p_user_id is null or p_post_id is null then raise exception 'invalid_post' using errcode='22023';end if;
 if not exists(select 1 from public.profiles where id=p_user_id and adult_verified_at is not null)
    or exists(select 1 from public.account_restrictions where user_id=p_user_id and suspended) then
   raise exception 'verified_active_account_required' using errcode='42501';
 end if;
 select author_id,status into v_author,v_status from public.social_posts where id=p_post_id for update;
 if not found or v_status<>'published' then raise exception 'post_unavailable' using errcode='P0002';end if;
 if v_author<>p_user_id then raise exception 'post_not_owned' using errcode='42501';end if;
 update public.social_posts set status='removed' where id=p_post_id;
 return jsonb_build_object('id',p_post_id,'status','removed');
end; $$;
revoke all on function public.delete_social_post(uuid,uuid) from public,anon,authenticated;
grant execute on function public.delete_social_post(uuid,uuid) to service_role;

create or replace function public.create_social_comment(p_user_id uuid,p_post_id uuid,p_body text,p_parent_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_author uuid;v_id uuid;v_parent_post uuid;v_parent_status text;v_parent_author uuid;
begin
 if p_body is null or char_length(btrim(p_body)) not between 1 and 1000 then raise exception 'invalid_comment' using errcode='22023';end if;
 if not exists(select 1 from public.profiles where id=p_user_id and adult_verified_at is not null) or exists(select 1 from public.account_restrictions where user_id=p_user_id and suspended) then raise exception 'verified_active_account_required' using errcode='42501';end if;
 select author_id into v_author from public.social_posts where id=p_post_id and status='published';
 if not found then raise exception 'post_unavailable' using errcode='P0002';end if;
 if exists(select 1 from public.user_blocks where (blocker_id=p_user_id and blocked_id=v_author) or (blocker_id=v_author and blocked_id=p_user_id)) then raise exception 'comment_not_allowed' using errcode='42501';end if;
 if p_parent_id is not null then
   select post_id,status,author_id into v_parent_post,v_parent_status,v_parent_author from public.social_comments where id=p_parent_id;
   if not found or v_parent_status<>'published' or v_parent_post<>p_post_id then
     raise exception 'parent_comment_unavailable' using errcode='22023';
   end if;
   if exists(select 1 from public.user_blocks where (blocker_id=p_user_id and blocked_id=v_parent_author) or (blocker_id=v_parent_author and blocked_id=p_user_id)) then
     raise exception 'comment_not_allowed' using errcode='42501';
   end if;
 end if;
 insert into public.social_comments(post_id,author_id,body,parent_id) values(p_post_id,p_user_id,btrim(p_body),p_parent_id) returning id into v_id;
 if v_author<>p_user_id then
   insert into public.app_notifications(user_id,actor_id,title,body,kind,target_type,target_id)
   values(v_author,p_user_id,'New comment','Someone commented on your post.','social','post',p_post_id);
 end if;
 return jsonb_build_object('id',v_id,'post_id',p_post_id,'parent_id',p_parent_id);
end; $$;
revoke all on function public.create_social_comment(uuid,uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.create_social_comment(uuid,uuid,text,uuid) to service_role;

create or replace function public.create_social_comment(p_user_id uuid,p_post_id uuid,p_body text)
returns jsonb language sql security definer set search_path='' as $$
  select public.create_social_comment(p_user_id,p_post_id,p_body,null::uuid);
$$;
revoke all on function public.create_social_comment(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.create_social_comment(uuid,uuid,text) to service_role;

create or replace function public.read_feed_ads(p_user_id uuid,p_surface text,p_limit integer default 5)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_tier text:='free';v_every integer:=5;v_max integer:=2;v_ads jsonb:='[]'::jsonb;
begin
 if p_surface is null or p_surface not in ('discover','news','markets','sponsor') then
   raise exception 'invalid_ad_surface' using errcode='22023';
 end if;
 if p_user_id is null then raise exception 'sign_in_required' using errcode='42501';end if;
 if not exists(select 1 from public.profiles where id=p_user_id) then raise exception 'profile_unavailable' using errcode='P0002';end if;
 if exists(select 1 from public.account_restrictions where user_id=p_user_id and suspended) then
   raise exception 'account_suspended' using errcode='42501';
 end if;
 select e.tier into v_tier
 from public.ad_reduction_entitlements e
 where e.user_id=p_user_id and e.status='active'
   and (e.starts_at is null or e.starts_at<=now())
   and (e.ends_at is null or e.ends_at>now())
 order by case e.tier when 'premium' then 0 when 'plus' then 1 else 2 end
 limit 1;
 v_tier:=coalesce(v_tier,'free');
 if v_tier='premium' then v_every:=10;v_max:=0;
 elsif v_tier='plus' then v_every:=10;v_max:=1;
 else v_tier:='free';v_every:=5;v_max:=2;
 end if;
 if v_max>0 then
   select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into v_ads from (
     select c.id,c.sponsor_name,c.headline,c.body,c.cta_label,c.destination_url,c.label
     from public.feed_ad_campaigns c
     where c.status='active'
       and p_surface=any(c.surfaces)
       and (c.starts_at is null or c.starts_at<=now())
       and (c.ends_at is null or c.ends_at>now())
       and c.destination_url like 'https://%'
       and c.label in ('Sponsored','Promoted')
     order by c.priority desc,c.created_at desc
     limit greatest(1,least(coalesce(p_limit,5),10))
   ) x;
 end if;
 return jsonb_build_object('tier',v_tier,'every',v_every,'max_ads',v_max,'ads',v_ads);
end; $$;
revoke all on function public.read_feed_ads(uuid,text,integer) from public,anon,authenticated;
grant execute on function public.read_feed_ads(uuid,text,integer) to service_role;

commit;
