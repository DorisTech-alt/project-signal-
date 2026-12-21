-- Owner-managed service listings and revision/resubmission of news drafts.
create or replace function public.manage_owned_service_listing(
  p_user_id uuid, p_listing_id uuid, p_action text, p_business_name text default null,
  p_category text default null, p_description text default null, p_area text default null,
  p_price_note text default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_listing public.service_listings%rowtype;
begin
  if p_action is null or p_action not in ('edit','withdraw') then raise exception 'invalid_listing_action' using errcode='22023'; end if;
  select * into v_listing from public.service_listings where id=p_listing_id and owner_id=p_user_id for update;
  if not found then raise exception 'listing_not_found' using errcode='P0002'; end if;
  if v_listing.status in ('withdrawn','suspended') then raise exception 'listing_not_editable' using errcode='23514'; end if;
  if p_action='withdraw' then
    update public.service_listings set status='withdrawn',review_reason=null where id=p_listing_id;
  else
    if p_business_name is null or char_length(btrim(p_business_name)) not between 2 and 120
      or p_category is null or p_category not in ('Home repairs','Learning','Events','Transport','Food','Technology','Personal services','Other')
      or p_description is null or char_length(btrim(p_description)) not between 20 and 1600
      or p_area is null or char_length(btrim(p_area)) not between 2 and 80
      or p_price_note is not null and char_length(p_price_note)>160 then
      raise exception 'invalid_listing_details' using errcode='22023';
    end if;
    update public.service_listings set business_name=btrim(p_business_name),category_key=p_category,
      description=btrim(p_description),broad_area=btrim(p_area),price_note=nullif(btrim(p_price_note),''),
      status='pending',review_reason=null,reviewed_by=null,reviewed_at=null where id=p_listing_id;
  end if;
  insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata)
    values(p_user_id,case when p_action='withdraw' then 'service_listing_withdrawn' else 'service_listing_updated' end,
      'service_listing',p_listing_id,jsonb_build_object('previous_status',v_listing.status,'new_status',case when p_action='withdraw' then 'withdrawn' else 'pending' end));
  return jsonb_build_object('id',p_listing_id,'status',case when p_action='withdraw' then 'withdrawn' else 'pending' end);
end; $$;
revoke all on function public.manage_owned_service_listing(uuid,uuid,text,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.manage_owned_service_listing(uuid,uuid,text,text,text,text,text,text) to service_role;

create or replace function public.resubmit_news_submission(
  p_user_id uuid, p_submission_id uuid, p_title text, p_body text,
  p_category text, p_source_url text default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_submission public.news_submissions%rowtype;
begin
  select * into v_submission from public.news_submissions where id=p_submission_id and author_id=p_user_id for update;
  if not found then raise exception 'news_submission_not_found' using errcode='P0002'; end if;
  if v_submission.status<>'needs_changes' then raise exception 'news_submission_not_awaiting_changes' using errcode='23514'; end if;
  if p_title is null or char_length(btrim(p_title)) not between 8 and 180
    or p_body is null or char_length(btrim(p_body)) not between 40 and 8000
    or p_category is null or p_category not in ('Community','Education','Business','Public services','Technology','Other')
    or p_source_url is not null and (char_length(p_source_url)>2000 or p_source_url !~ '^https://') then
    raise exception 'invalid_news_submission' using errcode='22023';
  end if;
  update public.news_submissions set proposed_title=btrim(p_title),body=btrim(p_body),
    category_key=p_category,source_url=nullif(btrim(p_source_url),''),status='submitted',
    reviewer_id=null,reviewer_reason=null where id=p_submission_id;
  insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata)
    values(p_user_id,'news_submission_resubmitted','news_submission',p_submission_id,
      jsonb_build_object('previous_status',v_submission.status));
  return jsonb_build_object('id',p_submission_id,'status','submitted');
end; $$;
revoke all on function public.resubmit_news_submission(uuid,uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.resubmit_news_submission(uuid,uuid,text,text,text,text) to service_role;
