begin;
create table public.kyc_submissions (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null unique references public.kyc_applications(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'draft'
    check (status in ('draft','pending','resubmission_requested','approved','rejected','expired','withdrawn')),
  submission_version integer not null default 1 check (submission_version > 0),
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  review_note text,
  resubmission_fields text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
insert into public.kyc_submissions (
  application_id,user_id,status,reviewed_by,reviewed_at,review_note,created_at,updated_at
)
select a.id,a.user_id,
  case a.status
    when 'draft' then 'draft'
    when 'submitted' then 'pending'
    when 'under_review' then 'pending'
    when 'changes_requested' then 'resubmission_requested'
    when 'approved' then 'approved'
    when 'rejected' then 'rejected'
    when 'expired' then 'expired'
    when 'withdrawn' then 'withdrawn'
    else 'pending'
  end,
  a.reviewed_by,a.reviewed_at,a.decision_reason,a.created_at,coalesce(a.reviewed_at,a.created_at)
from public.kyc_applications a
on conflict (application_id) do nothing;

-- Keep the existing application_id/kind/object_path contract for older app
-- versions and the reviewer route; add the submission-scoped correction fields.
alter table public.kyc_documents
  add column submission_id uuid references public.kyc_submissions(id) on delete cascade,
  add column document_type text,
  add column storage_path text,
  add column storage_bucket text not null default 'verification-private',
  add column uploaded_at timestamptz,
  add column status text not null default 'pending',
  add column reviewer_note text;
update public.kyc_documents d
set submission_id=s.id,
    document_type=d.kind,
    storage_path=d.object_path,
    uploaded_at=coalesce(d.received_at,d.created_at),
    status=case when a.status='approved' then 'accepted' else 'pending' end
from public.kyc_submissions s
join public.kyc_applications a on a.id=s.application_id
where d.application_id=a.id;
alter table public.kyc_documents
  alter column submission_id set not null,
  alter column document_type set not null,
  alter column storage_path set not null,
  alter column uploaded_at set not null,
  add constraint kyc_document_type_allowed
    check (document_type in ('portrait','nin_evidence','state_evidence','business_evidence','work_sample')),
  add constraint kyc_document_status_allowed
    check (status in ('pending','accepted','flagged')),
  add constraint kyc_document_storage_bucket_allowed
    check (storage_bucket in ('verification-private','kyc-documents'));
create index kyc_submissions_user_updated on public.kyc_submissions(user_id,updated_at desc);
create index kyc_documents_submission_status
  on public.kyc_documents(submission_id,status,document_type)
  where active and purged_at is null;
alter table public.kyc_submissions enable row level security;
revoke all on public.kyc_submissions from public,anon,authenticated;
grant all on public.kyc_submissions to service_role;

create policy verified_device_required on public.kyc_submissions
  as restrictive for all to authenticated
  using ((select app_private.has_verified_session()))
  with check ((select app_private.has_verified_session()));

-- Create a submission for newly-started applications and keep legacy status
-- writes aligned with the applicant-facing correction contract.
create function app_private.sync_kyc_submission_from_application()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_status text;
begin
  v_status:=case new.status
    when 'draft' then 'draft'
    when 'submitted' then 'pending'
    when 'under_review' then 'pending'
    when 'changes_requested' then 'resubmission_requested'
    when 'approved' then 'approved'
    when 'rejected' then 'rejected'
    when 'expired' then 'expired'
    when 'withdrawn' then 'withdrawn'
    else 'pending'
  end;
  insert into public.kyc_submissions(
    application_id,user_id,status,reviewed_by,reviewed_at,review_note,created_at,updated_at
  ) values (
    new.id,new.user_id,v_status,new.reviewed_by,new.reviewed_at,new.decision_reason,new.created_at,now()
  )
  on conflict (application_id) do update set
    status=excluded.status,
    reviewed_by=case when new.status in ('changes_requested','approved','rejected') then excluded.reviewed_by else public.kyc_submissions.reviewed_by end,
    reviewed_at=case when new.status in ('changes_requested','approved','rejected') then excluded.reviewed_at else public.kyc_submissions.reviewed_at end,
    review_note=case when new.status in ('changes_requested','approved','rejected') then excluded.review_note else public.kyc_submissions.review_note end,
    updated_at=now();
  if new.status='approved' then
    update public.kyc_documents set status='accepted',reviewer_note=null
    where application_id=new.id and active and purged_at is null and status<>'flagged';
  end if;
  return new;
end;
$$;
create trigger sync_kyc_submission_after_application_write
after insert or update of status,reviewed_by,reviewed_at,decision_reason
on public.kyc_applications
for each row execute function app_private.sync_kyc_submission_from_application();

-- Existing KycPanel uploads keep creating legacy columns; this trigger fills
-- their submission-scoped equivalents and keeps both representations aligned.
create function app_private.sync_kyc_document_contract()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_submission_status text;
begin
  if new.submission_id is null then
    select s.id,s.status into new.submission_id,v_submission_status
    from public.kyc_submissions s where s.application_id=new.application_id;
  else
    select s.status into v_submission_status
    from public.kyc_submissions s where s.id=new.submission_id;
  end if;
  if new.document_type is null then new.document_type:=new.kind; end if;
  if new.kind is null then new.kind:=new.document_type; end if;
  if new.storage_path is null then new.storage_path:=new.object_path; end if;
  if new.object_path is null then new.object_path:=new.storage_path; end if;
  if tg_op='UPDATE' then
    if new.storage_path is distinct from old.storage_path and new.object_path is not distinct from old.object_path then
      new.object_path:=new.storage_path;
    elsif new.object_path is distinct from old.object_path and new.storage_path is not distinct from old.storage_path then
      new.storage_path:=new.object_path;
    end if;
    if new.document_type is distinct from old.document_type and new.kind is not distinct from old.kind then
      new.kind:=new.document_type;
    elsif new.kind is distinct from old.kind and new.document_type is not distinct from old.document_type then
      new.document_type:=new.kind;
    end if;
    if new.uploaded_at is distinct from old.uploaded_at and new.received_at is not distinct from old.received_at then
      new.received_at:=new.uploaded_at;
    elsif new.received_at is distinct from old.received_at and new.uploaded_at is not distinct from old.uploaded_at then
      new.uploaded_at:=new.received_at;
    end if;
  end if;
  if new.uploaded_at is null then new.uploaded_at:=coalesce(new.received_at,new.created_at,now()); end if;
  -- Keep received_at null until the upload-completion check verifies the stored image.
  if v_submission_status='approved' and new.status='pending' then new.status:='accepted'; end if;
  return new;
end;
$$;
create trigger sync_kyc_document_contract_before_write
before insert or update of application_id,submission_id,kind,document_type,object_path,storage_path,received_at,uploaded_at,status
on public.kyc_documents
for each row execute function app_private.sync_kyc_document_contract();

-- Deletion records now remember which private bucket contains the old object.
alter table public.kyc_object_cleanup
  add column bucket_id text not null default 'verification-private';
create or replace function app_private.queue_kyc_object_delete()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
  insert into public.kyc_object_cleanup(object_path,bucket_id,not_before)
  values(old.object_path,coalesce(old.storage_bucket,'verification-private'),
         greatest(now(),old.created_at+interval '130 minutes'))
  on conflict (object_path) do nothing;
  return old;
end;
$$;
drop function public.kyc_cleanup_candidates();
create function public.kyc_cleanup_candidates()
returns table(id uuid,object_path text,bucket_id text)
language sql stable security definer set search_path=''
as $$
  select d.id,d.object_path,d.storage_bucket
  from public.kyc_documents d
  join public.kyc_applications a on a.id=d.application_id
  where d.purged_at is null and d.created_at<now()-interval '130 minutes'
    and (not d.active or a.retain_until<=now())
  order by d.created_at limit 100;
$$;
revoke all on function public.kyc_cleanup_candidates() from public,anon,authenticated;
grant execute on function public.kyc_cleanup_candidates() to service_role;

create function public.kyc_get_submission()
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare v_user uuid:=auth.uid(); v_result jsonb;
begin
  if v_user is null or not app_private.has_verified_session() then
    raise exception 'verified_applicant_session_required' using errcode='42501';
  end if;
  select jsonb_build_object(
    'submission',jsonb_build_object(
      'id',s.id,'status',s.status,'submission_version',s.submission_version,
      'reviewed_at',s.reviewed_at,'review_note',s.review_note,
      'resubmission_fields',s.resubmission_fields
    ),
    'documents',coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',d.id,'document_type',d.document_type,'uploaded_at',d.uploaded_at,
        'status',d.status,'reviewer_note',d.reviewer_note
      ) order by d.document_type)
      from public.kyc_documents d
      where d.submission_id=s.id and d.active and d.purged_at is null
    ),'[]'::jsonb)
  ) into v_result
  from public.kyc_submissions s
  where s.user_id=v_user
  order by s.created_at desc limit 1;
  return v_result;
