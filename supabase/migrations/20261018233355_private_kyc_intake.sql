-- All document tables are server-only. No browser grants or policies.
create table public.kyc_applications (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 full_name text not null check(char_length(btrim(full_name)) between 2 and 120), date_of_birth date,
 category text not null check(category in ('individual','artisan','trader')), occupation text not null check(char_length(occupation) between 2 and 120),
 state_claim text not null check(state_claim in ('origin','residence')), state_name text not null check(char_length(state_name) between 2 and 40), lga text not null check(char_length(btrim(lga)) between 2 and 100),
 status text not null default 'draft' check(status in ('draft','submitted','under_review','changes_requested','approved','rejected','withdrawn','expired')),
 consent_version text not null default 'kyc-2026-01' check(consent_version='kyc-2026-01'), consented_at timestamptz not null default now(),
 submitted_at timestamptz, reviewed_at timestamptz, reviewed_by uuid references auth.users(id), decision_reason text,
 identity_reference text, state_reference text, business_reference text,
 retain_until timestamptz not null default now()+interval '7 days', created_at timestamptz not null default now()
);
create unique index kyc_one_open on public.kyc_applications(user_id) where status in ('draft','submitted','under_review','approved');
create index kyc_user_history on public.kyc_applications(user_id,created_at desc);
create index kyc_staff_queue on public.kyc_applications(status,submitted_at) where status in ('submitted','under_review');
create index kyc_reviewer_idx on public.kyc_applications(reviewed_by);
create table public.kyc_documents (
 id uuid primary key default gen_random_uuid(), application_id uuid not null references public.kyc_applications(id) on delete cascade,
 kind text not null check(kind in ('portrait','nin_evidence','state_evidence','business_evidence','work_sample')),
 object_path text not null unique, mime_type text not null check(mime_type in ('image/jpeg','image/png','image/webp')),
 size_bytes integer not null check(size_bytes between 1 and 4194304), active boolean not null default true,
 received_at timestamptz, purged_at timestamptz, created_at timestamptz not null default now()
);
create unique index kyc_current_kind on public.kyc_documents(application_id,kind) where active;
create index kyc_document_cleanup on public.kyc_documents(purged_at,application_id);
alter table public.kyc_applications enable row level security;
alter table public.kyc_documents enable row level security;
revoke all on public.kyc_applications,public.kyc_documents from public,anon,authenticated;
grant all on public.kyc_applications,public.kyc_documents to service_role;

