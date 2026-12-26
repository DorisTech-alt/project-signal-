begin;
alter table public.sponsor_profiles drop constraint sponsor_profiles_benefactor_type_check;
update public.sponsor_profiles set benefactor_type='Traditional Ruler (Oba/Palace)' where benefactor_type='Traditional Ruler';
alter table public.sponsor_profiles add constraint sponsor_profiles_benefactor_type_check
  check (benefactor_type in ('Company','Church','Mosque', 'Traditional Ruler (Oba/Palace)','Community Group','Individual','International'));

create or replace function public.save_sponsor_profile(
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
     or v_type not in ('Company','Church','Mosque','Traditional Ruler (Oba/Palace)','Community Group','Individual','International')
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
commit;
