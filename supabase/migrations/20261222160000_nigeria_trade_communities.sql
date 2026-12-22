-- Nigeria-first skill communities with occupation-specific access checks.
begin;

alter table public.communities
  add column if not exists required_occupations text[] not null default '{}'::text[];

create or replace view public.community_directory
with (security_barrier = true, security_invoker = true) as
  select id, slug, name, description, rules, category_key, created_at, access_type, required_occupations
  from public.communities where status = 'published';

insert into public.communities
  (slug,name,description,rules,category_key,access_type,required_occupations,status)
values
  ('phone-technicians','Phone Repair Technicians',
   'For mobile phone engineers and technicians who diagnose, repair and maintain devices.',
   'Protect every customer''s data. Never ask for or publish passwords, PINs, one-time codes or private files. Get clear permission before accessing a device. Explain parts, costs and repair limits honestly. Do not trade in stolen devices or publish customer details.',
   'Phone repairs','occupation_verified',
   array['phone engineer','phone repairer','phone technician','mobile phone technician','mobile phone repairer','phone repairs'],'published'),
  ('plumbers','Plumbers',
   'For plumbers and pipe-fitters sharing practical experience and local trade knowledge.',
   'Share safe, practical advice within your training. Be honest about call-out fees, materials and work guarantees. Do not publish customers'' addresses, numbers or private photos. Do not claim licences or qualifications you do not hold. Report scams and unsafe work.',
   'Plumbing','occupation_verified',
   array['plumber','plumbing technician','pipe fitter','pipefitter'],'published'),
  ('electricians','Electricians',
   'For electricians and electrical installers sharing trade knowledge and work experience.',
   'Electrical work can be dangerous. Do not encourage unqualified members to handle live wiring or unsafe installations. Follow applicable standards and use qualified supervision. Protect customer addresses and photos. Be honest about qualifications, scope and costs.',
   'Electrical work','occupation_verified',
   array['electrician','electrical technician','electrical installer','electrical engineer'],'published'),
  ('barbers','Barbers',
   'For barbers and barbing professionals sharing grooming skills and business advice.',
   'Respect customers and protect their photos and personal information. Keep tools clean and follow hygiene practices. Be clear about prices and appointments. Do not make misleading product or health claims. No harassment, spam or fake bookings.',
   'Barbing','occupation_verified',
   array['barber','barbing','barbing stylist'],'published'),
  ('hair-stylists','Hair Stylists',
   'For hairdressers, braiders and stylists sharing techniques and local business advice.',
   'Respect customers and protect their photos and personal information. Be clear about prices, products, appointments and hygiene. Do not promise results you cannot support. No harassment, spam or fake bookings.',
   'Hair styling','occupation_verified',
   array['hair stylist','hairdresser','hairstylist','braider','hair braider'],'published'),
  ('tailors-fashion-designers','Tailors and Fashion Designers',
   'For tailors, seamstresses and fashion designers sharing skills and creative work.',
   'Share original work or obtain permission before posting another person''s design. Agree measurements, delivery dates and prices clearly. Protect customer details. No fake deposits, copied customer records, spam or harassment.',
   'Fashion and tailoring','occupation_verified',
   array['tailor','seamstress','fashion designer','fashion design'],'published'),
  ('auto-mechanics','Auto Mechanics',
   'For auto mechanics and vehicle technicians sharing repair knowledge and business practice.',
   'Be honest about diagnostic results, parts, prices and repair risks. Never share a customer''s vehicle registration, address or personal details. Do not encourage unsafe road use or falsify inspection claims. Report stolen-parts offers and scams.',
   'Auto repairs','occupation_verified',
   array['mechanic','auto mechanic','automobile technician','motor mechanic','vehicle technician'],'published'),
  ('solar-inverter-technicians','Solar and Inverter Technicians',
   'For solar installers and inverter technicians sharing renewable-energy experience.',
   'Discuss safe design and maintenance within your qualifications. Electrical and rooftop work requires appropriate competence, protective equipment and supervision. Never advise bypassing safety devices. Be transparent about equipment specifications and warranties.',
   'Solar and inverter','occupation_verified',
   array['solar technician','solar installer','inverter technician','solar energy technician'],'published'),
  ('caterers-bakers','Caterers and Bakers',
   'For caterers, bakers and food-service professionals sharing recipes and business knowledge.',
   'Follow food-safety and hygiene practices. Describe ingredients accurately and disclose relevant allergens. Be clear about quantities, prices, delivery and cancellation terms. Protect customers'' event details and photos. No fake bookings or misleading claims.',
   'Food services','occupation_verified',
   array['caterer','baker','baking','pastry chef','food caterer'],'published'),
  ('carpenters','Carpenters',
   'For carpenters and furniture makers sharing practical craft and business knowledge.',
   'Use tools and materials safely and stay within your training. Be clear about dimensions, materials, prices and delivery terms. Do not publish customer addresses or private project details. No fake jobs, spam or harassment.',
   'Carpentry','occupation_verified',
   array['carpenter','woodworker','furniture maker'],'published'),
  ('welders-metal-fabricators','Welders and Metal Fabricators',
   'For welders and metal fabricators sharing trade knowledge and work experience.',
   'Hot work requires appropriate training, protective equipment, ventilation and fire precautions. Do not encourage unsafe work. Be clear about materials, measurements and pricing. Protect customer information and report scams.',
   'Welding and fabrication','occupation_verified',
   array['welder','welding technician','metal fabricator','metal fabrication'],'published'),
  ('painters-tilers','Painters and Tilers',
   'For painters, tilers and finishing specialists sharing workmanship and business advice.',
   'Discuss safe preparation, ventilation and material handling. Be honest about product quality, surface preparation, prices and completion times. Do not publish customer details or project photos without permission.',
   'Finishing trades','occupation_verified',
   array['painter','tiler','tile installer','painting technician'],'published')