create function public.start_kyc(p_user_id uuid,p_name text,p_dob date,p_category text,p_occupation text,p_claim text,p_state text,p_lga text,p_consent boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid;
begin
 perform 1 from auth.users where id=p_user_id and email_confirmed_at is not null and deleted_at is null for update;
 if not found then raise exception 'confirmed_user_required' using errcode='42501';end if;
 if p_consent is distinct from true or p_dob is null or p_dob>current_date-interval '18 years' or p_dob<current_date-interval '120 years' then raise exception 'adult_consent_required' using errcode='22023';end if;
 if (select count(*) from public.kyc_applications where user_id=p_user_id and created_at>now()-interval '1 day')>=3 then raise exception 'kyc_daily_limit' using errcode='P0001';end if;
 insert into public.kyc_applications(user_id,full_name,date_of_birth,category,occupation,state_claim,state_name,lga) values(p_user_id,btrim(p_name),p_dob,p_category,btrim(p_occupation),p_claim,p_state,btrim(p_lga)) returning id into v_id;
 insert into public.audit_events(actor_user_id,action,target_type,target_id) values(p_user_id,'kyc_started','kyc_application',v_id);
 return v_id;
end;$$;
create function public.reserve_kyc_document(p_user_id uuid,p_application_id uuid,p_kind text,p_mime text,p_size integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.kyc_applications%rowtype; v_id uuid:=gen_random_uuid(); v_path text;
begin
 select * into a from public.kyc_applications where id=p_application_id and user_id=p_user_id for update;
 if not found or a.status<>'draft' or a.retain_until<=now() then raise exception 'draft_required' using errcode='42501';end if;
 if p_kind in ('business_evidence','work_sample') and a.category='individual' then raise exception 'document_not_required' using errcode='22023';end if;
 if (select count(*) from public.kyc_documents where application_id=a.id)>=15 then raise exception 'document_upload_limit' using errcode='P0001';end if;
 update public.kyc_documents set active=false where application_id=a.id and kind=p_kind and active;
 v_path:=p_user_id::text||'/'||a.id::text||'/'||v_id::text||case p_mime when 'image/jpeg' then '.jpg' when 'image/png' then '.png' else '.webp' end;
 insert into public.kyc_documents(id,application_id,kind,object_path,mime_type,size_bytes) values(v_id,a.id,p_kind,v_path,p_mime,p_size);
 return jsonb_build_object('id',v_id,'path',v_path);
end;$$;
create function public.complete_kyc_document(p_user_id uuid,p_document_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare a public.kyc_applications%rowtype;
begin
 select k.* into a from public.kyc_applications k join public.kyc_documents d on d.application_id=k.id where d.id=p_document_id and k.user_id=p_user_id for update of k;
 if not found or a.status<>'draft' or a.retain_until<=now() then raise exception 'draft_required' using errcode='42501';end if;
 update public.kyc_documents set received_at=now() where id=p_document_id and active and purged_at is null;
 if not found then raise exception 'active_document_required' using errcode='42501';end if;
end;$$;
create function public.submit_kyc(p_user_id uuid,p_application_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare a public.kyc_applications%rowtype; n integer;
begin
 select * into a from public.kyc_applications where id=p_application_id and user_id=p_user_id for update;
 if not found or a.status<>'draft' or a.retain_until<=now() then raise exception 'draft_required' using errcode='42501';end if;
 select count(*) into n from public.kyc_documents where application_id=a.id and active and received_at is not null and purged_at is null;
 if n<>(case when a.category='individual' then 3 else 5 end) then raise exception 'required_documents_missing' using errcode='22023';end if;
 update public.kyc_applications set status='submitted',submitted_at=now(),retain_until=now()+interval '30 days' where id=a.id;
 insert into public.audit_events(actor_user_id,action,target_type,target_id) values(p_user_id,'kyc_submitted','kyc_application',a.id);
end;$$;
create function public.withdraw_kyc(p_user_id uuid,p_application_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare a public.kyc_applications%rowtype;
begin
 select * into a from public.kyc_applications where id=p_application_id and user_id=p_user_id for update;
 if not found or a.status not in ('draft','submitted','under_review','approved') then raise exception 'application_not_withdrawable' using errcode='42501';end if;
 update public.kyc_applications set status='withdrawn',retain_until=now() where id=a.id;
 if a.status='approved' then
  update public.profiles set adult_verified_at=null where id=p_user_id;
  update public.service_listings set status='suspended',reviewed_by=null,review_reason='Verification consent withdrawn',reviewed_at=now() where owner_id=p_user_id and status in ('pending','approved');
 end if;
 insert into public.audit_events(actor_user_id,action,target_type,target_id) values(p_user_id,'kyc_withdrawn','kyc_application',p_application_id);
end;$$;
create function public.review_kyc(p_actor_id uuid,p_application_id uuid,p_decision text,p_reason text,p_identity_ref text default null,p_state_ref text default null,p_business_ref text default null)
returns void language plpgsql security definer set search_path='' as $$
declare a public.kyc_applications%rowtype;
begin
 if not(public.service_user_has_role(p_actor_id,'admin') or public.service_user_has_role(p_actor_id,'support')) then raise exception 'identity_reviewer_required' using errcode='42501';end if;
 select * into a from public.kyc_applications where id=p_application_id for update;
 if not found or a.user_id=p_actor_id then raise exception 'independent_reviewer_required' using errcode='42501';end if;
 if a.status not in ('submitted','under_review','approved') then raise exception 'application_not_reviewable' using errcode='P0001';end if;
 if a.retain_until<=now() and a.status<>'approved' then raise exception 'documents_expired' using errcode='P0001';end if;
 if a.status='approved' and p_decision not in ('changes_requested','rejected') then raise exception 'already_approved' using errcode='P0001';end if;
 if p_decision not in ('under_review','changes_requested','approved','rejected') or char_length(btrim(coalesce(p_reason,''))) not between 10 and 1000 then raise exception 'decision_reason_required' using errcode='22023';end if;
 if p_decision='approved' then
  if char_length(btrim(coalesce(p_identity_ref,''))) not between 8 and 240 or char_length(btrim(coalesce(p_state_ref,''))) not between 8 and 240 or (a.category<>'individual' and char_length(btrim(coalesce(p_business_ref,''))) not between 8 and 240) then raise exception 'independent_verification_references_required' using errcode='22023';end if;
  if a.date_of_birth is null or a.date_of_birth>current_date-interval '18 years' then raise exception 'adult_required' using errcode='22023';end if;
 end if;
 update public.kyc_applications set status=p_decision,reviewed_at=now(),reviewed_by=p_actor_id,decision_reason=btrim(p_reason),identity_reference=p_identity_ref,state_reference=p_state_ref,business_reference=p_business_ref where id=a.id;
 if p_decision='approved' then update public.profiles set adult_verified_at=now() where id=a.user_id;
 elsif a.status='approved' then update public.profiles set adult_verified_at=null where id=a.user_id;update public.service_listings set status='suspended',reviewed_by=p_actor_id,review_reason='Verification revoked',reviewed_at=now() where owner_id=a.user_id and status in ('pending','approved');end if;
 insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata) values(p_actor_id,'kyc_reviewed','kyc_application',a.id,jsonb_build_object('decision',p_decision));
end;$$;
-- Gate financial requests and service publication against the recorded verification.
create function app_private.enforce_kyc_gate() returns trigger language plpgsql security definer set search_path='' as $$
declare u uuid;
begin
 if tg_table_name='service_listings' then
  u:=new.owner_id;
  if new.status not in ('pending','approved') then return new;end if;
  if not exists(select 1 from public.kyc_applications where user_id=u and status='approved' and category in ('artisan','trader')) then raise exception 'verified_business_required' using errcode='42501';end if;
 else
  if tg_op='UPDATE' and new.status not in ('approved','paid') then return new;end if;
  u:=new.user_id;
  if not exists(select 1 from public.kyc_applications where user_id=u and status='approved') then raise exception 'approved_identity_required' using errcode='42501';end if;
 end if;
 return new;
end;$$;
create trigger service_listing_kyc before insert or update of status,owner_id on public.service_listings for each row execute function app_private.enforce_kyc_gate();
create trigger payout_request_kyc before insert or update of status on public.payout_requests for each row execute function app_private.enforce_kyc_gate();
revoke all on function app_private.enforce_kyc_gate() from public,anon,authenticated;
-- Only service callers can invoke these transactional entry points.
do $$declare f record;begin
 for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('start_kyc','reserve_kyc_document','complete_kyc_document','submit_kyc','withdraw_kyc','review_kyc') loop
 execute format('revoke all on function %s from public,anon,authenticated',f.sig);
 execute format('grant execute on function %s to service_role',f.sig);
 end loop;
end;$$;

create table public.kyc_object_cleanup(object_path text primary key,not_before timestamptz not null);
alter table public.kyc_object_cleanup enable row level security;
revoke all on public.kyc_object_cleanup from public,anon,authenticated;
grant all on public.kyc_object_cleanup to service_role;
create function app_private.queue_kyc_object_delete() returns trigger language plpgsql security definer set search_path='' as $$begin
 insert into public.kyc_object_cleanup(object_path,not_before) values(old.object_path,greatest(now(),old.created_at+interval '130 minutes')) on conflict do nothing;return old;
end;$$;
create trigger queue_kyc_file_delete after delete on public.kyc_documents for each row execute function app_private.queue_kyc_object_delete();
revoke all on function app_private.queue_kyc_object_delete() from public,anon,authenticated;
create table app_private.kyc_maintenance(token_hash text primary key);
alter table app_private.kyc_maintenance enable row level security;
revoke all on app_private.kyc_maintenance from public,anon,authenticated;
grant select on app_private.kyc_maintenance to service_role;
create function public.authorize_kyc_maintenance(p_token text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from app_private.kyc_maintenance where token_hash=encode(sha256(convert_to(p_token,'UTF8')),'hex'));
$$;
revoke all on function public.authorize_kyc_maintenance(text) from public,anon,authenticated;
grant execute on function public.authorize_kyc_maintenance(text) to service_role;

create index kyc_retention_idx on public.kyc_applications(retain_until);
create function public.kyc_cleanup_candidates() returns table(id uuid,object_path text) language sql stable security definer set search_path='' as $$
 select d.id,d.object_path from public.kyc_documents d join public.kyc_applications a on a.id=d.application_id
 where d.purged_at is null and d.created_at<now()-interval '130 minutes' and (not d.active or a.retain_until<=now()) order by d.created_at limit 100;
$$;
revoke all on function public.kyc_cleanup_candidates() from public,anon,authenticated;
grant execute on function public.kyc_cleanup_candidates() to service_role;
