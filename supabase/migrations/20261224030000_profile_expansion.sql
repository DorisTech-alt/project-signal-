begin;

-- Expanded Edit Profile with private precise location and field visibility controls.
-- Precise coordinates are stored separately and never exposed on public profiles.
alter table public.profiles
  add column if not exists username text check (username is null or username ~ '^[a-zA-Z0-9_]{3,30}$'),
  add column if not exists bio text check (bio is null or char_length(btrim(bio)) <= 300),
  add column if not exists school_attended text check (school_attended is null or char_length(btrim(school_attended)) between 2 and 160),
  add column if not exists relationship_status text check (relationship_status is null or relationship_status in ('single','in_a_relationship','engaged','married','prefer_not_to_say')),
  add column if not exists city text check (city is null or char_length(btrim(city)) between 2 and 80),
  add column if not exists state_name text check (state_name is null or char_length(btrim(state_name)) between 2 and 60),
  add column if not exists country text not null default 'Nigeria' check (char_length(btrim(country)) between 2 and 80),
  add column if not exists visibility jsonb not null default '{}'::jsonb,
  add column if not exists photo_object_path text,
  add column if not exists location_permission boolean not null default false;

create or replace function app_private.valid_profile_visibility(p_visibility jsonb)
returns boolean language sql immutable as $$
  select jsonb_typeof(p_visibility)='object'
    and not exists (
      select 1 from jsonb_each_text(p_visibility) v
      where v.key not in ('bio','school_attended','relationship_status','city','state_name','photo')
         or v.value not in ('public','community','only_me')
    );
$$;
revoke all on function app_private.valid_profile_visibility(jsonb) from public,anon,authenticated;
alter table public.profiles drop constraint if exists profiles_visibility_check;
alter table public.profiles add constraint profiles_visibility_check
  check (app_private.valid_profile_visibility(visibility));

create table public.private_profile_locations (
  user_id uuid primary key references auth.users(id) on delete cascade,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  updated_at timestamptz not null default now()
);
alter table public.private_profile_locations enable row level security;
create policy verified_device_required on public.private_profile_locations
  as restrictive for all to authenticated
  using ((select app_private.has_verified_session()))
  with check ((select app_private.has_verified_session()));
revoke all on public.private_profile_locations from public,anon,authenticated;
grant all on public.private_profile_locations to service_role;

-- Expanded profile fields and precise location stay behind the server-only
-- product API; browser roles receive no column grants for them.

alter table public.app_media drop constraint if exists app_media_purpose_check;
alter table public.app_media add constraint app_media_purpose_check
  check (purpose in ('chat','news','social','sponsor','profile'));
alter table public.app_media drop constraint if exists app_media_destination_check;
alter table public.app_media add constraint app_media_destination_check
  check (
    (purpose='chat' and num_nonnulls(thread_id,community_id)=1)
    or (purpose in ('news','social','sponsor','profile') and thread_id is null and community_id is null)
  );

