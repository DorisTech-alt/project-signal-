begin;

-- Social post images reuse the private, signed-upload media bucket.
alter table public.app_media drop constraint if exists app_media_purpose_check;
alter table public.app_media add constraint app_media_purpose_check
  check (purpose in ('chat','news','social'));
alter table public.app_media drop constraint if exists app_media_check;
alter table public.app_media add constraint app_media_destination_check
  check (
    (purpose='chat' and num_nonnulls(thread_id,community_id)=1)
    or (purpose in ('news','social') and thread_id is null and community_id is null)
  );

alter table public.social_posts
  add column if not exists media_id uuid unique references public.app_media(id) on delete set null;
alter table public.social_posts drop constraint if exists social_posts_body_check;
alter table public.social_posts add constraint social_posts_body_check
  check (char_length(btrim(body)) between 1 and 2400 or media_id is not null);

drop view if exists public.social_following_post_feed;
drop view if exists public.social_post_feed;
create view public.social_post_feed with (security_barrier=true,security_invoker=true) as
 select p.id,p.author_id,coalesce(nullif(btrim(pr.display_name),''),'Project Signal member') as author_name,
        p.body,p.media_id,p.created_at,
        (select count(*)::integer from public.social_post_likes l where l.post_id=p.id) as like_count,
        (select count(*)::integer from public.social_comments c where c.post_id=p.id and c.status='published') as comment_count,
        exists(select 1 from public.social_post_likes mine where mine.post_id=p.id and mine.user_id=(select auth.uid())) as liked_by_me
 from public.social_posts p join public.profiles pr on pr.id=p.author_id
 where p.status='published'
 and not exists(select 1 from public.user_blocks b where (b.blocker_id=(select auth.uid()) and b.blocked_id=p.author_id) or (b.blocker_id=p.author_id and b.blocked_id=(select auth.uid())));
revoke all on public.social_post_feed from public,anon,authenticated;
grant select on public.social_post_feed to service_role;

create view public.social_following_post_feed with (security_barrier=true,security_invoker=true) as
 select p.* from public.social_post_feed p
 where exists(select 1 from public.social_follows f where f.follower_id=(select auth.uid()) and f.followed_id=p.author_id);
revoke all on public.social_following_post_feed from public,anon,authenticated;
grant select on public.social_following_post_feed to service_role;

create or replace function public.create_social_post(p_user_id uuid,p_body text,p_media_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_media public.app_media%rowtype; v_body text:=btrim(coalesce(p_body,''));
begin
 if p_user_id is null or (char_length(v_body) not between 1 and 2400 and (v_body<>'' or p_media_id is null)) then
   raise exception 'invalid_post' using errcode='22023';
 end if;
 if not exists(select 1 from public.profiles where id=p_user_id and adult_verified_at is not null)
    or exists(select 1 from public.account_restrictions where user_id=p_user_id and suspended) then
   raise exception 'verified_active_account_required' using errcode='42501';
 end if;
 if (select count(*) from public.social_posts where author_id=p_user_id and created_at>now()-interval '1 hour')>=10 then
   raise exception 'social_post_rate_limited' using errcode='P0001';
 end if;
 if p_media_id is not null then
   select * into v_media from public.app_media where id=p_media_id for update;
   if not found or v_media.owner_id<>p_user_id or v_media.purpose<>'social' or v_media.received_at is null
      or v_media.purged_at is not null or v_media.bound_at is not null or v_media.created_at<now()-interval '2 hours' then
     raise exception 'social_photo_unavailable' using errcode='42501';
   end if;
   update public.app_media set bound_at=now() where id=p_media_id;
 end if;
 insert into public.social_posts(author_id,body,media_id) values(p_user_id,v_body,p_media_id) returning id into v_id;
 return jsonb_build_object('id',v_id,'status','published','media_id',p_media_id);
end; $$;
revoke all on function public.create_social_post(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.create_social_post(uuid,text,uuid) to service_role;

-- Keep the original two-argument RPC compatible with already deployed clients.
create or replace function public.create_social_post(p_user_id uuid,p_body text)
returns jsonb language sql security definer set search_path='' as $$
  select public.create_social_post(p_user_id,p_body,null::uuid);
$$;
revoke all on function public.create_social_post(uuid,text) from public,anon,authenticated;
grant execute on function public.create_social_post(uuid,text) to service_role;

commit;
