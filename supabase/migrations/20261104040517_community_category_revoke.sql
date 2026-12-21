begin;
-- Forward fix for deployments that already recorded professional_communities.
-- A verification can remain approved while its category changes from artisan/trader;
-- that must revoke existing occupation-verified memberships immediately.
create or replace function app_private.revoke_trade_community_access_after_kyc_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_still_verified boolean;
begin
  if old.status='approved' and (new.status<>'approved' or new.category not in ('artisan','trader')) then
    select exists(select 1 from public.kyc_applications k where k.user_id=new.user_id
      and k.status='approved' and k.category in ('artisan','trader')) into v_still_verified;
    if not v_still_verified then
      update public.community_memberships m set status='removed'
        from public.communities c where c.id=m.community_id and c.access_type='occupation_verified'
          and m.user_id=new.user_id and m.status in ('active','muted');
      update public.community_occupation_requests set status='revoked',review_reason='Trade verification is no longer active.',reviewed_by=coalesce(new.reviewed_by,new.user_id),reviewed_at=now()
        where user_id=new.user_id and status='approved';
      insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata)
        values(coalesce(new.reviewed_by,new.user_id),'community_trade_access_revoked','user',new.user_id,
          jsonb_build_object('kyc_application_id',new.id));
    end if;
  end if;
  return new;
end; $$;
revoke all on function app_private.revoke_trade_community_access_after_kyc_change() from public,anon,authenticated;
drop trigger if exists revoke_trade_community_access_after_kyc_change on public.kyc_applications;
create trigger revoke_trade_community_access_after_kyc_change after update of status, category on public.kyc_applications
  for each row execute function app_private.revoke_trade_community_access_after_kyc_change();
commit;
