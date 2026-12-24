-- Sponsor Portal expansion: benefactor types, support types, target countries and currencies.
-- Sponsor profiles and contribution requests remain server-only. The showcase view appends
-- non-sensitive classification fields while still omitting private notes and photo paths.
begin;

alter table public.sponsor_profiles
  add column benefactor_type text,
  add column title_role text,
  add column country text,
  add column state_town text;

update public.sponsor_profiles
set benefactor_type = coalesce(nullif(btrim(benefactor_type), ''), 'Company'),
    country = coalesce(nullif(btrim(country), ''), 'Nigeria'),
    state_town = coalesce(nullif(btrim(state_town), ''), 'Not provided')
where benefactor_type is null or country is null or state_town is null;

alter table public.sponsor_profiles
  alter column benefactor_type set not null,
  alter column country set not null,
  alter column state_town set not null,
  add constraint sponsor_profiles_benefactor_type_check
    check (benefactor_type in ('Company','Church','Mosque','Traditional Ruler','Individual')),
  add constraint sponsor_profiles_title_role_check
    check (title_role is null or char_length(btrim(title_role)) between 2 and 120),
  add constraint sponsor_profiles_country_check
    check (char_length(btrim(country)) between 2 and 80),
  add constraint sponsor_profiles_state_town_check
    check (char_length(btrim(state_town)) between 2 and 120);

alter table public.sponsor_requests
  add column support_type text,
  add column target_country text,
  add column currency text;

update public.sponsor_requests
set support_type = coalesce(nullif(btrim(support_type), ''), case category
      when 'Books and supplies' then 'Textbooks'
      when 'Learning support' then 'Scholarship'
      when 'Technology' then 'Equipment'
      when 'School infrastructure' then 'Equipment'
      else 'Community program'
    end),
    target_country = coalesce(nullif(btrim(target_country), ''), 'Nigeria'),
    currency = coalesce(nullif(btrim(currency), ''), 'NGN')
where support_type is null or target_country is null or currency is null;

alter table public.sponsor_requests
  alter column support_type set not null,
  alter column target_country set not null,
  alter column currency set not null,
  add constraint sponsor_requests_support_type_check
    check (support_type in ('Textbooks','Scholarship','Fees','Equipment','Community program')),
  add constraint sponsor_requests_target_country_check
    check (char_length(btrim(target_country)) between 2 and 80),
  add constraint sponsor_requests_currency_check
    check (currency in ('NGN','USD','GBP','EUR'));

drop function if exists public.save_sponsor_profile(uuid,text);