end;
$$;

-- MFA-protected staff contract. The reviewer console is deliberately unchanged.
create function public.kyc_request_resubmission(submission_id uuid,document_type text,note text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare
  v_actor uuid:=auth.uid();
  v_aal text;
  v_submission public.kyc_submissions%rowtype;
  v_document public.kyc_documents%rowtype;
  v_fields text[];
begin
  v_aal:=coalesce(
    nullif(current_setting('request.jwt.claim.aal',true),''),
    nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'aal'
  );
  if v_actor is null or v_aal is distinct from 'aal2' or not app_private.has_verified_session()
     or not (public.service_user_has_role(v_actor,'admin') or public.service_user_has_role(v_actor,'support')) then
    raise exception 'identity_reviewer_required' using errcode='42501';
  end if;
  if $2 not in ('portrait','nin_evidence','state_evidence','business_evidence','work_sample')
     or char_length(btrim(coalesce($3,''))) not between 1 and 1000 then
    raise exception 'correction_note_required' using errcode='22023';
  end if;
  select * into v_submission from public.kyc_submissions where id=$1 for update;
  if not found or v_submission.user_id=v_actor
     or v_submission.status not in ('pending','approved','resubmission_requested') then
    raise exception 'submission_not_reviewable' using errcode='42501';
  end if;
  select * into v_document
  from public.kyc_documents
  where submission_id=v_submission.id and document_type=$2 and active and purged_at is null
  for update;
  if not found then raise exception 'document_unavailable' using errcode='P0002'; end if;
  v_fields:=case when $2=any(v_submission.resubmission_fields)
    then v_submission.resubmission_fields else array_append(v_submission.resubmission_fields,$2) end;
  update public.kyc_documents set status='flagged',reviewer_note=btrim($3) where id=v_document.id;
  update public.kyc_submissions
  set status='resubmission_requested',reviewed_by=v_actor,reviewed_at=now(),
      review_note=btrim($3),resubmission_fields=v_fields,updated_at=now()
  where id=v_submission.id;
  update public.kyc_applications
  set status='changes_requested',reviewed_by=v_actor,reviewed_at=now(),decision_reason=btrim($3)
  where id=v_submission.application_id;
  if v_submission.status='approved' then
    update public.profiles set adult_verified_at=null where id=v_submission.user_id;
    update public.service_listings
    set status='suspended',reviewed_by=v_actor,
        review_reason='Verification requires updated evidence',reviewed_at=now()
    where owner_id=v_submission.user_id and status in ('pending','approved');
  end if;
  insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata)
  values(v_actor,'kyc_correction_requested','kyc_submission',v_submission.id,
         jsonb_build_object('document_type',$2));
  return jsonb_build_object('status','resubmission_requested','document_type',$2);