on conflict (slug) do nothing;

create or replace function public.request_community_occupation_access(
  p_user_id uuid, p_community_id uuid, p_note text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  c public.communities%rowtype;
  k public.kyc_applications%rowtype;
  existing public.community_occupation_requests%rowtype;
  v_id uuid;
begin
  if p_note is not null and char_length(btrim(p_note)) > 1000 then
    raise exception 'note_too_long' using errcode='22023';
  end if;
  select * into c from public.communities where id=p_community_id and status='published' for update;
  if not found or c.access_type <> 'occupation_verified' then
    raise exception 'professional_group_unavailable' using errcode='P0002';
  end if;
  if not exists(select 1 from public.profiles where id=p_user_id and adult_verified_at is not null) then
    raise exception 'account_verification_required' using errcode='42501';
  end if;
  select * into k from public.kyc_applications
   where user_id=p_user_id and status='approved' and category in ('artisan','trader')
   order by reviewed_at desc nulls last, created_at desc limit 1;
  if not found then raise exception 'approved_trade_verification_required' using errcode='42501'; end if;
  if cardinality(c.required_occupations)>0
     and coalesce(lower(btrim(k.occupation)) = any(c.required_occupations),false) is not true then
    raise exception 'matching_trade_verification_required' using errcode='42501';
  end if;

  select * into existing from public.community_occupation_requests
   where community_id=p_community_id and user_id=p_user_id and status in ('pending','approved') limit 1;
  if found then return jsonb_build_object('id',existing.id,'status',existing.status); end if;

  insert into public.community_occupation_requests(
    community_id,user_id,kyc_application_id,community_name,category_key,
    verified_occupation,verified_category,applicant_note,status
  ) values (
    c.id,p_user_id,k.id,c.name,c.category_key,k.occupation,k.category,nullif(btrim(coalesce(p_note,'')),''),'pending'
  ) returning id into v_id;
  insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata)
    values(p_user_id,'community_occupation_access_requested','community_occupation_request',v_id,
      jsonb_build_object('community_id',c.id,'category_key',c.category_key,'verified_occupation',k.occupation));
  return jsonb_build_object('id',v_id,'status','pending');