create function public.save_sponsor_profile(
  p_user_id uuid,
  p_organisation_name text,
  p_benefactor_type text,
  p_country text,
  p_state_town text,
  p_title_role text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_name text:=btrim(coalesce(p_organisation_name,''));
  v_type text:=btrim(coalesce(p_benefactor_type,''));
  v_country text:=btrim(coalesce(p_country,''));
  v_state_town text:=btrim(coalesce(p_state_town,''));
  v_title text:=nullif(btrim(coalesce(p_title_role,'')),'');
  v_row public.sponsor_profiles%rowtype;
begin
  if p_user_id is null
     or char_length(v_name) not between 2 and 120
     or v_type not in ('Company','Church','Mosque','Traditional Ruler','Individual')
     or char_length(v_country) not between 2 and 80
     or char_length(v_state_town) not between 2 and 120
     or (v_title is not null and char_length(v_title) not between 2 and 120) then
    raise exception 'invalid_sponsor_profile' using errcode='22023';
  end if;
  if not exists(select 1 from public.profiles where id=p_user_id and adult_verified_at is not null)
     or exists(select 1 from public.account_restrictions where user_id=p_user_id and suspended) then
    raise exception 'verified_active_account_required' using errcode='42501';
  end if;
  insert into public.sponsor_profiles(
    user_id,organisation_name,benefactor_type,title_role,country,state_town
  ) values(
    p_user_id,v_name,v_type,v_title,v_country,v_state_town
  )
  on conflict (user_id) do update set
    organisation_name=excluded.organisation_name,
    benefactor_type=excluded.benefactor_type,
    title_role=excluded.title_role,
    country=excluded.country,
    state_town=excluded.state_town
  returning * into v_row;
  return jsonb_build_object(
    'organisation_name',v_row.organisation_name,
    'benefactor_type',v_row.benefactor_type,
    'title_role',v_row.title_role,
    'country',v_row.country,
    'state_town',v_row.state_town,
    'updated_at',v_row.updated_at
  );
end; $$;
revoke all on function public.save_sponsor_profile(uuid,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.save_sponsor_profile(uuid,text,text,text,text,text) to service_role;

drop function if exists public.create_sponsor_request(uuid,text,text,uuid,text,text,text,bigint,text,uuid);

create function public.create_sponsor_request(
  p_user_id uuid,
  p_item_title text,
  p_quantity text,
  p_institution_id uuid,
  p_institution_name text,
  p_state_name text,
  p_support_type text,
  p_target_country text,
  p_currency text,
  p_estimated_value_kobo bigint,
  p_note text,
  p_photo_id uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_title text:=btrim(coalesce(p_item_title,''));
  v_quantity text:=btrim(coalesce(p_quantity,''));
  v_note text:=nullif(btrim(coalesce(p_note,'')),'');
  v_support text:=btrim(coalesce(p_support_type,''));
  v_target text:=btrim(coalesce(p_target_country,''));
  v_currency text:=upper(btrim(coalesce(p_currency,'')));
  v_category text;
  v_institution public.institutions%rowtype;
  v_name text; v_state text; v_media public.app_media%rowtype;
  v_id uuid;
begin
  if p_user_id is null or char_length(v_title) not between 2 and 120 or char_length(v_quantity) not between 1 and 60 then
    raise exception 'invalid_sponsor_request' using errcode='22023';
  end if;
  if v_support not in ('Textbooks','Scholarship','Fees','Equipment','Community program') then
    raise exception 'invalid_sponsor_support_type' using errcode='22023';
  end if;
  v_category:=case v_support
    when 'Textbooks' then 'Books and supplies'
    when 'Scholarship' then 'Learning support'
    when 'Fees' then 'Learning support'
    when 'Equipment' then 'Technology'
    else 'Other'
  end;
  if v_target<>'Nigeria' then
    raise exception 'unsupported_sponsor_country' using errcode='22023';
  end if;
  if v_currency not in ('NGN','USD','GBP','EUR') then
    raise exception 'invalid_sponsor_currency' using errcode='22023';
  end if;
  if p_estimated_value_kobo is null or p_estimated_value_kobo not between 100 and 100000000000 then
    raise exception 'invalid_sponsor_value' using errcode='22023';
  end if;
  if v_note is not null and char_length(v_note)>1000 then
    raise exception 'invalid_sponsor_note' using errcode='22023';
  end if;
  if not exists(select 1 from public.profiles where id=p_user_id and adult_verified_at is not null)
     or exists(select 1 from public.account_restrictions where user_id=p_user_id and suspended)
     or not exists(select 1 from public.sponsor_profiles where user_id=p_user_id) then
    raise exception 'verified_sponsor_profile_required' using errcode='42501';
  end if;
  if (select count(*) from public.sponsor_requests where sponsor_id=p_user_id and created_at>now()-interval '1 hour')>=10 then
    raise exception 'sponsor_request_rate_limited' using errcode='P0001';
  end if;

  if p_institution_id is not null then
    select * into v_institution from public.institutions where id=p_institution_id;
    if not found or v_institution.status<>'active' or v_institution.approval_status<>'approved' then
      raise exception 'institution_unavailable' using errcode='42501';
    end if;
    v_name:=v_institution.name;
    v_state:=coalesce(nullif(btrim(coalesce(p_state_name,'')),''),v_institution.state_name);
  else
    v_name:=btrim(coalesce(p_institution_name,''));
    v_state:=btrim(coalesce(p_state_name,''));
  end if;
  if char_length(coalesce(v_name,'')) not between 2 and 160 then
    raise exception 'institution_name_required' using errcode='22023';
  end if;
  if v_state is null or v_state not in (
    'Abia','Adamawa','Akwa Ibom','Anambra','Bauchi','Bayelsa','Benue','Borno',
    'Cross River','Delta','Ebonyi','Edo','Ekiti','Enugu','Federal Capital Territory',
    'Gombe','Imo','Jigawa','Kaduna','Kano','Katsina','Kebbi','Kogi','Kwara',
    'Lagos','Nasarawa','Niger','Ogun','Ondo','Osun','Oyo','Plateau','Rivers',
    'Sokoto','Taraba','Yobe','Zamfara'
  ) then
    raise exception 'nigerian_state_required' using errcode='22023';
  end if;

  if p_photo_id is not null then
    select * into v_media from public.app_media where id=p_photo_id for update;
    if not found or v_media.owner_id<>p_user_id or v_media.purpose<>'sponsor'
       or v_media.received_at is null or v_media.purged_at is not null
       or v_media.bound_at is not null or v_media.created_at<now()-interval '2 hours' then
      raise exception 'sponsor_photo_unavailable' using errcode='42501';
    end if;
    update public.app_media set bound_at=now() where id=p_photo_id;
  end if;

  insert into public.sponsor_requests(
    sponsor_id,item_title,quantity,institution_id,institution_name,state_name,
    category,support_type,target_country,currency,estimated_value_kobo,note,photo_id
  ) values(
    p_user_id,v_title,v_quantity,p_institution_id,v_name,v_state,
    v_category,v_support,v_target,v_currency,p_estimated_value_kobo,v_note,p_photo_id
  ) returning id into v_id;
  return jsonb_build_object(
    'id',v_id,'status','pending_review',
    'institution_name',v_name,'state_name',v_state,
    'category',v_category,'support_type',v_support,
    'target_country',v_target,'currency',v_currency,
    'estimated_value_kobo',p_estimated_value_kobo
  );
end; $$;
revoke all on function public.create_sponsor_request(uuid,text,text,uuid,text,text,text,text,text,bigint,text,uuid) from public,anon,authenticated;
grant execute on function public.create_sponsor_request(uuid,text,text,uuid,text,text,text,text,text,bigint,text,uuid) to service_role;

create or replace view public.sponsor_showcase_feed with (security_barrier=true,security_invoker=true) as
select r.id,
       s.organisation_name as sponsor_name,
       r.item_title, r.quantity, r.institution_name, r.state_name,
       r.category, r.estimated_value_kobo, r.status,
       r.published_at, r.fulfilled_at,
       (r.photo_id is not null and exists(
         select 1 from public.app_media m where m.id=r.photo_id and m.purged_at is null
       )) as has_photo,
       s.benefactor_type,
       r.support_type, r.target_country, r.currency
from public.sponsor_requests r
join public.sponsor_profiles s on s.user_id=r.sponsor_id
where r.status in ('approved','fulfilled') and r.published_at is not null;
revoke all on public.sponsor_showcase_feed from public,anon,authenticated;
grant select on public.sponsor_showcase_feed to service_role;

commit;
