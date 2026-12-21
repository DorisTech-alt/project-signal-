begin;
create or replace function public.get_api_access(p_user_id uuid,p_session_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_roles jsonb;
begin
 if not exists(select 1 from auth.sessions s join auth.users u on u.id=s.user_id
  where s.id=p_session_id and s.user_id=p_user_id and (s.not_after is null or s.not_after>now())
  and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()) and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)) then
  return jsonb_build_object('active',false,'reason','session');
 end if;
 if exists(select 1 from public.account_restrictions where user_id=p_user_id and suspended) then
  return jsonb_build_object('active',false,'reason','suspended');
 end if;
 select coalesce(jsonb_agg(role),'[]') into v_roles from public.user_roles where user_id=p_user_id;
 return jsonb_build_object('active',true,'roles',v_roles,'aal',case when exists(select 1 from auth.sessions s join auth.mfa_factors f on f.id=s.factor_id and f.user_id=s.user_id where s.id=p_session_id and s.user_id=p_user_id and s.aal::text='aal2' and f.status::text='verified') then 'aal2' else 'aal1' end);
end; $$;
revoke all on function public.get_api_access(uuid,uuid) from public,anon,authenticated;
grant execute on function public.get_api_access(uuid,uuid) to service_role;


commit;
