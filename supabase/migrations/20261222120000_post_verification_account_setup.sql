begin;

alter table public.profiles
  add column account_setup_completed boolean not null default true;
grant select (account_setup_completed) on public.profiles to authenticated;

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- User metadata is editable by the client; it cannot decide account classification.
  insert into public.profiles (id, display_name, account_type, account_setup_completed)
  values (
    new.id,
    nullif(left(coalesce(new.raw_user_meta_data ->> 'display_name', ''), 80), ''),
    'regular',
    false
  )
  on conflict (id) do nothing;

  insert into public.user_roles (user_id, role)
  values (new.id, 'requester')
  on conflict do nothing;
  return new;
end;
$$;
revoke all on function public.handle_new_auth_user() from public, anon, authenticated;

create function public.complete_account_setup(
  p_account_type text,
  p_institution_id uuid default null,
  p_institution_name text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_setup_completed boolean;
  v_institution_choice text;
  v_institution_name text;
begin
  if v_user_id is null then
    raise exception 'account_session_required' using errcode = '42501';
  end if;
  if not app_private.has_verified_session() then
    raise exception 'verified_device_required' using errcode = '42501';
  end if;
  if not exists (
    select 1 from auth.users
    where id = v_user_id
      and email_confirmed_at is not null
      and deleted_at is null
      and (banned_until is null or banned_until <= now())
  ) then
    raise exception 'verified_email_required' using errcode = '42501';
  end if;
  if p_account_type is null or p_account_type not in ('regular', 'student') then
    raise exception 'account_type_invalid' using errcode = '22023';
  end if;

  select account_setup_completed
  into v_setup_completed
  from public.profiles
  where id = v_user_id
  for update;

  if not found then
    raise exception 'account_profile_required' using errcode = 'P0001';
  end if;
  if v_setup_completed then
    raise exception 'account_setup_already_completed' using errcode = 'P0001';
  end if;

  if p_account_type = 'regular' then
    if p_institution_id is not null or nullif(btrim(coalesce(p_institution_name, '')), '') is not null then
      raise exception 'regular_account_has_no_institution' using errcode = '22023';
    end if;

    update public.profiles
    set account_type = 'regular', account_setup_completed = true
    where id = v_user_id and account_setup_completed = false;
    delete from public.student_profiles where user_id = v_user_id;
    return;
  end if;

  if p_institution_id is not null then
    if nullif(btrim(coalesce(p_institution_name, '')), '') is not null then
      raise exception 'choose_one_institution_value' using errcode = '22023';
    end if;
    perform 1
    from public.institutions
    where id = p_institution_id
      and status = 'active'
      and approval_status = 'approved';
    if not found then
      raise exception 'institution_not_approved' using errcode = '22023';
    end if;
    v_institution_choice := 'listed';
    v_institution_name := null;
  elsif nullif(btrim(coalesce(p_institution_name, '')), '') is null then
    v_institution_choice := 'none';
    v_institution_name := null;
  else
    v_institution_name := btrim(p_institution_name);
    if char_length(v_institution_name) not between 2 and 160 then
      raise exception 'institution_name_invalid' using errcode = '22023';
    end if;
    v_institution_choice := 'not_listed';
  end if;

  update public.profiles
  set account_type = 'student', account_setup_completed = true
  where id = v_user_id and account_setup_completed = false;

  insert into public.student_profiles (
    user_id, institution_choice, institution_id, institution_name
  )
  values (
    v_user_id, v_institution_choice, p_institution_id, v_institution_name
  )
  on conflict (user_id) do update
  set institution_choice = excluded.institution_choice,
      institution_id = excluded.institution_id,
      institution_name = excluded.institution_name;
end;
$$;

revoke all on function public.complete_account_setup(text, uuid, text) from public, anon;
grant execute on function public.complete_account_setup(text, uuid, text) to authenticated;

commit;
