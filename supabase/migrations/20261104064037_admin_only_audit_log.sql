-- The global audit log contains cross-product actor, target, and metadata fields.
-- MFA is necessary for staff but does not make this broad data set appropriate
-- for moderators; reserve it for administrators.
create or replace function public.read_audit_events(p_actor_user_id uuid, p_limit integer default 50)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rows jsonb;
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 100));
begin
  if not public.service_user_has_role(p_actor_user_id, 'admin') then
    raise exception 'admin_role_required' using errcode = '42501';
  end if;
  insert into public.audit_events(actor_user_id, action, target_type, metadata)
    values (p_actor_user_id, 'audit_log_viewed', 'audit_events', jsonb_build_object('limit', v_limit));
  select coalesce(jsonb_agg(to_jsonb(e) order by e.created_at desc), '[]'::jsonb) into v_rows
  from (
    select id, actor_user_id, action, target_type, target_id, metadata, created_at
    from public.audit_events order by created_at desc limit v_limit
  ) e;
  return v_rows;
end;
$$;

revoke all on function public.read_audit_events(uuid, integer) from public, anon, authenticated;
grant execute on function public.read_audit_events(uuid, integer) to service_role;
