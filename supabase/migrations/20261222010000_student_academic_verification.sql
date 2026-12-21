begin;

create table public.student_verifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  date_of_birth date,
  course text not null check (char_length(btrim(course)) between 2 and 160),
  academic_level text not null check (academic_level in ('certificate','diploma','undergraduate','postgraduate','other')),
  campus_name text check (campus_name is null or char_length(btrim(campus_name)) between 2 and 160),
  guardian_consent_at timestamptz,
  consent_version text not null default 'student-academic-2026-01',
  status text not null default 'draft'
    check (status in ('draft','submitted','under_review','changes_requested','approved','rejected','withdrawn','expired')),
  submitted_at timestamptz,
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id),
  decision_reason text,
  retain_until timestamptz not null default now() + interval '7 days',
  created_at timestamptz not null default now(),
  unique (user_id)
);

create table public.student_verification_documents (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.student_verifications(id) on delete cascade,
  kind text not null check (kind in ('student_id','school_evidence','portrait')),
  object_path text not null unique,
  mime_type text not null check (mime_type in ('image/jpeg','image/png','image/webp')),
  size_bytes integer not null check (size_bytes between 1 and 4194304),
  active boolean not null default true,
  received_at timestamptz,
  purged_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index student_verification_current_kind
  on public.student_verification_documents(application_id,kind) where active;

alter table public.student_verifications enable row level security;
alter table public.student_verification_documents enable row level security;
revoke all on public.student_verifications, public.student_verification_documents
  from public, anon, authenticated;
grant all on public.student_verifications, public.student_verification_documents to service_role;

create policy verified_device_required on public.student_verifications
  as restrictive for all to authenticated
  using ((select app_private.has_verified_session()))
  with check ((select app_private.has_verified_session()));
create policy verified_device_required on public.student_verification_documents
  as restrictive for all to authenticated
  using ((select app_private.has_verified_session()))
  with check ((select app_private.has_verified_session()));

create function public.start_student_verification(
  p_user_id uuid,
  p_dob date,
  p_course text,
  p_level text,
  p_campus text,
  p_consent boolean
) returns uuid
language plpgsql
security definer
set search_path=''
as $$
declare v_id uuid; v_account_type text; v_minor boolean;
begin
  select account_type into v_account_type from public.profiles where id=p_user_id;
  if v_account_type is distinct from 'student' then
    raise exception 'student_account_required' using errcode='42501';
  end if;
  if p_dob is null or p_dob < current_date-interval '120 years' or p_dob > current_date then
    raise exception 'valid_dob_required' using errcode='22023';
  end if;
  v_minor := p_dob > current_date-interval '18 years';
  if v_minor and p_consent is distinct from true then
    raise exception 'guardian_consent_required' using errcode='22023';
  end if;
  insert into public.student_verifications(
    user_id,date_of_birth,course,academic_level,campus_name,
    guardian_consent_at
  ) values (
    p_user_id,p_dob,btrim(p_course),p_level,nullif(btrim(coalesce(p_campus,'')),''),
    case when v_minor then now() else null end
  )
  on conflict (user_id) do update set
    date_of_birth=excluded.date_of_birth,
    course=excluded.course,
    academic_level=excluded.academic_level,
    campus_name=excluded.campus_name,
    guardian_consent_at=excluded.guardian_consent_at,
    status='draft',
    submitted_at=null,
    reviewed_at=null,
    reviewed_by=null,
    decision_reason=null,
    retain_until=now()+interval '7 days'
  where public.student_verifications.status in ('draft','changes_requested','rejected','withdrawn','expired')
  returning id into v_id;
  if v_id is null then raise exception 'student_verification_already_active' using errcode='P0001'; end if;
  insert into public.audit_events(actor_user_id,action,target_type,target_id)
  values(p_user_id,'student_verification_started','student_verification',v_id);
  update public.student_profiles
  set student_verification_status='not_submitted'
  where user_id=p_user_id;
  return v_id;
end;
$$;

create function public.reserve_student_verification_document(
  p_user_id uuid,p_application_id uuid,p_kind text,p_mime text,p_size integer
) returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare a public.student_verifications%rowtype; v_id uuid:=gen_random_uuid(); v_path text;
begin
  select * into a from public.student_verifications where id=p_application_id and user_id=p_user_id for update;
  if not found or a.status<> 'draft' or a.retain_until<=now() then
    raise exception 'student_verification_draft_required' using errcode='42501';
  end if;
  if p_kind not in ('student_id','school_evidence','portrait') then
    raise exception 'student_document_kind_invalid' using errcode='22023';
  end if;
  update public.student_verification_documents set active=false
  where application_id=a.id and kind=p_kind and active;
  v_path := p_user_id::text||'/student/'||a.id::text||'/'||v_id::text||
    case p_mime when 'image/jpeg' then '.jpg' when 'image/png' then '.png' else '.webp' end;
  insert into public.student_verification_documents(
    id,application_id,kind,object_path,mime_type,size_bytes
  ) values(v_id,a.id,p_kind,v_path,p_mime,p_size);
  return jsonb_build_object('id',v_id,'path',v_path);
end;
$$;

create function public.complete_student_verification_document(
  p_user_id uuid,p_document_id uuid
) returns void
language plpgsql
security definer
set search_path=''
as $$
declare a public.student_verifications%rowtype;
begin
  select v.* into a
  from public.student_verifications v
  join public.student_verification_documents d on d.application_id=v.id
  where v.user_id=p_user_id and d.id=p_document_id
  for update of v;
  if not found or a.status<> 'draft' or a.retain_until<=now() then
    raise exception 'student_verification_draft_required' using errcode='42501';
  end if;
  update public.student_verification_documents
  set received_at=now() where id=p_document_id and active and purged_at is null;
  if not found then raise exception 'active_student_document_required' using errcode='42501'; end if;
end;
$$;

create function public.submit_student_verification(p_user_id uuid,p_application_id uuid)
returns void
language plpgsql
security definer
set search_path=''
as $$
declare a public.student_verifications%rowtype; n integer;
begin
  select * into a
  from public.student_verifications
  where id=p_application_id and user_id=p_user_id
  for update;
  if not found or a.status<> 'draft' or a.retain_until<=now() then
    raise exception 'student_verification_draft_required' using errcode='42501';
  end if;
  select count(*) into n
  from public.student_verification_documents
  where application_id=a.id and active and received_at is not null and purged_at is null;
  if n<>3 then raise exception 'student_verification_documents_missing' using errcode='22023'; end if;
  update public.student_verifications
  set status='submitted',submitted_at=now(),retain_until=now()+interval '30 days'
  where id=a.id;
  update public.student_profiles set student_verification_status='pending'
  where user_id=p_user_id;
  insert into public.audit_events(actor_user_id,action,target_type,target_id)
  values(p_user_id,'student_verification_submitted','student_verification',a.id);
end;
$$;

create function public.withdraw_student_verification(p_user_id uuid,p_application_id uuid)
returns void
language plpgsql
security definer
set search_path=''
as $$
declare a public.student_verifications%rowtype;
begin
  select * into a
  from public.student_verifications
  where id=p_application_id and user_id=p_user_id
  for update;
  if not found or a.status not in ('draft','submitted','under_review','approved') then
    raise exception 'student_verification_not_withdrawable' using errcode='42501';
  end if;
  update public.student_verifications
  set status='withdrawn',retain_until=now()
  where id=a.id;
  update public.student_profiles
  set student_verification_status='rejected'
  where user_id=p_user_id;
  insert into public.audit_events(actor_user_id,action,target_type,target_id)
  values(p_user_id,'student_verification_withdrawn','student_verification',a.id);
end;
$$;

create function public.review_student_verification(
  p_actor_id uuid,p_application_id uuid,p_decision text,p_reason text,p_reference text
) returns void
language plpgsql
security definer
set search_path=''
as $$
declare a public.student_verifications%rowtype;
begin
  if not (
    public.service_user_has_role(p_actor_id,'admin')
    or public.service_user_has_role(p_actor_id,'support')
  ) then raise exception 'student_reviewer_required' using errcode='42501'; end if;
  select * into a from public.student_verifications where id=p_application_id for update;
  if not found or a.user_id=p_actor_id then
    raise exception 'independent_student_reviewer_required' using errcode='42501';
  end if;
  if a.status not in ('submitted','under_review','approved') then
    raise exception 'student_verification_not_reviewable' using errcode='P0001';
  end if;
  if p_decision not in ('under_review','changes_requested','approved','rejected')
     or char_length(btrim(coalesce(p_reason,''))) not between 10 and 1000 then
    raise exception 'student_decision_reason_required' using errcode='22023';
  end if;
  if p_decision='approved' and char_length(btrim(coalesce(p_reference,''))) not between 8 and 240 then
    raise exception 'student_independent_reference_required' using errcode='22023';
  end if;
  update public.student_verifications
  set status=p_decision,reviewed_at=now(),reviewed_by=p_actor_id,
      decision_reason=btrim(p_reason)
  where id=a.id;
  update public.student_profiles
  set student_verification_status=case
    when p_decision='approved' then 'approved'
    when p_decision='changes_requested' then 'changes_requested'
    when p_decision='rejected' then 'rejected'
    else 'pending'
  end
  where user_id=a.user_id;
  insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata)
  values(p_actor_id,'student_verification_reviewed','student_verification',a.id,
         jsonb_build_object('decision',p_decision,'reference',p_reference));