end; $$;
revoke all on function public.request_community_occupation_access(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.request_community_occupation_access(uuid,uuid,text) to service_role;

create or replace function public.review_community_occupation_request(
  p_actor_id uuid, p_request_id uuid, p_decision text, p_reason text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r public.community_occupation_requests%rowtype;
  c public.communities%rowtype;
  m_status text;
  v_status text;
  v_occupation text;
begin
  if not (public.service_user_has_role(p_actor_id,'admin') or public.service_user_has_role(p_actor_id,'community_moderator')) then
    raise exception 'community_reviewer_required' using errcode='42501';
  end if;
  if p_decision not in ('approve','reject') or char_length(btrim(coalesce(p_reason,''))) not between 5 and 1000 then
    raise exception 'decision_and_reason_required' using errcode='22023';
  end if;
  select * into r from public.community_occupation_requests where id=p_request_id for update;
  if not found or r.status<>'pending' or r.user_id=p_actor_id then
    raise exception 'request_not_reviewable' using errcode='42501';
  end if;
  select * into c from public.communities where id=r.community_id for update;
  if not found or c.status<>'published' or c.access_type<>'occupation_verified' then
    raise exception 'professional_group_unavailable' using errcode='P0002';
  end if;
  if p_decision='approve' then
    select k.occupation into v_occupation
      from public.kyc_applications k join public.profiles p on p.id=k.user_id
      where k.id=r.kyc_application_id and k.user_id=r.user_id and k.status='approved'
        and k.category in ('artisan','trader') and p.adult_verified_at is not null;
    if not found then raise exception 'trade_verification_no_longer_valid' using errcode='42501'; end if;
    if cardinality(c.required_occupations)>0
       and coalesce(lower(btrim(v_occupation)) = any(c.required_occupations),false) is not true then
      raise exception 'matching_trade_verification_required' using errcode='42501';
    end if;
    select status into m_status from public.community_memberships where community_id=r.community_id and user_id=r.user_id for update;
    if m_status in ('muted','removed','banned') then
      raise exception 'membership_restricted' using errcode='42501';
    end if;
    v_status:='approved';
    insert into public.community_memberships(community_id,user_id,status,rules_version)
      values(r.community_id,r.user_id,'active',1)
      on conflict(community_id,user_id) do update set status='active';
  else
    v_status:='rejected';
  end if;
  update public.community_occupation_requests set status=v_status,review_reason=btrim(p_reason),reviewed_by=p_actor_id,reviewed_at=now()
    where id=r.id;
  insert into public.app_notifications(user_id,actor_id,title,body,kind)
    values(r.user_id,p_actor_id,
      case when v_status='approved' then 'Group access approved' else 'Group request update' end,
      case when v_status='approved' then format('You have been added to %s.',c.name)
        else left(format('Your request to join %s was declined. Reason: %s',c.name,btrim(p_reason)),1000) end,
      'review');
  insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata)
    values(p_actor_id,'community_occupation_access_reviewed','community_occupation_request',r.id,
      jsonb_build_object('decision',v_status,'community_id',r.community_id,'member_id',r.user_id));
  return jsonb_build_object('id',r.id,'status',v_status);
end; $$;
revoke all on function public.review_community_occupation_request(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.review_community_occupation_request(uuid,uuid,text,text) to service_role;

create or replace function public.set_community_membership(p_user_id uuid,p_community_id uuid,p_join boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_status text;
  v_access_type text;
  v_required_occupations text[];
begin
  if p_join is null then raise exception 'membership_action_required' using errcode='22023'; end if;
  select access_type,required_occupations into v_access_type,v_required_occupations
    from public.communities where id=p_community_id and (not p_join or status='published') for update;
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
        and (cardinality(v_required_occupations)=0 or lower(btrim(k.occupation))=any(v_required_occupations))
    ) then raise exception 'approved_matching_trade_group_access_required' using errcode='42501'; end if;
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

-- Re-check exact skill access when an approved work record is amended or withdrawn.
create or replace function app_private.revoke_trade_community_access_after_kyc_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.status='approved' and (
      new.status<>'approved'
      or new.category not in ('artisan','trader')
      or new.occupation is distinct from old.occupation
  ) then
    update public.community_memberships m set status='removed'
      from public.communities c
      where c.id=m.community_id and c.access_type='occupation_verified'
        and m.user_id=new.user_id and m.status in ('active','muted')
        and not exists (
          select 1 from public.kyc_applications k
          where k.user_id=m.user_id and k.status='approved' and k.category in ('artisan','trader')
            and (cardinality(c.required_occupations)=0 or lower(btrim(k.occupation))=any(c.required_occupations))
        );
    update public.community_occupation_requests r
      set status='revoked',review_reason='Approved work verification no longer matches this group.',reviewed_by=coalesce(new.reviewed_by,new.user_id),reviewed_at=now()
      from public.communities c
      where c.id=r.community_id and r.user_id=new.user_id and r.status='approved'
        and not exists (
          select 1 from public.kyc_applications k
          where k.id=r.kyc_application_id and k.user_id=r.user_id and k.status='approved'
            and k.category in ('artisan','trader')
            and (cardinality(c.required_occupations)=0 or lower(btrim(k.occupation))=any(c.required_occupations))
        );
    insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata)
      values(coalesce(new.reviewed_by,new.user_id),'community_trade_access_rechecked','user',new.user_id,
        jsonb_build_object('kyc_application_id',new.id));
  end if;
  return new;
end; $$;
revoke all on function app_private.revoke_trade_community_access_after_kyc_change() from public,anon,authenticated;
drop trigger if exists revoke_trade_community_access_after_kyc_change on public.kyc_applications;
create trigger revoke_trade_community_access_after_kyc_change
  after update of status,category,occupation on public.kyc_applications
  for each row execute function app_private.revoke_trade_community_access_after_kyc_change();

commit;
