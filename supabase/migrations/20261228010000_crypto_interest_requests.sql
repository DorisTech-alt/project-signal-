-- Crypto Earn notification interest requests. Signed-in members register once
-- through the authenticated product API; the table and RPCs stay unavailable
-- to browser roles and duplicate requests are ignored.
begin;

create table public.crypto_interest_requests (
  user_id uuid primary key references auth.users(id) on delete cascade,
  status text not null default 'registered' check (status in ('registered','notified')),
  created_at timestamptz not null default now()
);
create index crypto_interest_requests_created_idx on public.crypto_interest_requests(created_at desc);

alter table public.crypto_interest_requests enable row level security;

create policy verified_device_required on public.crypto_interest_requests as restrictive
  for all to authenticated using ((select app_private.has_verified_session()))
  with check ((select app_private.has_verified_session()));

revoke all on public.crypto_interest_requests from public,anon,authenticated;
grant all on public.crypto_interest_requests to service_role;

create function public.register_crypto_interest(p_user_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_row public.crypto_interest_requests%rowtype;
begin
  if p_user_id is null then
    raise exception 'sign_in_required' using errcode='42501';
  end if;
  if not exists(select 1 from auth.users u where u.id=p_user_id) then
    raise exception 'account_unavailable' using errcode='P0002';
  end if;

  insert into public.crypto_interest_requests(user_id,status,created_at)
  values(p_user_id,'registered',now())
  on conflict(user_id) do nothing
  returning * into v_row;

  if v_row.user_id is null then
    select * into v_row from public.crypto_interest_requests where user_id=p_user_id;
  else
    insert into public.audit_events(actor_user_id,action,target_type,target_id)
      values(p_user_id,'crypto_interest_registered','crypto_interest_request',p_user_id);
  end if;

  return jsonb_build_object('registered',true,'status',v_row.status,'created_at',v_row.created_at);
end; $$;
revoke all on function public.register_crypto_interest(uuid) from public,anon,authenticated;
grant execute on function public.register_crypto_interest(uuid) to service_role;

create function public.get_crypto_interest_status(p_user_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_row public.crypto_interest_requests%rowtype;
begin
  if p_user_id is null then
    raise exception 'sign_in_required' using errcode='42501';
  end if;
  select * into v_row from public.crypto_interest_requests where user_id=p_user_id;
  if not found then
    return jsonb_build_object('registered',false,'status',null,'created_at',null);
  end if;
  return jsonb_build_object('registered',true,'status',v_row.status,'created_at',v_row.created_at);
end; $$;
revoke all on function public.get_crypto_interest_status(uuid) from public,anon,authenticated;
grant execute on function public.get_crypto_interest_status(uuid) to service_role;

commit;
