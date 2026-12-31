-- Project Goke brand copy for the fixed official identity, shared community and public feed fallbacks.
-- Keeps the fixed IDs, username, auth email, view columns and service-role-only grants stable.
begin;

update public.profiles
set display_name='Project Goke Official',
    bio='Welcome to Project Goke. Discover trusted local services, join communities, open student opportunities and read reviewed news.'
where id='5f000000-0000-4000-8000-000000000001';

update public.social_posts
set body='Welcome to Project Goke! 👋 We are building this platform to connect you with trusted local services, professional communities, student opportunities, verified news, and earn campaigns. Your safety and privacy come first. Explore, connect, and grow with us. 🇳🇬'
where id='5f000000-0000-4000-8000-000000000002';

update public.communities
set description='A shared place for customers, workers and local business owners to ask questions, share useful advice and find their way around Project Goke.'
where slug='signal-service-community';

drop view if exists public.social_following_post_feed;
drop view if exists public.social_post_feed;
create view public.social_post_feed with (security_barrier=true,security_invoker=true) as
 select p.id,p.author_id,coalesce(nullif(btrim(pr.display_name),''),'Project Goke member') as author_name,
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

drop view if exists public.official_welcome_feed;
create view public.official_welcome_feed with (security_barrier=true,security_invoker=true) as
select p.id,p.author_id,
       coalesce(nullif(btrim(pr.display_name),''),'Project Goke Official') as author_name,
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
revoke all on public.official_welcome_feed from public,anon,authenticated;
grant select on public.official_welcome_feed to service_role;

commit;