end;
$$;

-- Each call replaces one flagged row. A multi-document correction remains
-- open until the last requested document is replaced.
create function public.kyc_submit_correction(submission_id uuid,document_type text,storage_path text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare
  v_user uuid:=auth.uid();
  v_submission public.kyc_submissions%rowtype;
  v_document public.kyc_documents%rowtype;
  v_metadata jsonb;
  v_mime text;
  v_size bigint;
  v_remaining text[];
  v_new_status text;
begin
  if v_user is null or not app_private.has_verified_session() then
    raise exception 'verified_applicant_session_required' using errcode='42501';
  end if;
  select * into v_submission from public.kyc_submissions
  where id=$1 and user_id=v_user for update;
  if not found then raise exception 'submission_not_owned' using errcode='42501'; end if;
  if v_submission.status<>'resubmission_requested' or not ($2=any(v_submission.resubmission_fields)) then
    raise exception 'document_not_requested_for_correction' using errcode='42501';
  end if;
  select * into v_document from public.kyc_documents
  where submission_id=v_submission.id and document_type=$2
    and status='flagged' and active and purged_at is null
  for update;
  if not found then raise exception 'document_not_flagged' using errcode='42501'; end if;
  if split_part($3,'/',1)<>v_user::text
     or split_part($3,'/',2)<>v_submission.id::text
     or split_part($3,'/',3)<>$2 or $3 like '%..%' then
    raise exception 'correction_upload_path_invalid' using errcode='42501';
  end if;
  select o.metadata into v_metadata
  from storage.objects o
  where o.bucket_id='kyc-documents' and o.name=$3 and o.owner_id=v_user::text;
  if not found then raise exception 'correction_upload_unavailable' using errcode='P0002'; end if;
  v_mime:=coalesce(v_metadata->>'mimetype',v_metadata->>'contentType');
  v_size:=nullif(coalesce(v_metadata->>'size',v_metadata->>'contentLength'),'')::bigint;
  if v_mime not in ('image/jpeg','image/png','image/webp')
     or v_size is null or v_size<1 or v_size>4194304 then
    raise exception 'correction_upload_invalid' using errcode='22023';
  end if;
  insert into public.kyc_object_cleanup(object_path,bucket_id,not_before)
  values(v_document.storage_path,v_document.storage_bucket,now()+interval '130 minutes')
  on conflict (object_path) do nothing;
  update public.kyc_documents
  set storage_path=$3,object_path=$3,storage_bucket='kyc-documents',
      uploaded_at=now(),received_at=now(),mime_type=v_mime,size_bytes=v_size::integer,
      status='pending',reviewer_note=null
  where id=v_document.id and status='flagged';
  if not found then raise exception 'document_not_flagged' using errcode='42501'; end if;
  v_remaining:=array_remove(v_submission.resubmission_fields,$2);
  v_new_status:=case when cardinality(v_remaining)=0 then 'pending' else 'resubmission_requested' end;
  update public.kyc_submissions
  set submission_version=submission_version+1,resubmission_fields=v_remaining,
      status=v_new_status,updated_at=now()
  where id=v_submission.id;
  if v_new_status='pending' then
    update public.kyc_applications
    set status='submitted',submitted_at=now(),reviewed_by=null,reviewed_at=null,decision_reason=null
    where id=v_submission.application_id and user_id=v_user;
  end if;
  insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata)
  values(v_user,'kyc_correction_submitted','kyc_submission',v_submission.id,
         jsonb_build_object('document_type',$2,'submission_version',v_submission.submission_version+1));
  return jsonb_build_object('status',v_new_status,'submission_version',v_submission.submission_version+1,
                            'remaining_fields',v_remaining);
end;
$$;

revoke all on function public.kyc_get_submission() from public,anon;
revoke all on function public.kyc_request_resubmission(uuid,text,text) from public,anon;
revoke all on function public.kyc_submit_correction(uuid,text,text) from public,anon;
grant execute on function public.kyc_get_submission() to authenticated,service_role;
grant execute on function public.kyc_request_resubmission(uuid,text,text) to authenticated,service_role;
grant execute on function public.kyc_submit_correction(uuid,text,text) to authenticated,service_role;

-- Private bucket. Browser uploads may only be inserted beneath the caller UUID.
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
    values('kyc-documents','kyc-documents',false,4194304,array['image/jpeg','image/png','image/webp'])
    on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,
      allowed_mime_types=excluded.allowed_mime_types;
  end if;
  if to_regclass('storage.objects') is not null then
    execute 'drop policy if exists "Applicant can upload own KYC documents" on storage.objects';
    execute 'create policy "Applicant can upload own KYC documents" on storage.objects for insert to authenticated with check (bucket_id = ''kyc-documents'' and (storage.foldername(name))[1] = auth.jwt()->>''sub'')';
  end if;
end;
$$;
commit;
