-- Project Signal 0.6.4: community operations and database integrity.
begin;

-- Money must be funded for every promised slot; ledger signs cannot be inverted.
alter table public.earning_campaigns add constraint campaign_budget_covers_slots
  check (budget_kobo >= reward_kobo * max_participants::bigint);
alter table public.reward_ledger add constraint reward_ledger_entry_sign
  check ((entry_type in ('reward_approved','payout_reversed') and amount_kobo > 0)
    or (entry_type = 'payout_sent' and amount_kobo < 0) or entry_type = 'adjustment');
alter table public.service_reviews add constraint service_reviews_interaction_fk
  foreign key (interaction_ref) references public.service_inquiries(id) on delete restrict;

create or replace function public.prevent_ledger_mutation()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'ledger_is_append_only' using errcode='42501';
end; $$;
revoke all on function public.prevent_ledger_mutation() from public, anon, authenticated;
create trigger reward_ledger_append_only before update or delete on public.reward_ledger
  for each row execute function public.prevent_ledger_mutation();

-- Direct reads must enforce the same publication and block rules as the feed.
create or replace function public.community_is_published(p_community_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.communities where id=p_community_id and status='published');
$$;
revoke all on function public.community_is_published(uuid) from public, anon;
grant execute on function public.community_is_published(uuid) to authenticated, service_role;
-- A security-definer predicate is needed for reverse blocks; the browser's
-- user_blocks policy deliberately hides blocks made by other accounts.
create or replace function public.accounts_are_blocked(p_other_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.user_blocks where
    (blocker_id=(select auth.uid()) and blocked_id=p_other_id)
    or (blocker_id=p_other_id and blocked_id=(select auth.uid())));
$$;
revoke all on function public.accounts_are_blocked(uuid) from public, anon;
grant execute on function public.accounts_are_blocked(uuid) to authenticated, service_role;
drop policy community_posts_member_read on public.community_posts;
create policy community_posts_member_read on public.community_posts for select to authenticated using (
  status='published' and public.community_is_published(community_id)
  and exists(select 1 from public.community_memberships m where m.community_id=community_posts.community_id and m.user_id=(select auth.uid()) and m.status='active')
  and not public.accounts_are_blocked(author_id)
);

