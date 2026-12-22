-- Add a unique, editable public username without exposing private account fields.
begin;

alter table public.profiles add column if not exists username text;

update public.profiles
set username = 'member_' || right(replace(id::text, '-', ''), 16)
where username is null;

alter table public.profiles alter column username set not null;
alter table public.profiles drop constraint if exists profiles_username_format_check;
alter table public.profiles add constraint profiles_username_format_check
  check (username ~ '^[a-z0-9][a-z0-9_]{2,23}$');

create unique index if not exists profiles_username_lower_unique
  on public.profiles (lower(username));

-- Browser clients may read usernames and update only their own username through existing RLS.
grant select (username) on public.profiles to authenticated;
grant update (username) on public.profiles to authenticated;

-- New accounts receive a collision-resistant default handle until they choose their own.
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $username_trigger$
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

  insert into public.profiles (id, display_name, account_type, username)
  values (
    new.id,
    nullif(left(coalesce(new.raw_user_meta_data ->> 'display_name', ''), 80), ''),
    v_account_type,
    'member_' || right(replace(new.id::text, '-', ''), 16)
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
$username_trigger$;
revoke all on function public.handle_new_auth_user() from public, anon, authenticated;

commit;
