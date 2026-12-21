begin;
-- Track credential changes independently of user-editable metadata or ordinary Auth updates.
create table public.password_credential_epochs (
 user_id uuid primary key references auth.users(id) on delete cascade,
 changed_at timestamptz not null default clock_timestamp()
);
alter table public.password_credential_epochs enable row level security;
revoke all on public.password_credential_epochs from public,anon,authenticated;
insert into public.password_credential_epochs(user_id) select id from auth.users;
create function app_private.track_password_epoch() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if TG_OP='INSERT' or new.encrypted_password is distinct from old.encrypted_password then
 insert into public.password_credential_epochs(user_id,changed_at) values(new.id,clock_timestamp())
 on conflict(user_id) do update set changed_at=excluded.changed_at;
 end if;
 return new;
end; $$;
revoke all on function app_private.track_password_epoch() from public,anon,authenticated;
create trigger signal_password_epoch after insert or update of encrypted_password on auth.users
for each row execute function app_private.track_password_epoch();
-- Remember opaque installation secrets, never fingerprints or client supplied trust flags.
create table public.trusted_email_devices (
 user_id uuid not null references auth.users(id) on delete cascade,
 device_hash text not null check(device_hash ~ '^[a-f0-9]{64}$'),
 credential_hash text not null, expires_at timestamptz not null,
 primary key(user_id,device_hash)
);
create table public.verified_app_sessions (
 session_id uuid primary key references auth.sessions(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 credential_hash text not null, expires_at timestamptz not null
);
create table public.used_email_proofs (
 session_id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade,
 used_at timestamptz not null default now()
);
alter table public.trusted_email_devices enable row level security;
alter table public.verified_app_sessions enable row level security;
alter table public.used_email_proofs enable row level security;
revoke all on public.trusted_email_devices,public.verified_app_sessions,public.used_email_proofs from public,anon,authenticated;
-- Keep basic Auth checks separate: a password-only session needs to request its email challenge.
alter function public.get_api_access(uuid,uuid) rename to get_basic_session_access;
create function public.get_api_access(p_user_id uuid,p_session_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_access jsonb;
begin
 v_access:=public.get_basic_session_access(p_user_id,p_session_id);
 if not coalesce((v_access->>'active')::boolean,false) then return v_access; end if;
 if not exists(select 1 from public.verified_app_sessions v join auth.users u on u.id=v.user_id
 where v.user_id=p_user_id and v.session_id=p_session_id and v.expires_at>now()
 and v.credential_hash=encode(extensions.digest(u.encrypted_password,'sha256'),'hex')) then
 return jsonb_build_object('active',false,'reason','device_verification'); end if;
 return v_access;
end; $$;
revoke all on function public.get_api_access(uuid,uuid) from public,anon,authenticated;
grant execute on function public.get_api_access(uuid,uuid) to service_role;
-- Called only by the service role after exact JWT verification and fresh AMR checks.
create function public.authorize_email_device(p_user_id uuid,p_session_id uuid,p_device_hash text,p_proof_session uuid default null,p_password_at bigint default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_hash text; v_access jsonb;
begin
 v_access:=public.get_basic_session_access(p_user_id,p_session_id);
 if not coalesce((v_access->>'active')::boolean,false) then raise insufficient_privilege; end if;
 if p_device_hash !~ '^[a-f0-9]{64}$' then raise invalid_parameter_value; end if;
 -- Serialise proof consumption and remembered-device updates per account.
 select encode(extensions.digest(encrypted_password,'sha256'),'hex') into v_hash from auth.users where id=p_user_id and encrypted_password is not null and encrypted_password<>'' for update;
 if v_hash is null then raise insufficient_privilege; end if;
 if p_password_at is null or not exists(select 1 from public.password_credential_epochs where user_id=p_user_id and p_password_at>=floor(extract(epoch from changed_at))) then raise insufficient_privilege; end if;
 delete from public.trusted_email_devices where user_id=p_user_id and (expires_at<=now() or credential_hash<>v_hash);
 delete from public.verified_app_sessions where user_id=p_user_id and (expires_at<=now() or credential_hash<>v_hash);
 delete from public.used_email_proofs where user_id=p_user_id and used_at<now()-interval '1 day';
 if not exists(select 1 from public.trusted_email_devices where user_id=p_user_id and device_hash=p_device_hash) then
  if p_proof_session is null then return jsonb_build_object('verified',false); end if;
  if p_proof_session=p_session_id or not coalesce((public.get_basic_session_access(p_user_id,p_proof_session)->>'active')::boolean,false) then raise insufficient_privilege; end if;
  insert into public.used_email_proofs(session_id,user_id) values(p_proof_session,p_user_id);
  -- Bound remembered installations without extending expiry on ordinary password logins.
  delete from public.trusted_email_devices where user_id=p_user_id and device_hash in
   (select device_hash from public.trusted_email_devices where user_id=p_user_id order by expires_at desc offset 19);
  insert into public.trusted_email_devices values(p_user_id,p_device_hash,v_hash,now()+interval '30 days');
 end if;
 insert into public.verified_app_sessions values(p_session_id,p_user_id,v_hash,now()+interval '30 days')
 on conflict(session_id) do update set credential_hash=excluded.credential_hash,expires_at=excluded.expires_at;
 return jsonb_build_object('verified',true);
end; $$;
revoke all on function public.authorize_email_device(uuid,uuid,text,uuid,bigint) from public,anon,authenticated;
grant execute on function public.authorize_email_device(uuid,uuid,text,uuid,bigint) to service_role;
-- Restrictive policies add the device gate to existing ownership policies; they never grant rows.
create schema if not exists app_private;
grant usage on schema app_private to authenticated;
create function app_private.has_verified_session() returns boolean language plpgsql stable security definer set search_path='' as $$
declare v_session uuid;
begin
 if auth.uid() is null then return false; end if;
 begin v_session:=nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id';
 exception when others then return false; end;
 return coalesce((public.get_api_access(auth.uid(),v_session)->>'active')::boolean,false);
end; $$;
revoke all on function app_private.has_verified_session() from public,anon,authenticated;
grant execute on function app_private.has_verified_session() to authenticated;
do $$ declare t record; begin
 for t in select tablename from pg_tables where schemaname='public' and rowsecurity loop
  execute format('create policy verified_device_required on public.%I as restrictive for all to authenticated using ((select app_private.has_verified_session())) with check ((select app_private.has_verified_session()))',t.tablename);
 end loop;
end; $$;
commit;
