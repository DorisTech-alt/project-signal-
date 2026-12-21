-- Project Signal social experience foundation.
-- All social writes are mediated by the authenticated product-api Edge Function.
begin;

alter table public.app_notifications drop constraint if exists app_notifications_kind_check;
alter table public.app_notifications add constraint app_notifications_kind_check
  check (kind in ('admin','chat','review','social'));
alter table public.app_notifications add column if not exists target_type text;
alter table public.app_notifications add column if not exists target_id uuid;
alter table public.app_notifications add constraint app_notifications_target_pair_check
  check ((target_type is null and target_id is null) or (target_type in ('profile','post') and target_id is not null));

alter table public.reports drop constraint if exists reports_target_type_check;
alter table public.reports add constraint reports_target_type_check
  check (target_type in ('need','provider','proposal','pilot','service_listing','community','community_post','news_article','earning_campaign','crypto_campaign','social_post'));

create table public.social_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2400),
  status text not null default 'published' check (status in ('published','hidden','removed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index social_posts_feed_idx on public.social_posts(created_at desc,id desc) where status='published';
create index social_posts_author_idx on public.social_posts(author_id,created_at desc,id desc) where status='published';
create trigger social_posts_touch_updated_at before update on public.social_posts for each row execute function public.touch_updated_at();

create table public.social_post_likes (
  post_id uuid not null references public.social_posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(post_id,user_id)
);
create index social_post_likes_user_idx on public.social_post_likes(user_id,created_at desc);

create table public.social_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.social_posts(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  body text not null check(char_length(btrim(body)) between 1 and 1000),
  status text not null default 'published' check(status in ('published','hidden','removed')),
  created_at timestamptz not null default now()
);
create index social_comments_post_idx on public.social_comments(post_id,created_at asc) where status='published';
create index social_comments_author_idx on public.social_comments(author_id,created_at desc);

create table public.social_follows (
  follower_id uuid not null references auth.users(id) on delete cascade,
  followed_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(follower_id,followed_id),
  check(follower_id<>followed_id)
);
create index social_follows_followed_idx on public.social_follows(followed_id,created_at desc);
create index social_follows_follower_idx on public.social_follows(follower_id,created_at desc);

alter table public.social_posts enable row level security;
alter table public.social_post_likes enable row level security;
alter table public.social_comments enable row level security;
alter table public.social_follows enable row level security;
-- New public-schema tables must retain the app-wide verified-device gate.
create policy verified_device_required on public.social_posts as restrictive
  for all to authenticated using ((select app_private.has_verified_session()))
  with check ((select app_private.has_verified_session()));
create policy verified_device_required on public.social_post_likes as restrictive
  for all to authenticated using ((select app_private.has_verified_session()))
  with check ((select app_private.has_verified_session()));
create policy verified_device_required on public.social_comments as restrictive
  for all to authenticated using ((select app_private.has_verified_session()))
  with check ((select app_private.has_verified_session()));
create policy verified_device_required on public.social_follows as restrictive
  for all to authenticated using ((select app_private.has_verified_session()))
  with check ((select app_private.has_verified_session()));
revoke all on public.social_posts,public.social_post_likes,public.social_comments,public.social_follows from public,anon,authenticated;
grant select,insert,update,delete on public.social_posts,public.social_post_likes,public.social_comments,public.social_follows to service_role;

create or replace view public.social_post_feed with (security_barrier=true,security_invoker=true) as
 select p.id,p.author_id,coalesce(nullif(btrim(pr.display_name),''),'Project Signal member') as author_name,
        p.body,p.created_at,
        (select count(*)::integer from public.social_post_likes l where l.post_id=p.id) as like_count,
        (select count(*)::integer from public.social_comments c where c.post_id=p.id and c.status='published') as comment_count,
        exists(select 1 from public.social_post_likes mine where mine.post_id=p.id and mine.user_id=(select auth.uid())) as liked_by_me
 from public.social_posts p join public.profiles pr on pr.id=p.author_id
 where p.status='published'
 and not exists(select 1 from public.user_blocks b where (b.blocker_id=(select auth.uid()) and b.blocked_id=p.author_id) or (b.blocker_id=p.author_id and b.blocked_id=(select auth.uid())));
revoke all on public.social_post_feed from public,anon,authenticated;
grant select on public.social_post_feed to service_role;

create or replace view public.social_following_post_feed with (security_barrier=true,security_invoker=true) as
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
  if p_target_type not in ('need','provider','proposal','pilot','service_listing','community','community_post','news_article','earning_campaign','crypto_campaign','social_post') then raise exception 'invalid_report_target' using errcode='22023'; end if;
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

-- Atomic, service-only workflows. Edge Functions authenticate the caller; these functions
-- repeat ownership/role/state checks so a later handler mistake cannot bypass the core rules.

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

create or replace function public.create_social_post(p_user_id uuid,p_body text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_id uuid;
begin
 if p_user_id is null or p_body is null or char_length(btrim(p_body)) not between 1 and 2400 then raise exception 'invalid_post' using errcode='22023';end if;
 if not exists(select 1 from public.profiles where id=p_user_id and adult_verified_at is not null) or exists(select 1 from public.account_restrictions where user_id=p_user_id and suspended) then raise exception 'verified_active_account_required' using errcode='42501';end if;
 if exists(select 1 from public.user_blocks where blocker_id=p_user_id and blocked_id=p_user_id) then raise exception 'account_unavailable' using errcode='42501';end if;
 insert into public.social_posts(author_id,body) values(p_user_id,btrim(p_body)) returning id into v_id;
 return jsonb_build_object('id',v_id,'status','published');
end; $$;
revoke all on function public.create_social_post(uuid,text) from public,anon,authenticated;
grant execute on function public.create_social_post(uuid,text) to service_role;

create or replace function public.set_social_post_like(p_user_id uuid,p_post_id uuid,p_liked boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_author uuid;v_count integer;
begin
 if not exists(select 1 from public.profiles where id=p_user_id and adult_verified_at is not null) or exists(select 1 from public.account_restrictions where user_id=p_user_id and suspended) then raise exception 'verified_active_account_required' using errcode='42501';end if;
 select author_id into v_author from public.social_posts where id=p_post_id and status='published' for update;
 if not found then raise exception 'post_unavailable' using errcode='P0002';end if;
 if v_author=p_user_id or exists(select 1 from public.user_blocks where (blocker_id=p_user_id and blocked_id=v_author) or (blocker_id=v_author and blocked_id=p_user_id)) then raise exception 'like_not_allowed' using errcode='42501';end if;
 if p_liked then
   insert into public.social_post_likes(post_id,user_id) values(p_post_id,p_user_id) on conflict do nothing;
 else
   delete from public.social_post_likes where post_id=p_post_id and user_id=p_user_id;
 end if;
 select count(*)::integer into v_count from public.social_post_likes where post_id=p_post_id;
 return jsonb_build_object('liked',p_liked,'like_count',v_count);
end; $$;
revoke all on function public.set_social_post_like(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.set_social_post_like(uuid,uuid,boolean) to service_role;

create or replace function public.create_social_comment(p_user_id uuid,p_post_id uuid,p_body text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_author uuid;v_id uuid;
begin
 if p_body is null or char_length(btrim(p_body)) not between 1 and 1000 then raise exception 'invalid_comment' using errcode='22023';end if;
 if not exists(select 1 from public.profiles where id=p_user_id and adult_verified_at is not null) or exists(select 1 from public.account_restrictions where user_id=p_user_id and suspended) then raise exception 'verified_active_account_required' using errcode='42501';end if;
 select author_id into v_author from public.social_posts where id=p_post_id and status='published';
 if not found then raise exception 'post_unavailable' using errcode='P0002';end if;
 if exists(select 1 from public.user_blocks where (blocker_id=p_user_id and blocked_id=v_author) or (blocker_id=v_author and blocked_id=p_user_id)) then raise exception 'comment_not_allowed' using errcode='42501';end if;
 insert into public.social_comments(post_id,author_id,body) values(p_post_id,p_user_id,btrim(p_body)) returning id into v_id;
 if v_author<>p_user_id then
   insert into public.app_notifications(user_id,actor_id,title,body,kind,target_type,target_id)
   values(v_author,p_user_id,'New comment','Someone commented on your post.','social','post',p_post_id);
 end if;
 return jsonb_build_object('id',v_id,'post_id',p_post_id);
end; $$;
revoke all on function public.create_social_comment(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.create_social_comment(uuid,uuid,text) to service_role;

create or replace function public.set_user_follow(p_user_id uuid,p_target_id uuid,p_following boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_count integer;v_inserted integer:=0;
begin
 if p_user_id=p_target_id then raise exception 'cannot_follow_self' using errcode='22023';end if;
 if not exists(select 1 from public.profiles where id=p_user_id and adult_verified_at is not null) or exists(select 1 from public.account_restrictions where user_id=p_user_id and suspended) then raise exception 'verified_active_account_required' using errcode='42501';end if;
 if not exists(select 1 from public.profiles where id=p_target_id) or exists(select 1 from public.account_restrictions where user_id=p_target_id and suspended) then raise exception 'profile_unavailable' using errcode='P0002';end if;
 if exists(select 1 from public.user_blocks where (blocker_id=p_user_id and blocked_id=p_target_id) or (blocker_id=p_target_id and blocked_id=p_user_id)) then raise exception 'follow_not_allowed' using errcode='42501';end if;
 if p_following then
   insert into public.social_follows(follower_id,followed_id) values(p_user_id,p_target_id) on conflict do nothing;
   get diagnostics v_inserted = row_count;
   if v_inserted=1 then insert into public.app_notifications(user_id,actor_id,title,body,kind,target_type,target_id) values(p_target_id,p_user_id,'New follower','Someone started following you.','social','profile',p_user_id);end if;
 else
   delete from public.social_follows where follower_id=p_user_id and followed_id=p_target_id;
 end if;
 select count(*)::integer into v_count from public.social_follows where followed_id=p_target_id;
 return jsonb_build_object('following',p_following,'followers_count',v_count);
end; $$;
revoke all on function public.set_user_follow(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.set_user_follow(uuid,uuid,boolean) to service_role;

create or replace function public.set_social_post_like_notify(p_user_id uuid,p_post_id uuid,p_liked boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_author uuid;v_count integer;v_inserted integer:=0;
begin
 if not exists(select 1 from public.profiles where id=p_user_id and adult_verified_at is not null) or exists(select 1 from public.account_restrictions where user_id=p_user_id and suspended) then raise exception 'verified_active_account_required' using errcode='42501';end if;
 select author_id into v_author from public.social_posts where id=p_post_id and status='published' for update;
 if not found then raise exception 'post_unavailable' using errcode='P0002';end if;
 if v_author=p_user_id or exists(select 1 from public.user_blocks where (blocker_id=p_user_id and blocked_id=v_author) or (blocker_id=v_author and blocked_id=p_user_id)) then raise exception 'like_not_allowed' using errcode='42501';end if;
 if p_liked then
   insert into public.social_post_likes(post_id,user_id) values(p_post_id,p_user_id) on conflict do nothing;
   get diagnostics v_inserted = row_count;
   if v_inserted=1 then insert into public.app_notifications(user_id,actor_id,title,body,kind,target_type,target_id) values(v_author,p_user_id,'New like','Someone liked your post.','social','post',p_post_id);end if;
 else
   delete from public.social_post_likes where post_id=p_post_id and user_id=p_user_id;
 end if;
 select count(*)::integer into v_count from public.social_post_likes where post_id=p_post_id;
 return jsonb_build_object('liked',exists(select 1 from public.social_post_likes where post_id=p_post_id and user_id=p_user_id),'like_count',v_count);
end; $$;
revoke all on function public.set_social_post_like_notify(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.set_social_post_like_notify(uuid,uuid,boolean) to service_role;

commit;
