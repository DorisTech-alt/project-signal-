-- Run only in the owner-controlled Supabase SQL editor after confirming your email.
-- This does not create an account, send an email or set a password.
begin;
do $$
declare owner_email text := 'wunmiade69@gmail.com'; owner_id uuid; matches integer;
begin
 if owner_email='REPLACE_WITH_VERIFIED_EMAIL' then raise exception 'Replace the owner email placeholder before running this script';end if;
 select count(*) into matches from auth.users where lower(email)=lower(btrim(owner_email)) and email_confirmed_at is not null and deleted_at is null;
 if matches<>1 then raise exception 'Exactly one confirmed account must match the owner email';end if;
 select id into owner_id from auth.users where lower(email)=lower(btrim(owner_email)) and email_confirmed_at is not null and deleted_at is null;
 insert into public.user_roles(user_id,role) values(owner_id,'admin') on conflict do nothing;
 insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata) values(owner_id,'initial_admin_provisioned','user',owner_id,jsonb_build_object('method','owner_sql_editor'));
end $$;
commit;
