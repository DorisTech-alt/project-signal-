-- Add a unique, editable public username without exposing private account fields.
begin;

alter table public.profiles add column if not exists username text;

update public.profiles
set username = 'member_' || substr(replace(id::text, '-', ''), 1, 12)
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
as $$
begin
  insert into public.profiles (id, display_name, username)
  values (
    new.id,
    nullif(left(coalesce(new.raw_user_meta_data ->> 'display_name', ''), 80), ''),
    'member_' || substr(replace(new.id::text, '-', ''), 1, 12)
  )
  on conflict (id) do nothing;

  insert into public.user_roles (user_id, role)
  values (new.id, 'requester')
  on conflict do nothing;

  return new;
end;
$$;
revoke all on function public.handle_new_auth_user() from public, anon, authenticated;

commit;
