begin;

-- Profile avatar: private Storage bucket, user-folder policies and a server-side
-- avatar binding. avatar_url stores the private object path, never a public URL,
-- and browser roles receive no column or function access to it.
alter table public.profiles
  add column if not exists avatar_url text check (avatar_url is null or avatar_url ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/[A-Za-z0-9][A-Za-z0-9._-]{0,127}$');

-- Private profile details now include the avatar path and the server-side badge.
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
    'avatarUrl',v.avatar_url,
    'hasPhoto',v.photo_object_path is not null or v.avatar_url is not null,
    'earlySupporter',exists(select 1 from public.profile_badges b where b.user_id=p_user_id and b.badge_key='early_supporter')
  );
end; $$;
revoke all on function public.get_profile_details(uuid) from public,anon,authenticated;
grant execute on function public.get_profile_details(uuid) to service_role;

-- Expanded profile save additionally accepts the display name and an already
-- uploaded avatar object path. It replaces the legacy twelve-argument definition
-- below; both arguments are optional so existing callers keep working.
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
  p_longitude double precision,
  p_display_name text default null,
  p_avatar_object_path text default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_username text:=nullif(btrim(coalesce(p_username,'')),'');
        v_bio text:=nullif(btrim(coalesce(p_bio,'')),'');
        v_school text:=nullif(btrim(coalesce(p_school_attended,'')),'');
        v_city text:=nullif(btrim(coalesce(p_city,'')),'');
        v_state text:=nullif(btrim(coalesce(p_state_name,'')),'');
        v_country text:=coalesce(nullif(btrim(coalesce(p_country,'')),''),'Nigeria');
        v_visibility jsonb:=coalesce(p_visibility,'{}'::jsonb);
        v_display text:=nullif(btrim(coalesce(p_display_name,'')),'');
        v_avatar text:=nullif(btrim(coalesce(p_avatar_object_path,'')),'');
begin
  if p_user_id is null then raise exception 'profile_unavailable' using errcode='42501'; end if;
  if v_display is not null and char_length(v_display)>80 then
    raise exception 'invalid_display_name' using errcode='22023';
  end if;
  if v_avatar is not null then
    if v_avatar !~ ('^'||p_user_id::text||'/[A-Za-z0-9][A-Za-z0-9._-]{0,127}$') then
      raise exception 'invalid_avatar' using errcode='22023';
    end if;
    if to_regclass('storage.objects') is not null then
      if not exists (
        select 1 from storage.objects o
        where o.bucket_id='profile-photos' and o.name=v_avatar and o.owner_id=p_user_id::text
      ) then raise exception 'profile_photo_unavailable' using errcode='42501'; end if;
    end if;
  end if;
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
  set display_name=coalesce(v_display,display_name),
      username=v_username,bio=v_bio,school_attended=v_school,
      relationship_status=p_relationship_status,city=v_city,state_name=v_state,
      country=v_country,visibility=v_visibility,
      avatar_url=coalesce(v_avatar,avatar_url),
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
      jsonb_build_object('location_permission',coalesce(p_location_permission,false),'display_name_saved',v_display is not null));
  return public.get_profile_details(p_user_id);
end; $$;
revoke all on function public.save_profile_details(uuid,text,text,text,text,text,text,text,jsonb,boolean,double precision,double precision,text,text) from public,anon,authenticated;
grant execute on function public.save_profile_details(uuid,text,text,text,text,text,text,text,jsonb,boolean,double precision,double precision,text,text) to service_role;

-- Remove the legacy twelve-argument overload so browser and service calls always
-- resolve to the single validated definition above.
drop function if exists public.save_profile_details(uuid,text,text,text,text,text,text,text,jsonb,boolean,double precision,double precision);

-- Bind an uploaded avatar object. The path must live in the caller's own folder
-- and the object must exist in the private profile-photos bucket.
create or replace function public.save_profile_avatar(p_user_id uuid,p_avatar_path text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_path text:=btrim(coalesce(p_avatar_path,''));
begin
  if p_user_id is null then raise exception 'profile_unavailable' using errcode='42501'; end if;
  if v_path !~ ('^'||p_user_id::text||'/[A-Za-z0-9][A-Za-z0-9._-]{0,127}$') then
    raise exception 'invalid_avatar' using errcode='22023';
  end if;
  if to_regclass('storage.objects') is not null then
    if not exists (
      select 1 from storage.objects o
      where o.bucket_id='profile-photos' and o.name=v_path and o.owner_id=p_user_id::text
    ) then raise exception 'profile_photo_unavailable' using errcode='42501'; end if;
  end if;
  update public.profiles set avatar_url=v_path where id=p_user_id;
  insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata)
    values(p_user_id,'profile_avatar_saved','profile',p_user_id,jsonb_build_object('object_path',v_path));
  return jsonb_build_object('saved',true,'hasPhoto',true);
end; $$;
revoke all on function public.save_profile_avatar(uuid,text) from public,anon,authenticated;
grant execute on function public.save_profile_avatar(uuid,text) to service_role;

-- Supabase Storage setup is skipped by embedded Postgres tests.
do $avatar_storage$
begin
  if to_regclass('storage.objects') is null then return; end if;
  insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
    values('profile-photos','profile-photos',false,2097152,array['image/jpeg','image/png','image/webp'])
    on conflict(id) do update set public=false,file_size_limit=2097152,allowed_mime_types=excluded.allowed_mime_types;
  execute 'drop policy if exists "Profile owners can upload own photos" on storage.objects';
  execute 'create policy "Profile owners can upload own photos" on storage.objects for insert to authenticated with check (bucket_id = ''profile-photos'' and (storage.foldername(name))[1] = auth.jwt()->>''sub'')';
  execute 'drop policy if exists "Profile owners can read own photos" on storage.objects';
  execute 'create policy "Profile owners can read own photos" on storage.objects for select to authenticated using (bucket_id = ''profile-photos'' and (storage.foldername(name))[1] = auth.jwt()->>''sub'')';
end;
$avatar_storage$;

commit;