create or replace function public.get_profile_details(p_user_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v public.profiles%rowtype;
begin
  select * into v from public.profiles where id=p_user_id;
  if not found then raise exception 'profile_unavailable' using errcode='P0002'; end if;
  return jsonb_build_object(
    'userId',v.id,
    'displayName',v.display_name,
    'username',v.username,
    'bio',v.bio,
    'schoolAttended',v.school_attended,
    'relationshipStatus',v.relationship_status,
    'city',v.city,
    'stateName',v.state_name,
    'country',v.country,
    'visibility',v.visibility,
    'locationPermission',v.location_permission,
    'hasPhoto',v.photo_object_path is not null
  );
end; $$;
revoke all on function public.get_profile_details(uuid) from public,anon,authenticated;
grant execute on function public.get_profile_details(uuid) to service_role;

create or replace function public.save_profile_details(
  p_user_id uuid,
  p_username text,
  p_bio text,
  p_school_attended text,
  p_relationship_status text,
  p_city text,
  p_state_name text,
  p_country text,
  p_visibility jsonb,
  p_location_permission boolean,
  p_latitude double precision,
  p_longitude double precision
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_username text:=nullif(btrim(coalesce(p_username,'')),'');
       v_bio text:=nullif(btrim(coalesce(p_bio,'')),'');
       v_school text:=nullif(btrim(coalesce(p_school_attended,'')),'');
       v_city text:=nullif(btrim(coalesce(p_city,'')),'');
       v_state text:=nullif(btrim(coalesce(p_state_name,'')),'');
       v_country text:=coalesce(nullif(btrim(coalesce(p_country,'')),''),'Nigeria');
       v_visibility jsonb:=coalesce(p_visibility,'{}'::jsonb);
begin
  if p_user_id is null then raise exception 'profile_unavailable' using errcode='42501'; end if;
  if v_username is not null and v_username !~ '^[a-zA-Z0-9_]{3,30}$' then
    raise exception 'invalid_username' using errcode='22023';
  end if;
  if v_bio is not null and char_length(v_bio)>300 then raise exception 'invalid_bio' using errcode='22023'; end if;
  if v_school is not null and char_length(v_school) not between 2 and 160 then raise exception 'invalid_school' using errcode='22023'; end if;
  if p_relationship_status is not null and p_relationship_status not in ('single','in_a_relationship','engaged','married','prefer_not_to_say') then
    raise exception 'invalid_relationship_status' using errcode='22023';
  end if;
  if v_city is not null and char_length(v_city) not between 2 and 80 then raise exception 'invalid_city' using errcode='22023'; end if;
  if v_state is not null and char_length(v_state) not between 2 and 60 then raise exception 'invalid_state' using errcode='22023'; end if;
  if char_length(v_country) not between 2 and 80 then raise exception 'invalid_country' using errcode='22023'; end if;
  if jsonb_typeof(v_visibility)<>'object' or exists(
    select 1 from jsonb_each_text(v_visibility) v
    where v.key not in ('bio','school_attended','relationship_status','city','state_name','photo')
       or v.value not in ('public','community','only_me')
  ) then raise exception 'invalid_visibility' using errcode='22023'; end if;

  update public.profiles
  set username=v_username,bio=v_bio,school_attended=v_school,
      relationship_status=p_relationship_status,city=v_city,state_name=v_state,
      country=v_country,visibility=v_visibility,
      location_permission=coalesce(p_location_permission,false)
  where id=p_user_id;

  if coalesce(p_location_permission,false) and p_latitude is not null and p_longitude is not null
     and p_latitude between -90 and 90 and p_longitude between -180 and 180 then
    insert into public.private_profile_locations(user_id,latitude,longitude)
      values(p_user_id,p_latitude,p_longitude)
      on conflict(user_id) do update set latitude=excluded.latitude,longitude=excluded.longitude,updated_at=now();
  else
    delete from public.private_profile_locations where user_id=p_user_id;
  end if;
  insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata)
    values(p_user_id,'profile_details_saved','profile',p_user_id,
      jsonb_build_object('location_permission',coalesce(p_location_permission,false)));
  return public.get_profile_details(p_user_id);
end; $$;
revoke all on function public.save_profile_details(uuid,text,text,text,text,text,text,text,jsonb,boolean,double precision,double precision) from public,anon,authenticated;
grant execute on function public.save_profile_details(uuid,text,text,text,text,text,text,text,jsonb,boolean,double precision,double precision) to service_role;

create or replace function public.save_profile_photo(p_user_id uuid,p_media_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_media public.app_media%rowtype;
begin
  select * into v_media from public.app_media where id=p_media_id for update;
  if not found or v_media.owner_id<>p_user_id or v_media.purpose<>'profile'
     or v_media.received_at is null or v_media.purged_at is not null
     or v_media.bound_at is not null or v_media.created_at<now()-interval '2 hours' then
    raise exception 'profile_photo_unavailable' using errcode='42501';
  end if;
  update public.app_media set bound_at=now() where id=p_media_id;
  update public.profiles set photo_object_path=v_media.object_path where id=p_user_id;
  return jsonb_build_object('saved',true,'hasPhoto',true);
end; $$;
revoke all on function public.save_profile_photo(uuid,uuid) from public,anon,authenticated;
grant execute on function public.save_profile_photo(uuid,uuid) to service_role;

commit;
