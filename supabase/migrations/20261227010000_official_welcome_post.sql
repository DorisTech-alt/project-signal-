-- Project Signal official welcome post for Home/Social discovery.
-- Idempotent seed with public-safe view matching SocialPost; service-role only.
begin;

-- Fixed official auth user. The encrypted password is a sentinel that can never
-- authenticate a login; the account exists only to own and author the post.
insert into auth.users(id,email,encrypted_password,raw_user_meta_data,email_confirmed_at)
values('5f000000-0000-4000-8000-000000000001','official@projectsignal.app','!','{}'::jsonb,now())
on conflict (id) do update set email=excluded.email,raw_user_meta_data=excluded.raw_user_meta_data;

-- Upsert profile tolerating trigger-created rows from on_auth_user_created.
insert into public.profiles(id,username,display_name,bio,country,account_type,account_setup_completed,adult_verified_at)
values('5f000000-0000-4000-8000-000000000001','project_signal_official','Project Signal Official',
  'Welcome to Project Signal. Discover trusted local services, join communities, open student opportunities and read reviewed news.',
  'Nigeria','regular',true,now())
on conflict (id) do update set username=excluded.username,display_name=excluded.display_name,bio=excluded.bio,country=excluded.country,
  account_type=excluded.account_type,account_setup_completed=true,adult_verified_at=coalesce(profiles.adult_verified_at,now());

-- Requester role assignment with conflict safety.
insert into public.user_roles(user_id,role) values('5f000000-0000-4000-8000-000000000001','requester')
on conflict (user_id,role) do nothing;

-- Idempotent official welcome post with absent media.
insert into public.social_posts(id,author_id,body,status,media_id,created_at)
values('5f000000-0000-4000-8000-000000000002','5f000000-0000-4000-8000-000000000001',
  'Welcome to Project Signal! 👋 We are building this platform to connect you with trusted local services, professional communities, student opportunities, verified news, and earn campaigns. Your safety and privacy come first. Explore, connect, and grow with us. 🇳🇬',
  'published',null,now())
on conflict (id) do update set body=excluded.body,status=excluded.status;

-- Public-safe view mirroring SocialPost shape with official author restriction.
create or replace view public.official_welcome_feed with (security_barrier=true,security_invoker=true) as
select p.id,p.author_id,
       coalesce(nullif(btrim(pr.display_name),''),'Project Signal Official') as author_name,
       nullif(btrim(pr.username),'') as author_handle,
       p.body,p.media_id,p.created_at,p.edited_at,
       (select count(*)::integer from public.social_post_likes l where l.post_id=p.id) as like_count,
       (select count(*)::integer from public.social_comments c where c.post_id=p.id and c.status='published') as comment_count,
       exists(select 1 from public.social_post_likes mine where mine.post_id=p.id and mine.user_id=(select auth.uid())) as liked_by_me,
       exists(select 1 from public.social_post_saves saved where saved.post_id=p.id and saved.user_id=(select auth.uid())) as saved_by_me
from public.social_posts p join public.profiles pr on pr.id=p.author_id
where p.author_id='5f000000-0000-4000-8000-000000000001'
  and p.status='published'
  and not exists(select 1 from public.user_blocks b where (b.blocker_id=(select auth.uid()) and b.blocked_id=p.author_id) or (b.blocker_id=p.author_id and b.blocked_id=(select auth.uid())))
  and not exists(select 1 from public.social_post_hides h where h.post_id=p.id and h.user_id=(select auth.uid()))
  and not exists(select 1 from public.social_author_mutes m where m.muter_id=(select auth.uid()) and m.muted_id=p.author_id);

-- Revoke browser roles; service-role only.
revoke all on public.official_welcome_feed from public,anon,authenticated;
grant select on public.official_welcome_feed to service_role;

-- Replace read_app_feed to include official feed without sign-in gate.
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
 when 'official_welcome_feed' then v_order:='created_at';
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