create or replace function public.set_community_membership(p_user_id uuid,p_community_id uuid,p_join boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_status text;
begin
  if p_join is null then raise exception 'membership_action_required' using errcode='22023'; end if;
  -- All membership/post/moderation changes lock the community first.
  perform 1 from public.communities where id=p_community_id and (not p_join or status='published') for update;
  if not found then raise exception 'community_unavailable' using errcode='P0002'; end if;
  select status into v_status from public.community_memberships where community_id=p_community_id and user_id=p_user_id for update;
  if v_status in ('muted','removed','banned') then raise exception 'membership_restricted' using errcode='42501'; end if;
  if p_join then
    if not exists(select 1 from public.profiles where id=p_user_id and adult_verified_at is not null) then raise exception 'adult_verification_required' using errcode='42501'; end if;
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

create or replace function public.create_community_post(p_user_id uuid,p_community_id uuid,p_body text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_post public.community_posts%rowtype;
begin
  perform 1 from public.communities where id=p_community_id and status='published' for update;
  if not found then raise exception 'community_unavailable' using errcode='P0002'; end if;
  if not exists(select 1 from public.profiles where id=p_user_id and adult_verified_at is not null)
    or not exists(select 1 from public.community_memberships where community_id=p_community_id and user_id=p_user_id and status='active') then
    raise exception 'active_verified_member_required' using errcode='42501';
  end if;
  -- Serialise a user's posts across communities as well as within one community.
  perform 1 from auth.users where id=p_user_id for update;
  if (select count(*) from public.community_posts where author_id=p_user_id and created_at>now()-interval '1 hour') >= 10 then
    raise exception 'community_post_rate_limited' using errcode='P0001';
  end if;
  insert into public.community_posts(community_id,author_id,body) values(p_community_id,p_user_id,btrim(p_body)) returning * into v_post;
  return jsonb_build_object('id',v_post.id,'status',v_post.status,'created_at',v_post.created_at);
end; $$;
revoke all on function public.create_community_post(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.create_community_post(uuid,uuid,text) to service_role;

create or replace function public.moderate_community_post(p_actor_id uuid,p_post_id uuid,p_decision text,p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_community_id uuid; v_author_id uuid; v_status text;
begin
  if not (public.service_user_has_role(p_actor_id,'community_moderator') or public.service_user_has_role(p_actor_id,'admin')) then raise exception 'moderator_required' using errcode='42501'; end if;
  if p_decision is null or p_decision not in ('hide','restore','remove') or p_reason is null or char_length(btrim(p_reason)) not between 5 and 1000 then raise exception 'invalid_moderation' using errcode='22023'; end if;
  select community_id into v_community_id from public.community_posts where id=p_post_id;
  perform 1 from public.communities where id=v_community_id for update;
  select author_id,status into v_author_id,v_status from public.community_posts where id=p_post_id for update;
  if not found or v_status='removed' then raise exception 'post_unavailable' using errcode='P0002'; end if;
  if v_author_id=p_actor_id then raise exception 'self_review_not_allowed' using errcode='42501'; end if;
  v_status:=case p_decision when 'hide' then 'hidden' when 'restore' then 'published' else 'removed' end;
  update public.community_posts set status=v_status where id=p_post_id;
  insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata)
    values(p_actor_id,'community_post_moderated','community_post',p_post_id,jsonb_build_object('decision',p_decision,'reason',btrim(p_reason)));
  return jsonb_build_object('id',p_post_id,'status',v_status);
end; $$;
revoke all on function public.moderate_community_post(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.moderate_community_post(uuid,uuid,text,text) to service_role;

create or replace function public.moderate_community_member(p_actor_id uuid,p_community_id uuid,p_member_id uuid,p_status text,p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not (public.service_user_has_role(p_actor_id,'community_moderator') or public.service_user_has_role(p_actor_id,'admin')) then raise exception 'moderator_required' using errcode='42501'; end if;
  if p_actor_id=p_member_id then raise exception 'self_review_not_allowed' using errcode='42501'; end if;
  if p_status is null or p_status not in ('active','muted','removed','banned') or p_reason is null or char_length(btrim(p_reason)) not between 5 and 1000 then raise exception 'invalid_moderation' using errcode='22023'; end if;
  perform 1 from public.communities where id=p_community_id for update;
  update public.community_memberships set status=p_status where community_id=p_community_id and user_id=p_member_id;
  if not found then raise exception 'membership_unavailable' using errcode='P0002'; end if;
  insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata)
    values(p_actor_id,'community_member_moderated','community',p_community_id,jsonb_build_object('member_id',p_member_id,'status',p_status,'reason',btrim(p_reason)));
  return jsonb_build_object('status',p_status);
end; $$;
revoke all on function public.moderate_community_member(uuid,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.moderate_community_member(uuid,uuid,uuid,text,text) to service_role;

-- Guard campaign application even when a caller knows a hidden campaign UUID.
create or replace function public.guard_campaign_application()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists(select 1 from public.earning_campaigns c where c.id=new.campaign_id and
    (c.sponsor_id=new.user_id or exists(select 1 from public.user_blocks b where
      (b.blocker_id=new.user_id and b.blocked_id=c.sponsor_id) or (b.blocker_id=c.sponsor_id and b.blocked_id=new.user_id)))) then
    raise exception 'campaign_participation_restricted' using errcode='42501';
  end if;
  return new;
end; $$;
revoke all on function public.guard_campaign_application() from public,anon,authenticated;
create trigger campaign_application_participant_guard before insert on public.campaign_applications
  for each row execute function public.guard_campaign_application();

-- Do not expose campaigns before their scheduled start time.
create or replace view public.funded_campaign_feed with (security_barrier=true) as
 select id,title,description,campaign_type,eligibility,evidence_instructions,reward_kobo,max_participants,ends_at
 from public.earning_campaigns where status='published' and funding_status='confirmed'
 and funded_kobo>=budget_kobo and ends_at>now() and (starts_at is null or starts_at<=now())
 and not exists(select 1 from public.user_blocks b where
   (b.blocker_id=(select auth.uid()) and b.blocked_id=earning_campaigns.sponsor_id)
   or (b.blocker_id=earning_campaigns.sponsor_id and b.blocked_id=(select auth.uid())));
create or replace function public.get_reward_balance(p_user_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('ledger_kobo',t.total,'reserved_kobo',p.pending,'available_kobo',t.total-p.pending)
  from (select coalesce(sum(amount_kobo),0) as total from public.reward_ledger where user_id=p_user_id) t,
       (select coalesce(sum(amount_kobo),0) as pending from public.payout_requests where user_id=p_user_id and status in ('requested','under_review','approved')) p;
$$;
revoke all on function public.get_reward_balance(uuid) from public,anon,authenticated;
grant execute on function public.get_reward_balance(uuid) to service_role;

create or replace function public.review_reward_payout(p_actor_id uuid,p_payout_id uuid,p_decision text,p_reason text,p_payment_reference text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_payout public.payout_requests%rowtype;
begin
  if not (public.service_user_has_role(p_actor_id,'finance_reviewer') or public.service_user_has_role(p_actor_id,'admin')) then raise exception 'finance_reviewer_role_required' using errcode='42501'; end if;
  if p_decision not in ('approve','reject','paid') or p_reason is null or char_length(btrim(p_reason))<5 or char_length(p_reason)>1000 then raise exception 'payout_review_invalid' using errcode='22023'; end if;
  select * into v_payout from public.payout_requests where id=p_payout_id for update;
  if not found or v_payout.status not in ('requested','under_review','approved') then raise exception 'payout_not_reviewable' using errcode='P0001'; end if;
  if v_payout.user_id = p_actor_id then raise exception 'self_review_not_allowed' using errcode='42501'; end if;
  if p_decision <> 'reject' and not exists (select 1 from public.payout_destinations d where d.user_id=v_payout.user_id and d.provider_ref=v_payout.payout_destination_ref and d.status='verified') then raise exception 'verified_payout_destination_required' using errcode='42501'; end if;
  perform 1 from auth.users where id=v_payout.user_id for update;
  if p_decision='paid' then
    if v_payout.status<>'approved' or p_payment_reference is null or char_length(btrim(p_payment_reference))<6 or char_length(p_payment_reference)>240 then raise exception 'payout_payment_reference_required' using errcode='22023'; end if;
    update public.payout_requests set status='paid',reviewer_id=p_actor_id,review_reason=btrim(p_reason),payment_reference=btrim(p_payment_reference) where id=p_payout_id;
    insert into public.reward_ledger(user_id,application_id,entry_type,amount_kobo,currency,reference,note,actor_id)
      values(v_payout.user_id,null,'payout_sent',-v_payout.amount_kobo,'NGN','payout:'||p_payout_id::text,btrim(p_payment_reference),p_actor_id)
      on conflict(reference) do nothing;
  elsif p_decision='approve' then
    update public.payout_requests set status='approved',reviewer_id=p_actor_id,review_reason=btrim(p_reason) where id=p_payout_id;
  else
    update public.payout_requests set status='rejected',reviewer_id=p_actor_id,review_reason=btrim(p_reason) where id=p_payout_id;
  end if;
  insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata)
    values(p_actor_id,'reward_payout_reviewed','payout_request',p_payout_id,jsonb_build_object('decision',p_decision,'reason',btrim(p_reason)));
  return jsonb_build_object('id',p_payout_id,'status',case when p_decision='paid' then 'paid' when p_decision='approve' then 'approved' else 'rejected' end);
end; $$;
revoke all on function public.review_reward_payout(uuid,uuid,text,text,text) from public, anon, authenticated;
grant execute on function public.review_reward_payout(uuid,uuid,text,text,text) to service_role;

commit;