end;
$$;

revoke all on function public.start_student_verification(uuid,date,text,text,text,boolean) from public,anon,authenticated;
revoke all on function public.reserve_student_verification_document(uuid,uuid,text,text,integer) from public,anon,authenticated;
revoke all on function public.complete_student_verification_document(uuid,uuid) from public,anon,authenticated;
revoke all on function public.submit_student_verification(uuid,uuid) from public,anon,authenticated;
revoke all on function public.withdraw_student_verification(uuid,uuid) from public,anon,authenticated;
revoke all on function public.review_student_verification(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.start_student_verification(uuid,date,text,text,text,boolean) to service_role;
grant execute on function public.reserve_student_verification_document(uuid,uuid,text,text,integer) to service_role;
grant execute on function public.complete_student_verification_document(uuid,uuid) to service_role;
grant execute on function public.submit_student_verification(uuid,uuid) to service_role;
grant execute on function public.withdraw_student_verification(uuid,uuid) to service_role;
grant execute on function public.review_student_verification(uuid,uuid,text,text,text) to service_role;

create function app_private.queue_student_verification_delete()
returns trigger language plpgsql security definer set search_path=''
as $$begin
  insert into public.kyc_object_cleanup(object_path,not_before)
  values(old.object_path,greatest(now(),old.created_at+interval '130 minutes'))
  on conflict do nothing;
  return old;
end;$$;
create trigger queue_student_verification_delete
after delete on public.student_verification_documents
for each row execute function app_private.queue_student_verification_delete();
revoke all on function app_private.queue_student_verification_delete() from public,anon,authenticated;

create function public.student_verification_cleanup_candidates()
returns table(id uuid,object_path text)
language sql stable security definer set search_path=''
as $$
  select d.id,d.object_path
  from public.student_verification_documents d
  join public.student_verifications v on v.id=d.application_id
  where d.purged_at is null
    and d.created_at<now()-interval '130 minutes'
    and (not d.active or v.retain_until<=now())
  order by d.created_at limit 100;
$$;
revoke all on function public.student_verification_cleanup_candidates() from public,anon,authenticated;
grant execute on function public.student_verification_cleanup_candidates() to service_role;

commit;
