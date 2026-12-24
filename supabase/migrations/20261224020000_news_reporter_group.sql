begin;

-- Base account types stay free and non-monetized: regular or student.
-- News audience and reporter verification are separate optional additions.
alter table public.news_submissions
  add column if not exists audience text not null default 'regular'
    check (audience in ('regular','student'));
alter table public.news_articles
  add column if not exists audience text not null default 'regular'
    check (audience in ('regular','student'));

create table public.news_reporter_applications (
  user_id uuid primary key references auth.users(id) on delete cascade,
  status text not null default 'pending_review'
    check (status in ('pending_review','approved','rejected')),
  note text check (note is null or char_length(note) <= 1000),
  review_reason text check (review_reason is null or char_length(review_reason) <= 1000),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status='pending_review' and reviewed_at is null)
      or (status in ('approved','rejected') and reviewed_at is not null))
);
create index news_reporter_applications_queue_idx
  on public.news_reporter_applications(created_at,user_id) where status='pending_review';
create trigger news_reporter_applications_touch_updated_at
  before update on public.news_reporter_applications
  for each row execute function public.touch_updated_at();
alter table public.news_reporter_applications enable row level security;
create policy verified_device_required on public.news_reporter_applications
  as restrictive for all to authenticated
  using ((select app_private.has_verified_session()))
  with check ((select app_private.has_verified_session()));
revoke all on public.news_reporter_applications from public,anon,authenticated;
grant all on public.news_reporter_applications to service_role;

alter table public.user_roles drop constraint if exists user_roles_role_check;
alter table public.user_roles add constraint user_roles_role_check
  check (role in ('requester','provider','moderator','admin','editor','community_moderator',
                  'campaign_reviewer','finance_reviewer','support','news_reporter'));

alter table public.communities drop constraint if exists communities_access_type_check;
alter table public.communities add constraint communities_access_type_check
  check (access_type in ('open','occupation_verified','news_reporter_verified'));

insert into public.communities(slug,name,description,rules,category_key,access_type,status)
values ('news-reporters','News Reporters',
  'For approved reporters who submit local stories for editorial review.',
  'Be accurate and fair. Protect private information and do not publish unverified allegations. Follow editorial guidance and report problems to moderators.',
  'News','news_reporter_verified','published')
on conflict (slug) do nothing;

-- Only approved reporters may join the Reporters group; trade-group checks stay intact.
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
    if v_access_type='news_reporter_verified' and not exists(
      select 1 from public.news_reporter_applications where user_id=p_user_id and status='approved'
    ) then raise exception 'approved_reporter_required' using errcode='42501'; end if;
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

create or replace function public.apply_news_reporter(p_user_id uuid,p_note text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_status text;
begin
  if p_note is not null and char_length(btrim(p_note))>1000 then
    raise exception 'invalid_reporter_note' using errcode='22023';
  end if;
  if not exists(select 1 from public.profiles
      where id=p_user_id and adult_verified_at is not null and account_type in ('regular','student'))
     or exists(select 1 from public.account_restrictions where user_id=p_user_id and suspended) then
    raise exception 'verified_free_account_required' using errcode='42501';
  end if;
  select status into v_status from public.news_reporter_applications where user_id=p_user_id;
  if v_status='pending_review' or v_status='approved' then
    return jsonb_build_object('status',coalesce(v_status,'not_applied'));
  end if;
  insert into public.news_reporter_applications(user_id,status,note)
    values(p_user_id,'pending_review',nullif(btrim(coalesce(p_note,'')),''))
    on conflict(user_id) do update set
      status='pending_review',
      note=excluded.note,
      review_reason=null,
      reviewed_by=null,
      reviewed_at=null
    returning status into v_status;
  insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata)
    values(p_user_id,'news_reporter_application_submitted','user',p_user_id,'{}');
  return jsonb_build_object('status',v_status);
end; $$;
revoke all on function public.apply_news_reporter(uuid,text) from public,anon,authenticated;
grant execute on function public.apply_news_reporter(uuid,text) to service_role;

