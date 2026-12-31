-- Project Signal member search (Phase 2).
-- A privacy-preserving, rate-limited @username / display-name directory shared by
-- Social and Messages. The RPC is security-definer, derives the caller from the
-- verified JWT claim, enforces active-account / block / suspension rules, gates
-- private profile fields behind their visibility settings and returns no raw
-- storage paths. Avatars are signed server-side only when a result is photo-visible.
begin;

-- Dedicated search bucket. This redefines the shared limiter while preserving
-- every existing scope and capacity, and adds product:search_users. The product
-- API and this RPC both draw from the same bucket as defence in depth, so the
-- capacity is generous for a read-only, debounced search.
create or replace function public.consume_api_limit(p_subject text,p_scope text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_capacity integer; v_period integer; v_tokens double precision; v_updated timestamptz; v_now timestamptz:=clock_timestamp(); v_retry integer;
begin
 if random()<0.01 then
  delete from app_private.api_buckets where ctid in (select ctid from app_private.api_buckets where updated_at<now()-interval '7 days' limit 100 for update skip locked);
 end if;
 if p_subject is null or char_length(p_subject) not between 1 and 120 or p_scope is null or char_length(p_scope)>100 then raise exception 'invalid_limit_key' using errcode='22023'; end if;
 case p_scope
  when 'api:user' then v_capacity:=120;v_period:=60;
  when 'api:write' then v_capacity:=30;v_period:=60;
  when 'api:admin' then v_capacity:=60;v_period:=60;
  when 'feed:public' then v_capacity:=6000;v_period:=60;
  when 'feed:visitor' then v_capacity:=120;v_period:=60;
  when 'chat:send' then v_capacity:=12;v_period:=60;
  when 'chat:hour' then v_capacity:=120;v_period:=3600;
  when 'chat:request' then v_capacity:=5;v_period:=86400;
  when 'media:reserve' then v_capacity:=10;v_period:=3600;
  when 'media:day' then v_capacity:=30;v_period:=86400;
  when 'media:complete' then v_capacity:=20;v_period:=3600;
  when 'media:read' then v_capacity:=60;v_period:=60;
  when 'notice:send' then v_capacity:=10;v_period:=3600;
  when 'notice:read' then v_capacity:=30;v_period:=60;
  when 'product:create_service_listing' then v_capacity:=5;v_period:=3600;
  when 'product:submit_news' then v_capacity:=5;v_period:=86400;
  when 'product:create_campaign' then v_capacity:=5;v_period:=86400;
  when 'product:request_payout' then v_capacity:=5;v_period:=3600;
  when 'product:create_community_post' then v_capacity:=10;v_period:=3600;
  when 'product:send_service_message' then v_capacity:=12;v_period:=60;
  when 'product:search_users' then v_capacity:=120;v_period:=60;
  else v_capacity:=30;v_period:=60;
 end case;
 insert into app_private.api_buckets(subject,scope,tokens,updated_at) values(p_subject,p_scope,v_capacity,v_now) on conflict do nothing;
 select tokens,updated_at into v_tokens,v_updated from app_private.api_buckets where subject=p_subject and scope=p_scope for update;
 v_now:=greatest(v_updated,clock_timestamp());
 v_tokens:=least(v_capacity::double precision,v_tokens+greatest(0,extract(epoch from v_now-v_updated))*v_capacity/v_period);
 if v_tokens<1 then
  v_retry:=greatest(1,ceil((1-v_tokens)*v_period/v_capacity)::integer);
  update app_private.api_buckets set tokens=v_tokens,updated_at=v_now where subject=p_subject and scope=p_scope;
  return jsonb_build_object('allowed',false,'retry_after',v_retry,'remaining',0);
 end if;
 update app_private.api_buckets set tokens=v_tokens-1,updated_at=v_now where subject=p_subject and scope=p_scope;
 return jsonb_build_object('allowed',true,'retry_after',0,'remaining',floor(v_tokens-1)::integer);
end; $$;

create or replace function public.search_users(p_query text, p_limit integer default 20)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_caller uuid;
  v_text text;
  v_lower text;
  v_pattern text;
  v_limit integer;
  v_rows jsonb;
begin
  -- Derive the caller from the verified JWT claim, falling back to auth.uid().
  v_caller:=coalesce(nullif(current_setting('request.jwt.claim.sub',true),'')::uuid,auth.uid());
  if v_caller is null then raise exception 'sign_in_required' using errcode='42501'; end if;
  -- The caller must be a confirmed, non-anonymous, active account.
  if not exists(
    select 1 from auth.users u
    where u.id=v_caller
      and u.deleted_at is null
      and (u.banned_until is null or u.banned_until<=now())
      and u.email_confirmed_at is not null
      and not coalesce(u.is_anonymous,false)
  ) or exists(select 1 from public.account_restrictions ar where ar.user_id=v_caller and ar.suspended) then
    raise exception 'account_unavailable' using errcode='42501';
  end if;
  -- Normalise: trim, drop one leading @, require 2..80 characters.
  v_text:=btrim(coalesce(p_query,''));
  if left(v_text,1)='@' then v_text:=btrim(substr(v_text,2)); end if;
  if char_length(v_text) not between 2 and 80 then raise exception 'invalid_search_query' using errcode='22023'; end if;
  v_limit:=greatest(1,least(coalesce(p_limit,20),50));
  v_lower:=lower(v_text);
  -- Escape LIKE metacharacters so user input is matched literally.
  v_pattern:='%'||replace(replace(replace(v_lower,'\','\\'),'%','\%'),'_','\_')||'%';
  if not ((public.consume_api_limit(v_caller::text,'product:search_users')->>'allowed')::boolean) then
    raise exception 'search_rate_limited' using errcode='P0001';
  end if;
  select coalesce(jsonb_agg(sub.item order by sub.sort_rank,sub.username nulls last,sub.id),'[]'::jsonb)
  into v_rows
  from (
    select jsonb_build_object(
      'id',p.id,
      'display_name',nullif(btrim(p.display_name),''),
      'username',p.username,
      'city',case when v_caller=p.id or p.visibility->>'city' in ('public','community') then p.city else null end,
      'state_name',case when v_caller=p.id or p.visibility->>'state_name' in ('public','community') then p.state_name else null end,
      'verified',p.adult_verified_at is not null,
      'student',(exists(select 1 from public.student_profiles sp where sp.user_id=p.id and sp.student_verification_status='approved') or exists(select 1 from public.student_verifications sv where sv.user_id=p.id and sv.status='approved')),
      'early_supporter',exists(select 1 from public.profile_badges b where b.user_id=p.id and b.badge_key='early_supporter'),
      'has_photo',(p.photo_object_path is not null or p.avatar_url is not null),
      'photo_visible',((p.photo_object_path is not null or p.avatar_url is not null) and (v_caller=p.id or p.visibility->>'photo' in ('public','community'))),
      'is_following',exists(select 1 from public.social_follows f where f.follower_id=v_caller and f.followed_id=p.id),
      'follows_you',exists(select 1 from public.social_follows f where f.follower_id=p.id and f.followed_id=v_caller)
    ) as item,
    case when lower(coalesce(p.username,''))=v_lower then 0 when lower(coalesce(p.display_name,''))=v_lower then 1 else 2 end as sort_rank,
    p.username,
    p.id
    from public.profiles p
    join auth.users u on u.id=p.id
    where p.id<>v_caller
      and u.deleted_at is null
      and (u.banned_until is null or u.banned_until<=now())
      and u.email_confirmed_at is not null
      and not coalesce(u.is_anonymous,false)
      and not exists(select 1 from public.account_restrictions ar where ar.user_id=p.id and ar.suspended)
      and not exists(select 1 from public.user_blocks b where (b.blocker_id=v_caller and b.blocked_id=p.id) or (b.blocker_id=p.id and b.blocked_id=v_caller))
      and (lower(coalesce(p.username,'')) like v_pattern escape '\' or lower(coalesce(p.display_name,'')) like v_pattern escape '\')
    order by sort_rank,p.username nulls last,p.id
    limit v_limit
  ) sub;
  return v_rows;
end; $$;

-- Support handle and display-name lookups for the directory.
create index if not exists profiles_username_search_idx on public.profiles (lower(username));
create index if not exists profiles_display_name_search_idx on public.profiles (lower(display_name));

-- Signed-in members search through the product API; anonymous callers are denied.
revoke all on function public.search_users(text,integer) from public,anon,authenticated;
grant execute on function public.search_users(text,integer) to authenticated,service_role;

commit;