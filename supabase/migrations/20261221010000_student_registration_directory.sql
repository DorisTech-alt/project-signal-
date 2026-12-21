begin;

create table public.institutions (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 160),
  institution_type text not null check (institution_type in ('university', 'polytechnic')),
  ownership text not null check (ownership in ('federal', 'state', 'private')),
  state_name text,
  city text,
  approval_status text not null default 'unverified'
    check (approval_status in ('approved', 'provisional', 'suspended', 'withdrawn', 'unverified')),
  status text not null default 'active' check (status in ('active', 'inactive')),
  source_url text,
  source_checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index institutions_name_type_unique
  on public.institutions (lower(name), institution_type);
create index institutions_directory_idx
  on public.institutions (institution_type, ownership, lower(name))
  where status = 'active' and approval_status = 'approved';
create trigger institutions_touch_updated_at
  before update on public.institutions
  for each row execute function public.touch_updated_at();

create table public.institution_campuses (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete restrict,
  name text not null check (char_length(btrim(name)) between 2 and 160),
  state_name text,
  city text,
  status text not null default 'active' check (status in ('active', 'inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index institution_campuses_name_unique
  on public.institution_campuses (institution_id, lower(name));
create index institution_campuses_directory_idx
  on public.institution_campuses (institution_id, lower(name)) where status = 'active';
create trigger institution_campuses_touch_updated_at
  before update on public.institution_campuses
  for each row execute function public.touch_updated_at();

alter table public.institutions enable row level security;
alter table public.institution_campuses enable row level security;
revoke all on public.institutions, public.institution_campuses from public, anon, authenticated;
grant select (id, name, institution_type, ownership, state_name, city, approval_status, source_url, source_checked_at)
  on public.institutions to anon, authenticated;
grant select (id, institution_id, name, state_name, city)
  on public.institution_campuses to anon, authenticated;
grant all on public.institutions, public.institution_campuses to service_role;

create policy institutions_public_directory on public.institutions
  for select to anon, authenticated
  using (status = 'active' and approval_status = 'approved');
create policy campuses_public_directory on public.institution_campuses
  for select to anon, authenticated
  using (
    status = 'active' and exists (
      select 1 from public.institutions i
      where i.id = institution_campuses.institution_id
        and i.status = 'active' and i.approval_status = 'approved'
    )
  );

alter table public.profiles
  add column account_type text not null default 'regular'
    check (account_type in ('regular', 'student'));
grant select (account_type) on public.profiles to authenticated;

create table public.student_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  institution_choice text not null check (institution_choice in ('listed', 'not_listed', 'none')),
  institution_id uuid references public.institutions(id) on delete set null,
  institution_name text check (institution_name is null or char_length(btrim(institution_name)) between 2 and 160),
  student_verification_status text not null default 'not_submitted'
    check (student_verification_status in ('not_submitted', 'pending', 'approved', 'changes_requested', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (institution_choice = 'listed' and institution_id is not null and institution_name is null)
    or (institution_choice = 'not_listed' and institution_id is null and institution_name is not null)
    or (institution_choice = 'none' and institution_id is null and institution_name is null)
  )
);
create trigger student_profiles_touch_updated_at
  before update on public.student_profiles
  for each row execute function public.touch_updated_at();
alter table public.student_profiles enable row level security;
revoke all on public.student_profiles from public, anon, authenticated;
grant select (user_id, institution_choice, institution_id, institution_name, student_verification_status, created_at, updated_at)
  on public.student_profiles to authenticated;
grant all on public.student_profiles to service_role;
create policy student_profiles_select_own on public.student_profiles
  for select to authenticated using (user_id = (select auth.uid()));

create policy verified_device_required on public.institutions
  as restrictive for all to authenticated
  using ((select app_private.has_verified_session()))
  with check ((select app_private.has_verified_session()));
create policy verified_device_required on public.institution_campuses
  as restrictive for all to authenticated
  using ((select app_private.has_verified_session()))
  with check ((select app_private.has_verified_session()));
create policy verified_device_required on public.student_profiles
  as restrictive for all to authenticated
  using ((select app_private.has_verified_session()))
  with check ((select app_private.has_verified_session()));

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_account_type text;
  v_institution_id uuid;
  v_institution_name text;
  v_institution_choice text;
begin
  v_account_type := case
    when new.raw_user_meta_data ->> 'account_type' = 'student' then 'student'
    else 'regular'
  end;
  insert into public.profiles (id, display_name, account_type)
  values (
    new.id,
    nullif(left(coalesce(new.raw_user_meta_data ->> 'display_name', ''), 80), ''),
    v_account_type
  )
  on conflict (id) do nothing;

  insert into public.user_roles (user_id, role)
  values (new.id, 'requester')
  on conflict do nothing;

  if v_account_type = 'student' then
    select i.id into v_institution_id
    from public.institutions i
    where i.id::text = new.raw_user_meta_data ->> 'institution_id'
      and i.status = 'active'
      and i.approval_status = 'approved';

    if v_institution_id is not null then
      v_institution_choice := 'listed';
    elsif new.raw_user_meta_data ->> 'institution_choice' = 'none' then
      v_institution_choice := 'none';
    elsif char_length(btrim(coalesce(new.raw_user_meta_data ->> 'institution_name', ''))) between 2 and 160 then
      v_institution_choice := 'not_listed';
      v_institution_name := btrim(new.raw_user_meta_data ->> 'institution_name');
    else
      v_institution_choice := 'none';
    end if;

    insert into public.student_profiles (user_id, institution_choice, institution_id, institution_name)
    values (new.id, v_institution_choice, v_institution_id, v_institution_name);
  end if;
  return new;
end;
$$;
revoke all on function public.handle_new_auth_user() from public, anon, authenticated;

commit;