create or replace function public.review_news_reporter(
  p_actor_id uuid,
  p_applicant_id uuid,
  p_decision text,
  p_reason text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_reason text:=btrim(coalesce(p_reason,'')); v_status text; v_community uuid;
begin
  if not (public.service_user_has_role(p_actor_id,'admin') or public.service_user_has_role(p_actor_id,'editor')) then
    raise exception 'reporter_reviewer_required' using errcode='42501';
  end if;
  if p_decision not in ('approve','reject') then
    raise exception 'invalid_reporter_decision' using errcode='22023';
  end if;
  if char_length(v_reason) not between 5 and 1000 then
    raise exception 'review_reason_required' using errcode='22023';
  end if;
  if p_applicant_id=p_actor_id then
    raise exception 'self_review_not_allowed' using errcode='42501';
  end if;
  if exists(select 1 from public.news_reporter_applications
      where user_id=p_applicant_id and status<>'pending_review' for update)
     or not exists(select 1 from public.news_reporter_applications
      where user_id=p_applicant_id and status='pending_review') then
    raise exception 'reporter_application_not_pending' using errcode='P0001';
  end if;
  v_status:=case when p_decision='approve' then 'approved' else 'rejected' end;
  update public.news_reporter_applications
    set status=v_status,review_reason=v_reason,reviewed_by=p_actor_id,reviewed_at=now()
    where user_id=p_applicant_id;
  if p_decision='approve' then
    insert into public.user_roles(user_id,role) values(p_applicant_id,'news_reporter')
      on conflict(user_id,role) do nothing;
    select id into v_community from public.communities where slug='news-reporters' and status='published';
    if v_community is not null then
      insert into public.community_memberships(community_id,user_id,status)
        values(v_community,p_applicant_id,'active')
        on conflict(community_id,user_id) do update set status='active';
    end if;
  else
    delete from public.user_roles where user_id=p_applicant_id and role='news_reporter';
    update public.community_memberships m set status='removed'
      from public.communities c
      where c.slug='news-reporters' and m.community_id=c.id and m.user_id=p_applicant_id
        and m.status in ('active','muted');
  end if;
  insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata)
    values(p_actor_id,'news_reporter_application_reviewed','user',p_applicant_id,
      jsonb_build_object('decision',v_status,'reason',v_reason));
  insert into public.app_notifications(user_id,actor_id,title,body,kind)
    values(p_applicant_id,p_actor_id,'Reporter application update',
      'Your news reporter status is now '||v_status||'. Open News for reporter tools.','review');
  return jsonb_build_object('user_id',p_applicant_id,'status',v_status);
end; $$;
revoke all on function public.review_news_reporter(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.review_news_reporter(uuid,uuid,text,text) to service_role;

-- Server-side news submission gate: only approved reporters may submit or resubmit stories.
create function app_private.guard_news_reporter_submission() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op='INSERT' or new.status='submitted' then
    if not exists(select 1 from public.news_reporter_applications
        where user_id=new.author_id and status='approved') then
      raise exception 'reporter_approval_required' using errcode='42501';
    end if;
  end if;
  return new;
end; $$;
revoke all on function app_private.guard_news_reporter_submission() from public,anon,authenticated;
drop trigger if exists news_reporter_submission_guard on public.news_submissions;
create trigger news_reporter_submission_guard
  before insert or update of status on public.news_submissions
  for each row execute function app_private.guard_news_reporter_submission();

create function app_private.guard_news_media_reservation() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.purpose='news' and not exists(
    select 1 from public.news_reporter_applications
    where user_id=new.owner_id and status='approved'
  ) then
    raise exception 'reporter_approval_required' using errcode='42501';
  end if;
  return new;
end; $$;
revoke all on function app_private.guard_news_media_reservation() from public,anon,authenticated;
drop trigger if exists news_media_reporter_guard on public.app_media;
create trigger news_media_reporter_guard
  before insert or update of purpose on public.app_media
  for each row execute function app_private.guard_news_media_reservation();

create function app_private.copy_news_article_audience() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  select audience into new.audience from public.news_submissions where id=new.submission_id;
  if new.audience is null then new.audience:='regular'; end if;
  return new;
end; $$;
revoke all on function app_private.copy_news_article_audience() from public,anon,authenticated;
drop trigger if exists copy_news_article_audience on public.news_articles;
create trigger copy_news_article_audience
  before insert on public.news_articles
  for each row execute function app_private.copy_news_article_audience();

-- Student news is visible to students; regular news is visible to everyone.
drop view if exists public.news_feed;
create view public.news_feed with (security_barrier=true,security_invoker=true) as
 select n.id,n.title,case when n.status='retracted' then '' else n.body end as body,
        n.category_key,n.source_url,n.status,n.published_at,n.updated_at,n.retraction_note,n.audience,
        (n.status<>'retracted' and exists(
          select 1 from public.news_submissions ns join public.app_media m on m.id=ns.photo_id
          where ns.id=n.submission_id and m.purged_at is null
        )) as has_photo
 from public.news_articles n
 where n.status in ('published','corrected','retracted')
   and (n.audience='regular' or (n.audience='student' and exists(
     select 1 from public.profiles pr where pr.id=(select auth.uid()) and pr.account_type='student'
   )))
   and not exists (
     select 1 from public.news_submissions ns join public.user_blocks b
       on ((b.blocker_id=(select auth.uid()) and b.blocked_id=ns.author_id)
        or (b.blocker_id=ns.author_id and b.blocked_id=(select auth.uid())))
     where ns.id=n.submission_id
   );
revoke all on public.news_feed from public,anon,authenticated;
grant select on public.news_feed to service_role;

commit;
