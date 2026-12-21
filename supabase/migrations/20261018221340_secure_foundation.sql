-- Project Signal secure foundation v0.5.
-- Apply only to a dedicated development/staging project after region/vendor review.
-- Raw user content is private; public surfaces are explicit allowlisted tables.

begin;

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text check (display_name is null or char_length(display_name) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('requester', 'provider', 'moderator', 'admin')),
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);

create or replace function public.has_role(p_role text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_roles ur
    where ur.user_id = (select auth.uid()) and ur.role = p_role
  );
$$;
revoke all on function public.has_role(text) from public, anon;
grant execute on function public.has_role(text) to authenticated, service_role;

-- Service-only role lookup for privileged functions. Unlike has_role(), this cannot be called by browser users.
create or replace function public.service_user_has_role(p_user_id uuid, p_role text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.user_roles ur where ur.user_id = p_user_id and ur.role = p_role);
$$;
revoke all on function public.service_user_has_role(uuid, text) from public, anon, authenticated;
grant execute on function public.service_user_has_role(uuid, text) to service_role;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
revoke all on function public.touch_updated_at() from public, anon, authenticated;

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, nullif(left(coalesce(new.raw_user_meta_data ->> 'display_name', ''), 80), ''))
  on conflict (id) do nothing;
  insert into public.user_roles (user_id, role)
  values (new.id, 'requester')
  on conflict do nothing;
  return new;
end;
$$;
revoke all on function public.handle_new_auth_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function public.touch_updated_at();

create table public.needs (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references auth.users(id) on delete cascade,
  description text not null check (char_length(btrim(description)) between 12 and 800),
  broad_area_label text not null check (char_length(btrim(broad_area_label)) between 1 and 80),
  category_key text not null check (category_key in ('Daily essentials', 'Learning and skills', 'Transport and access', 'Food and convenience', 'Repairs and services', 'Other / not sure')),
  frequency text not null check (frequency in ('Often', 'Sometimes', 'Rarely')),
  budget_min_kobo bigint check (budget_min_kobo is null or budget_min_kobo between 0 and 100000000000000),
  budget_max_kobo bigint check (budget_max_kobo is null or budget_max_kobo between 0 and 100000000000000),
  timing text not null default 'No preference' check (timing in ('No preference', 'As soon as practical', 'Within a week', 'Within a month', 'Longer term')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'closed')),
  adult_attested_at timestamptz not null,
  adult_attestation_version text not null default 'adult-only-v1',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (budget_min_kobo is null or budget_max_kobo is null or budget_min_kobo <= budget_max_kobo)
);
create index needs_author_status_idx on public.needs(author_id, status, created_at desc);
create trigger needs_touch_updated_at before update on public.needs
  for each row execute function public.touch_updated_at();

-- This internal grouping table is never exposed directly to browser roles.
create table public.need_groups (
  id uuid primary key default gen_random_uuid(),
  category_key text not null,
  broad_area_label text not null,
  internal_label text,
  status text not null default 'draft' check (status in ('draft', 'review', 'published', 'archived')),
  distinct_people_count integer not null default 0 check (distinct_people_count >= 0),
  context_reidentification_passed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.demand_signals (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.need_groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  signal_level text not null check (signal_level in ('curious', 'likely', 'terms_review')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (group_id, user_id)
);
create index demand_signals_user_idx on public.demand_signals(user_id, created_at desc);
create trigger demand_signals_touch_updated_at before update on public.demand_signals
  for each row execute function public.touch_updated_at();

-- Explicit public allowlist. Never copy raw need text into this table.
create table public.public_need_summaries (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null unique references public.need_groups(id) on delete restrict,
  category_key text not null,
  broad_area_label text not null,
  summary_text text not null check (char_length(btrim(summary_text)) between 12 and 320),
  people_count integer not null check (people_count >= 5),
  privacy_review_passed boolean not null default false,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  check (published_at is null or privacy_review_passed = true)
);

-- Cached counts are database-derived from unique signal rows, never accepted from the client.
create or replace function public.refresh_need_group_people_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare v_group_id uuid;
begin
  if tg_op = 'DELETE' then v_group_id := old.group_id; else v_group_id := new.group_id; end if;
  update public.need_groups g
    set distinct_people_count = (select count(distinct ds.user_id)::integer from public.demand_signals ds where ds.group_id = v_group_id),
        status = case when g.status = 'archived' then 'archived' else 'review' end,
        context_reidentification_passed = false,
        updated_at = now()
    where g.id = v_group_id;
  -- Membership changes require a fresh human privacy review and a fresh publication decision.
  update public.public_need_summaries s
    set published_at = null, privacy_review_passed = false
    where s.group_id = v_group_id;
  if tg_op = 'UPDATE' and old.group_id is distinct from new.group_id then
    update public.need_groups g
      set distinct_people_count = (select count(distinct ds.user_id)::integer from public.demand_signals ds where ds.group_id = old.group_id),
          status = case when g.status = 'archived' then 'archived' else 'review' end,
          context_reidentification_passed = false,
          updated_at = now()
      where g.id = old.group_id;
    update public.public_need_summaries s
      set published_at = null, privacy_review_passed = false
      where s.group_id = old.group_id;
  end if;
  if tg_op = 'DELETE' then return old; else return new; end if;
end;
$$;
revoke all on function public.refresh_need_group_people_count() from public, anon, authenticated;
create trigger demand_signals_refresh_unique_people_count
  after insert or update or delete on public.demand_signals
  for each row execute function public.refresh_need_group_people_count();

create or replace function public.validate_public_need_summary()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_group public.need_groups%rowtype;
  v_people_count integer;
begin
  select * into v_group from public.need_groups where id = new.group_id;
  if not found then raise exception 'need_group_not_found' using errcode = 'P0002'; end if;
  select count(distinct ds.user_id)::integer into v_people_count from public.demand_signals ds where ds.group_id = new.group_id;
  -- Ignore supplied display metadata/counts. Use trusted group values and unique account counts.
  new.category_key := v_group.category_key;
  new.broad_area_label := v_group.broad_area_label;
  new.people_count := v_people_count;
  new.privacy_review_passed := v_group.context_reidentification_passed;
  if new.published_at is not null and (v_group.status <> 'published' or not v_group.context_reidentification_passed or v_people_count < 5) then
    raise exception 'public_summary_privacy_gate_failed' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.validate_public_need_summary() from public, anon, authenticated;
create trigger public_need_summaries_enforce_privacy_gate
  before insert or update on public.public_need_summaries
  for each row execute function public.validate_public_need_summary();

create table public.provider_profiles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  business_label text not null check (char_length(btrim(business_label)) between 2 and 120),
  service_description text not null check (char_length(btrim(service_description)) between 12 and 1200),
  capacity_statement text not null,
  check_scope text,
  check_date date,
  check_limits text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index provider_profiles_owner_idx on public.provider_profiles(owner_id);
create trigger provider_profiles_touch_updated_at before update on public.provider_profiles
  for each row execute function public.touch_updated_at();

create table public.proposals (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.provider_profiles(id) on delete restrict,
  group_id uuid not null references public.need_groups(id) on delete restrict,
  title text not null check (char_length(btrim(title)) between 3 and 120),
  price_amount_kobo bigint not null check (price_amount_kobo between 0 and 100000000000000),
  inclusions text not null,
  exclusions text not null,
  availability text not null,
  capacity text not null,
  cancellation_refund_terms text not null,
  check_disclosure text not null,
  expires_at timestamptz not null,
  terms_version integer not null default 1 check (terms_version >= 1),
  status text not null default 'draft' check (status in ('draft', 'submitted', 'approved', 'rejected', 'withdrawn', 'expired')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index proposals_group_status_idx on public.proposals(group_id, status, expires_at);
create trigger proposals_touch_updated_at before update on public.proposals
  for each row execute function public.touch_updated_at();

-- Only reviewed, explicitly published offer terms are readable publicly. No contact fields.
create table public.public_proposals (
  id uuid primary key references public.proposals(id) on delete restrict,
  public_summary_id uuid not null references public.public_need_summaries(id) on delete restrict,
  provider_label text not null check (char_length(btrim(provider_label)) between 2 and 120),
  title text not null,
  price_amount_kobo bigint not null check (price_amount_kobo >= 0),
  price_currency text not null default 'NGN' check (price_currency = 'NGN'),
  inclusions text not null,
  exclusions text not null,
  availability text not null,
  capacity text not null,
  cancellation_refund_terms text not null,
  check_disclosure text not null,
  expires_at timestamptz not null,
  terms_version integer not null check (terms_version >= 1),
  published_at timestamptz not null default now(),
  withdrawn_at timestamptz
);

-- These security-definer views intentionally expose only allowlisted fields and only rows that pass live privacy gates.
-- Recompute unique people at read time: cached counts can become unsafe when a signal is withdrawn/deleted.
create view public.need_summary_feed with (security_barrier = true) as
  select s.id, g.category_key, g.broad_area_label, s.summary_text,
    (select count(distinct ds.user_id)::integer from public.demand_signals ds where ds.group_id = g.id) as people_count,
    s.published_at
  from public.public_need_summaries s
  join public.need_groups g on g.id = s.group_id
  where s.published_at is not null
    and s.privacy_review_passed = true
    and g.status = 'published'
    and g.context_reidentification_passed = true
    and (select count(distinct ds.user_id) from public.demand_signals ds where ds.group_id = g.id) >= 5;

-- A proposal is public only while its terms, provider, linked summary and live group privacy gate all remain valid.
create view public.public_proposal_feed with (security_barrier = true) as
  select pp.id, pp.public_summary_id, p.provider_id as provider_profile_id, pp.provider_label, pp.title, pp.price_amount_kobo, pp.price_currency,
    pp.inclusions, pp.exclusions, pp.availability, pp.capacity, pp.cancellation_refund_terms, pp.check_disclosure,
    pp.expires_at, pp.terms_version, pp.published_at
  from public.public_proposals pp
  join public.proposals p on p.id = pp.id and p.status = 'approved'
  join public.provider_profiles provider on provider.id = p.provider_id and provider.status = 'approved'
  join public.public_need_summaries s on s.id = pp.public_summary_id and s.group_id = p.group_id
    and s.published_at is not null and s.privacy_review_passed = true
  join public.need_groups g on g.id = s.group_id and g.status = 'published' and g.context_reidentification_passed = true
  where pp.withdrawn_at is null and pp.expires_at > now() and pp.published_at <= now()
    and (select count(distinct ds.user_id) from public.demand_signals ds where ds.group_id = g.id) >= 5;

create table public.proposal_interests (
  id uuid primary key default gen_random_uuid(),
  proposal_id uuid not null references public.public_proposals(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete cascade,
  interest_level text not null check (interest_level in ('curious', 'likely', 'terms_review')),
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (proposal_id, user_id)
);
create trigger proposal_interests_touch_updated_at before update on public.proposal_interests
  for each row execute function public.touch_updated_at();
create index proposal_interests_user_idx on public.proposal_interests(user_id, updated_at desc);

create table public.proposal_interest_events (
  id uuid primary key default gen_random_uuid(),
  proposal_id uuid not null references public.public_proposals(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete cascade,
  interest_level text not null check (interest_level in ('curious', 'likely', 'terms_review')),
  created_at timestamptz not null default now()
);

-- Contact details are isolated from profile/public feeds. Provider access occurs only by Edge Function.
create table public.private_contact_details (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email_for_contact text check (email_for_contact is null or (btrim(email_for_contact) <> '' and char_length(email_for_contact) <= 254 and email_for_contact ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')),
  phone_for_contact text check (phone_for_contact is null or (btrim(phone_for_contact) <> '' and char_length(phone_for_contact) <= 32 and phone_for_contact ~ '^[+0-9(). -]{7,32}$')),
  updated_at timestamptz not null default now()
);
create trigger private_contact_details_touch_updated_at before update on public.private_contact_details
  for each row execute function public.touch_updated_at();

create table public.contact_share_consents (
  id uuid primary key default gen_random_uuid(),
  proposal_id uuid not null references public.public_proposals(id) on delete restrict,
  requester_id uuid not null references auth.users(id) on delete cascade,
  provider_id uuid not null references public.provider_profiles(id) on delete restrict,
  scope text not null check (scope in ('email', 'email_and_phone')),
  purpose text not null check (purpose = 'discuss_proposal'),
  granted_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  check (expires_at > granted_at)
);
create unique index contact_share_one_active_consent_idx
  on public.contact_share_consents(proposal_id, requester_id)
  where revoked_at is null;
create index contact_share_provider_idx on public.contact_share_consents(provider_id, expires_at) where revoked_at is null;

create table public.consent_events (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references auth.users(id) on delete cascade,
  proposal_id uuid not null references public.public_proposals(id) on delete restrict,
  event_type text not null check (event_type in ('granted', 'revoked', 'expired')),
  scope text not null check (scope in ('email', 'email_and_phone')),
  purpose text not null check (purpose = 'discuss_proposal'),
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.pilots (
  id uuid primary key default gen_random_uuid(),
  proposal_id uuid not null references public.public_proposals(id) on delete restrict,
  status text not null default 'planned' check (status in ('planned', 'running', 'completed', 'cancelled')),
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at >= starts_at)
);
create table public.pilot_participants (
  pilot_id uuid not null references public.pilots(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  status text not null default 'active' check (status in ('active', 'withdrawn', 'completed')),
  primary key (pilot_id, user_id)
);
create table public.pilot_outcomes (
  id uuid primary key default gen_random_uuid(),
  pilot_id uuid not null references public.pilots(id) on delete restrict,
  reporter_id uuid not null references auth.users(id) on delete restrict,
  evidence_label text not null check (evidence_label in ('provider_reported', 'participant_reported', 'corroborated')),
  outcome_summary text not null check (char_length(btrim(outcome_summary)) between 10 and 1200),
  evidence_reference text,
  created_at timestamptz not null default now()
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id) on delete cascade,
  target_type text not null check (target_type in ('need', 'provider', 'proposal', 'pilot')),
  target_id uuid not null,
  reason_code text not null check (reason_code in ('privacy', 'misleading_terms', 'harassment', 'safety', 'spam', 'other')),
  details text check (details is null or char_length(details) <= 2000),
  status text not null default 'open' check (status in ('open', 'reviewing', 'resolved', 'dismissed', 'appealed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger reports_touch_updated_at before update on public.reports
  for each row execute function public.touch_updated_at();

create table public.moderation_cases (
  id uuid primary key default gen_random_uuid(),
  report_id uuid references public.reports(id) on delete restrict,
  need_id uuid references public.needs(id) on delete restrict,
  assigned_to uuid references auth.users(id) on delete set null,
  severity text not null default 'normal' check (severity in ('low', 'normal', 'high', 'urgent')),
  status text not null default 'open' check (status in ('open', 'reviewing', 'actioned', 'appeal_pending', 'closed')),
  internal_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (report_id is not null or need_id is not null)
);
create trigger moderation_cases_touch_updated_at before update on public.moderation_cases
  for each row execute function public.touch_updated_at();

create table public.moderation_actions (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.moderation_cases(id) on delete restrict,
  actor_id uuid not null references auth.users(id) on delete restrict,
  action text not null check (action in ('approve', 'reject', 'edit_summary', 'hide', 'restore', 'warn', 'restrict', 'dismiss', 'resolve', 'refer', 'appeal_decision')),
  reason text not null check (char_length(btrim(reason)) between 4 and 1200),
  appeal_available_until timestamptz,
  created_at timestamptz not null default now()
);

-- A requester can read the reason for a decision on their own need without access to staff case notes.
create table public.need_review_results (
  id uuid primary key default gen_random_uuid(),
  need_id uuid not null unique references public.needs(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  decision text not null check (decision in ('approve', 'reject')),
  reason text not null check (char_length(btrim(reason)) between 4 and 1200),
  appeal_available_until timestamptz,
  created_at timestamptz not null default now(),
  check ((decision = 'reject' and appeal_available_until is not null) or (decision = 'approve' and appeal_available_until is null))
);

create table public.moderation_appeals (
  id uuid primary key default gen_random_uuid(),
  need_id uuid not null unique references public.needs(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete cascade,
  review_result_id uuid not null references public.need_review_results(id) on delete restrict,
  appeal_text text not null check (char_length(btrim(appeal_text)) between 20 and 1200),
  status text not null default 'pending' check (status in ('pending', 'reviewing', 'upheld', 'reversed')),
  decision_reason text,
  reviewer_id uuid references auth.users(id) on delete set null,
  submitted_at timestamptz not null default now(),
  appeal_deadline timestamptz not null,
  decided_at timestamptz,
  check ((status in ('upheld', 'reversed') and decision_reason is not null and decided_at is not null) or status in ('pending', 'reviewing'))
);

create table public.privacy_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  request_type text not null check (request_type in ('access', 'correction', 'deletion')),
  details text check (details is null or char_length(details) <= 2000),
  status text not null default 'received' check (status in ('received', 'reviewing', 'completed', 'declined_with_reason')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger privacy_requests_touch_updated_at before update on public.privacy_requests
  for each row execute function public.touch_updated_at();

create table public.audit_events (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null,
  target_type text not null,
  target_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  check (octet_length(metadata::text) <= 4000)
);

create or replace function public.audit_privacy_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.audit_events(actor_user_id, action, target_type, target_id, metadata)
    values (new.user_id, 'privacy_request_created', 'privacy_request', new.id,
      jsonb_build_object('request_type', new.request_type, 'status', new.status));
  return new;
end;
$$;
revoke all on function public.audit_privacy_request() from public, anon, authenticated;
create trigger privacy_request_audit_insert after insert on public.privacy_requests
  for each row execute function public.audit_privacy_request();

create or replace function public.audit_private_contact_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare v_should_revoke boolean := false;
begin
  if tg_op = 'INSERT' then
    v_should_revoke := true;
  else
    v_should_revoke := old.email_for_contact is distinct from new.email_for_contact
      or old.phone_for_contact is distinct from new.phone_for_contact;
  end if;

  -- A changed/recreated contact method must not inherit permission granted for an earlier value.
  if v_should_revoke then
    with revoked as (
      update public.contact_share_consents c set revoked_at = now()
      where c.requester_id = new.user_id and c.revoked_at is null
      returning c.requester_id, c.proposal_id, c.scope, c.purpose, c.expires_at
    )
    insert into public.consent_events(requester_id, proposal_id, event_type, scope, purpose, expires_at)
      select requester_id, proposal_id, 'revoked', scope, purpose, expires_at from revoked;
  end if;

  insert into public.audit_events(actor_user_id, action, target_type, target_id, metadata)
    values (new.user_id, 'private_contact_method_changed', 'private_contact_details', new.user_id,
      jsonb_build_object('email_set', new.email_for_contact is not null, 'phone_set', new.phone_for_contact is not null,
        'active_consents_revoked', v_should_revoke));
  return new;
end;
$$;
revoke all on function public.audit_private_contact_change() from public, anon, authenticated;
create trigger private_contact_audit_write after insert or update on public.private_contact_details
  for each row execute function public.audit_private_contact_change();
create index audit_events_created_idx on public.audit_events(created_at desc);
create index audit_events_target_idx on public.audit_events(target_type, target_id, created_at desc);

create table public.idempotency_records (
  user_id uuid not null references auth.users(id) on delete cascade,
  operation text not null,
  idempotency_key text not null check (char_length(idempotency_key) between 8 and 200),
  payload_hash text not null check (payload_hash ~ '^[0-9a-f]{64}$'),
  response_json jsonb not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  primary key (user_id, operation, idempotency_key)
);

-- RLS is enabled on every public table. Tables without a browser policy are service-only by design.
do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
  end loop;
end;
$$;

-- Least-privilege table and column grants. No browser role receives service/privileged grants.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

-- Profiles contain only display information, not e-mail/phone/contact details or a role.
grant select (id, display_name, created_at, updated_at) on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;
create policy profiles_select_own on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy profiles_update_own on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Private source content: users read their own needs; only moderators/admins may review any.
grant select on public.needs to authenticated;
create policy needs_select_owner_only on public.needs for select to authenticated
  using (author_id = (select auth.uid()));

-- Demand signals are private and cannot be inserted or altered directly by browser code.
grant select on public.demand_signals to authenticated;
create policy demand_signals_select_own on public.demand_signals for select to authenticated
  using (user_id = (select auth.uid()));

-- Explicit public-safe summary columns only; underlying group/source data is never granted to browsers.
grant select on public.need_summary_feed to anon, authenticated;

-- Provider private records can only be read by their owner or moderation staff.
grant select on public.provider_profiles to authenticated;
create policy provider_profiles_select_owner on public.provider_profiles for select to authenticated
  using (owner_id = (select auth.uid()));

-- Providers can see their own draft records; requesters use the separate safe public_proposals allowlist.
grant select on public.proposals to authenticated;
create policy proposals_select_provider_owner on public.proposals for select to authenticated
  using (exists (select 1 from public.provider_profiles pp where pp.id = provider_id and pp.owner_id = (select auth.uid())));

grant select on public.public_proposal_feed to anon, authenticated;

-- Users can read only their own proposal-interest state/history. Updates happen through Edge Functions.
grant select on public.proposal_interests to authenticated;
create policy proposal_interests_select_own on public.proposal_interests for select to authenticated using (user_id = (select auth.uid()));
grant select on public.proposal_interest_events to authenticated;
create policy proposal_interest_events_select_own on public.proposal_interest_events for select to authenticated using (user_id = (select auth.uid()));

-- Contact details and consent are requester-private. Providers must use audited server-side access.
grant select on public.private_contact_details to authenticated;
grant insert (user_id, email_for_contact, phone_for_contact) on public.private_contact_details to authenticated;
grant update (email_for_contact, phone_for_contact) on public.private_contact_details to authenticated;
create policy private_contact_details_select_own on public.private_contact_details for select to authenticated using (user_id = (select auth.uid()));
create policy private_contact_details_insert_own on public.private_contact_details for insert to authenticated with check (user_id = (select auth.uid()));
create policy private_contact_details_update_own on public.private_contact_details for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select on public.contact_share_consents to authenticated;
create policy contact_share_consents_select_requester on public.contact_share_consents for select to authenticated using (requester_id = (select auth.uid()));
grant select on public.consent_events to authenticated;
create policy consent_events_select_requester on public.consent_events for select to authenticated using (requester_id = (select auth.uid()));

-- Users may view their own pilot participation; underlying outcome evidence is reviewer-controlled.
grant select on public.pilots to authenticated;
create policy pilots_select_participant on public.pilots for select to authenticated
  using (exists (select 1 from public.pilot_participants pp where pp.pilot_id = id and pp.user_id = (select auth.uid())));
grant select on public.pilot_participants to authenticated;
create policy pilot_participants_select_own on public.pilot_participants for select to authenticated
  using (user_id = (select auth.uid()));

-- Reporters can read their own reports; moderation workspaces are role-gated.
grant select on public.reports to authenticated;
create policy reports_select_reporter_only on public.reports for select to authenticated
  using (reporter_id = (select auth.uid()));
-- No direct table privileges are granted for reports/cases/actions to moderation roles. Staff reads use audited Edge Functions.

grant select on public.need_review_results to authenticated;
create policy need_review_results_select_owner on public.need_review_results for select to authenticated
  using (owner_id = (select auth.uid()));
grant select on public.moderation_appeals to authenticated;
create policy moderation_appeals_select_owner on public.moderation_appeals for select to authenticated
  using (user_id = (select auth.uid()));

grant select on public.privacy_requests to authenticated;
revoke insert on public.privacy_requests from anon, authenticated;
create policy privacy_requests_select_own on public.privacy_requests for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists privacy_requests_insert_own on public.privacy_requests;

-- Audit log, role assignments, internal groupings, cases and idempotency rows are service-only.
-- Privileged staff read the audit log through a function that logs the read itself.


-- Privacy-rights request intake is server-side, idempotent and rate-limited; fulfillment remains a human workflow.
create or replace function public.submit_privacy_request(
  p_user_id uuid,
  p_idempotency_key text,
  p_payload_hash text,
  p_request_type text,
  p_details text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_existing public.idempotency_records%rowtype;
  v_request_id uuid;
  v_status text;
  v_created_at timestamptz;
  v_response jsonb;
begin
  if p_user_id is null then raise exception 'privacy_request_user_required' using errcode = '22023'; end if;
  if p_request_type is null or p_request_type not in ('access', 'correction', 'deletion') then
    raise exception 'invalid_privacy_request_type' using errcode = '22023';
  end if;
  if p_details is not null and char_length(p_details) > 2000 then raise exception 'privacy_request_details_too_long' using errcode = '22023'; end if;
  if p_request_type = 'correction' and char_length(btrim(coalesce(p_details, ''))) < 5 then
    raise exception 'privacy_correction_details_required' using errcode = '22023';
  end if;
  if p_idempotency_key is null or char_length(p_idempotency_key) < 8 or char_length(p_idempotency_key) > 200 then
    raise exception 'invalid_idempotency_key' using errcode = '22023';
  end if;
  if p_payload_hash is null or p_payload_hash !~ '^[0-9a-f]{64}$' then raise exception 'invalid_payload_hash' using errcode = '22023'; end if;
  if not exists (select 1 from public.profiles p where p.id = p_user_id) then raise exception 'profile_not_found' using errcode = '42501'; end if;

  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || ':submit_privacy_request:' || p_idempotency_key, 0));
  select * into v_existing from public.idempotency_records ir
    where ir.user_id = p_user_id and ir.operation = 'submit_privacy_request' and ir.idempotency_key = p_idempotency_key;
  if found then
    if v_existing.payload_hash <> p_payload_hash then raise exception 'idempotency_key_reused_with_different_payload' using errcode = '22023'; end if;
    return v_existing.response_json;
  end if;

  if (select count(*) from public.privacy_requests pr where pr.user_id = p_user_id and pr.created_at > now() - interval '24 hours') >= 5 then
    raise exception 'privacy_request_rate_limited' using errcode = 'P0001';
  end if;

  insert into public.privacy_requests(user_id, request_type, details)
    values (p_user_id, p_request_type, nullif(btrim(coalesce(p_details, '')), ''))
    returning id, status, created_at into v_request_id, v_status, v_created_at;
  v_response := jsonb_build_object('id', v_request_id, 'request_type', p_request_type, 'status', v_status, 'created_at', v_created_at);
  insert into public.idempotency_records(user_id, operation, idempotency_key, payload_hash, response_json)
    values (p_user_id, 'submit_privacy_request', p_idempotency_key, p_payload_hash, v_response);
  return v_response;
end;
$$;

-- Transactional, idempotent server-side need submission. Edge Function verifies the user JWT before calling this.
create or replace function public.submit_need(
  p_user_id uuid,
  p_idempotency_key text,
  p_payload_hash text,
  p_description text,
  p_broad_area_label text,
  p_category_key text,
  p_frequency text,
  p_budget_min_kobo bigint,
  p_budget_max_kobo bigint,
  p_timing text,
  p_over_18 boolean
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_existing public.idempotency_records%rowtype;
  v_need_id uuid;
  v_response jsonb;
begin
  if p_user_id is null or not p_over_18 then raise exception 'adult_attestation_required' using errcode = '22023'; end if;
  if p_idempotency_key is null or char_length(p_idempotency_key) < 8 or char_length(p_idempotency_key) > 200 then
    raise exception 'invalid_idempotency_key' using errcode = '22023';
  end if;
  if p_payload_hash is null or p_payload_hash !~ '^[0-9a-f]{64}$' then raise exception 'invalid_payload_hash' using errcode = '22023'; end if;
  if not exists (select 1 from public.profiles p where p.id = p_user_id) then raise exception 'profile_not_found' using errcode = '42501'; end if;

  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || ':submit_need:' || p_idempotency_key, 0));
  select * into v_existing from public.idempotency_records ir
    where ir.user_id = p_user_id and ir.operation = 'submit_need' and ir.idempotency_key = p_idempotency_key;
  if found then
    if v_existing.payload_hash <> p_payload_hash then raise exception 'idempotency_key_reused_with_different_payload' using errcode = '22023'; end if;
    return v_existing.response_json;
  end if;

  -- Provisional abuse guard for staging; tune only after abuse and accessibility review.
  if (select count(*) from public.needs n where n.author_id = p_user_id and n.created_at > now() - interval '1 hour') >= 5 then
    raise exception 'submission_rate_limited' using errcode = 'P0001';
  end if;

  insert into public.needs(author_id, description, broad_area_label, category_key, frequency,
    budget_min_kobo, budget_max_kobo, timing, status, adult_attested_at, adult_attestation_version)
  values (p_user_id, btrim(p_description), btrim(p_broad_area_label), p_category_key, p_frequency,
    p_budget_min_kobo, p_budget_max_kobo, coalesce(p_timing, 'No preference'), 'pending', now(), 'adult-only-v1')
  returning id into v_need_id;

  v_response := jsonb_build_object('id', v_need_id, 'status', 'pending', 'created_at', now());
  insert into public.audit_events(actor_user_id, action, target_type, target_id, metadata)
    values (p_user_id, 'need_submitted', 'need', v_need_id, jsonb_build_object('status', 'pending', 'category_key', p_category_key));
  insert into public.idempotency_records(user_id, operation, idempotency_key, payload_hash, response_json)
    values (p_user_id, 'submit_need', p_idempotency_key, p_payload_hash, v_response);
  return v_response;
end;
$$;

create or replace function public.edit_need(
  p_user_id uuid, p_need_id uuid, p_description text, p_broad_area_label text, p_category_key text,
  p_frequency text, p_budget_min_kobo bigint, p_budget_max_kobo bigint, p_timing text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_need public.needs%rowtype;
begin
  select * into v_need from public.needs where id = p_need_id and author_id = p_user_id for update;
  if not found then raise exception 'need_not_found' using errcode = 'P0002'; end if;
  if v_need.status <> 'pending' then raise exception 'need_not_editable' using errcode = '22023'; end if;
  update public.needs set description = btrim(p_description), broad_area_label = btrim(p_broad_area_label),
    category_key = p_category_key, frequency = p_frequency, budget_min_kobo = p_budget_min_kobo,
    budget_max_kobo = p_budget_max_kobo, timing = p_timing where id = p_need_id;
  insert into public.audit_events(actor_user_id, action, target_type, target_id, metadata)
    values (p_user_id, 'need_content_edited', 'need', p_need_id, jsonb_build_object('status', 'pending', 'category_key', p_category_key));
  return jsonb_build_object('id', p_need_id, 'status', 'pending', 'updated', true);
end;
$$;

create or replace function public.close_need(p_user_id uuid, p_need_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_old_status text;
begin
  select status into v_old_status from public.needs where id = p_need_id and author_id = p_user_id for update;
  if not found then raise exception 'need_not_found' using errcode = 'P0002'; end if;
  if v_old_status not in ('pending', 'approved') then raise exception 'need_cannot_be_closed_from_current_status' using errcode = '22023'; end if;
  update public.needs set status = 'closed' where id = p_need_id;
  insert into public.audit_events(actor_user_id, action, target_type, target_id, metadata)
    values (p_user_id, 'need_closed_by_author', 'need', p_need_id, jsonb_build_object('previous_status', v_old_status));
  return jsonb_build_object('id', p_need_id, 'status', 'closed');
end;
$$;

create or replace function public.set_proposal_interest(
  p_user_id uuid, p_proposal_id uuid, p_interest_level text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_provider uuid;
begin
  if p_interest_level not in ('curious', 'likely', 'terms_review') then raise exception 'invalid_interest_level' using errcode = '22023'; end if;
  select p.provider_id into v_provider from public.proposals p join public.public_proposals pp on pp.id = p.id
    join public.provider_profiles provider on provider.id = p.provider_id and provider.status = 'approved'
    join public.public_need_summaries s on s.id = pp.public_summary_id and s.group_id = p.group_id
      and s.published_at is not null and s.privacy_review_passed = true
    join public.need_groups g on g.id = s.group_id and g.status = 'published' and g.context_reidentification_passed = true
    where p.id = p_proposal_id and p.status = 'approved' and pp.withdrawn_at is null and pp.expires_at > now()
      and (select count(distinct ds.user_id) from public.demand_signals ds where ds.group_id = g.id) >= 5;
  if not found then raise exception 'proposal_not_available' using errcode = 'P0002'; end if;
  insert into public.proposal_interests(proposal_id, user_id, interest_level)
    values (p_proposal_id, p_user_id, p_interest_level)
    on conflict (proposal_id, user_id) do update set interest_level = excluded.interest_level, updated_at = now();
  insert into public.proposal_interest_events(proposal_id, user_id, interest_level)
    values (p_proposal_id, p_user_id, p_interest_level);
  insert into public.audit_events(actor_user_id, action, target_type, target_id, metadata)
    values (p_user_id, 'proposal_interest_changed', 'proposal', p_proposal_id, jsonb_build_object('interest_level', p_interest_level));
  return jsonb_build_object('proposal_id', p_proposal_id, 'interest_level', p_interest_level, 'binding_purchase', false);
end;
$$;

create or replace function public.apply_contact_consent(
  p_requester_id uuid, p_proposal_id uuid, p_grant boolean, p_scope text, p_purpose text, p_expiry_hours integer
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_provider_id uuid;
  v_consent_id uuid;
  v_expires_at timestamptz;
  v_revoked_scope text;
begin
  if p_purpose is null or p_purpose <> 'discuss_proposal' then raise exception 'invalid_consent_purpose' using errcode = '22023'; end if;
  if p_grant is null then raise exception 'invalid_consent_action' using errcode = '22023'; end if;
  if p_grant then
    if p_scope is null or p_scope not in ('email', 'email_and_phone') then raise exception 'invalid_contact_scope' using errcode = '22023'; end if;
    if p_expiry_hours is null or p_expiry_hours < 1 or p_expiry_hours > 720 then raise exception 'invalid_consent_expiry' using errcode = '22023'; end if;
    if not exists (select 1 from public.private_contact_details d where d.user_id = p_requester_id and d.email_for_contact is not null and btrim(d.email_for_contact) <> '') then
      raise exception 'email_contact_not_configured' using errcode = '22023';
    end if;
    if not exists (select 1 from public.proposal_interests pi where pi.proposal_id = p_proposal_id and pi.user_id = p_requester_id and pi.interest_level = 'terms_review') then
      raise exception 'terms_review_interest_required' using errcode = '42501';
    end if;
    with expired as (
      update public.contact_share_consents c set revoked_at = now()
        where c.proposal_id = p_proposal_id and c.requester_id = p_requester_id and c.revoked_at is null and c.expires_at <= now()
        returning c.requester_id, c.proposal_id, c.scope, c.purpose, c.expires_at
    )
    insert into public.consent_events(requester_id, proposal_id, event_type, scope, purpose, expires_at)
      select requester_id, proposal_id, 'expired', scope, purpose, expires_at from expired;
    if p_scope = 'email_and_phone' and not exists (select 1 from public.private_contact_details d where d.user_id = p_requester_id and d.phone_for_contact is not null and btrim(d.phone_for_contact) <> '') then
      raise exception 'phone_contact_not_configured' using errcode = '22023';
    end if;
    select p.provider_id into v_provider_id from public.proposals p join public.public_proposals pp on pp.id = p.id
      join public.provider_profiles provider on provider.id = p.provider_id and provider.status = 'approved'
      join public.public_need_summaries s on s.id = pp.public_summary_id and s.group_id = p.group_id
        and s.published_at is not null and s.privacy_review_passed = true
      join public.need_groups g on g.id = s.group_id and g.status = 'published' and g.context_reidentification_passed = true
      where p.id = p_proposal_id and p.status = 'approved' and pp.withdrawn_at is null and pp.expires_at > now()
        and (select count(distinct ds.user_id) from public.demand_signals ds where ds.group_id = g.id) >= 5;
    if not found then raise exception 'proposal_not_available' using errcode = 'P0002'; end if;
    if exists (select 1 from public.contact_share_consents c where c.proposal_id = p_proposal_id and c.requester_id = p_requester_id and c.revoked_at is null) then
      raise exception 'active_consent_already_exists' using errcode = '22023';
    end if;
    v_expires_at := now() + make_interval(hours => p_expiry_hours);
    insert into public.contact_share_consents(proposal_id, requester_id, provider_id, scope, purpose, expires_at)
      values (p_proposal_id, p_requester_id, v_provider_id, p_scope, p_purpose, v_expires_at) returning id into v_consent_id;
    insert into public.consent_events(requester_id, proposal_id, event_type, scope, purpose, expires_at)
      values (p_requester_id, p_proposal_id, 'granted', p_scope, p_purpose, v_expires_at);
    insert into public.audit_events(actor_user_id, action, target_type, target_id, metadata)
      values (p_requester_id, 'contact_consent_granted', 'proposal', p_proposal_id, jsonb_build_object('scope', p_scope, 'expires_at', v_expires_at));
    return jsonb_build_object('consent_id', v_consent_id, 'active', true, 'expires_at', v_expires_at);
  else
    update public.contact_share_consents c set revoked_at = now()
      where c.proposal_id = p_proposal_id and c.requester_id = p_requester_id and c.revoked_at is null
      returning c.id, c.scope into v_consent_id, v_revoked_scope;
    if v_consent_id is null then return jsonb_build_object('active', false, 'revoked', false); end if;
    insert into public.consent_events(requester_id, proposal_id, event_type, scope, purpose)
      values (p_requester_id, p_proposal_id, 'revoked', v_revoked_scope, p_purpose);
    insert into public.audit_events(actor_user_id, action, target_type, target_id, metadata)
      values (p_requester_id, 'contact_consent_revoked', 'proposal', p_proposal_id, jsonb_build_object('scope', v_revoked_scope));
    return jsonb_build_object('active', false, 'revoked', true);
  end if;
end;
$$;

-- Requesters can read only minimal status for their own proposal-specific consent through an Edge Function.
create or replace function public.get_contact_consent_status(p_requester_id uuid, p_proposal_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_consent public.contact_share_consents%rowtype;
begin
  if p_requester_id is null or p_proposal_id is null then raise exception 'contact_consent_target_required' using errcode = '22023'; end if;
  select c.* into v_consent from public.contact_share_consents c
    where c.requester_id = p_requester_id and c.proposal_id = p_proposal_id and c.revoked_at is null
    order by c.granted_at desc limit 1 for update;
  if not found then return jsonb_build_object('active', false); end if;
  if v_consent.expires_at <= now() then
    update public.contact_share_consents set revoked_at = now() where id = v_consent.id;
    insert into public.consent_events(requester_id, proposal_id, event_type, scope, purpose, expires_at)
      values (v_consent.requester_id, v_consent.proposal_id, 'expired', v_consent.scope, v_consent.purpose, v_consent.expires_at);
    insert into public.audit_events(actor_user_id, action, target_type, target_id, metadata)
      values (p_requester_id, 'contact_consent_expired', 'proposal', p_proposal_id, jsonb_build_object('consent_id', v_consent.id));
    return jsonb_build_object('active', false);
  end if;
  insert into public.audit_events(actor_user_id, action, target_type, target_id, metadata)
    values (p_requester_id, 'contact_consent_status_viewed', 'proposal', p_proposal_id, jsonb_build_object('consent_id', v_consent.id));
  return jsonb_build_object('active', true, 'scope', v_consent.scope, 'purpose', v_consent.purpose,
    'expires_at', v_consent.expires_at, 'granted_at', v_consent.granted_at);
end;
$$;

-- Return only the caller's own active published proposals through an authenticated server function.
-- Raw profile/proposal tables remain unavailable directly to browser roles.
create or replace function public.get_provider_proposals(p_provider_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_proposals jsonb;
begin
  if p_provider_user_id is null then raise exception 'provider_identity_required' using errcode = '22023'; end if;

  -- Audit approved-provider workspace reads even when the eligible proposal list is empty.
  insert into public.audit_events(actor_user_id, action, target_type, target_id, metadata)
  select p_provider_user_id, 'provider_proposal_list_viewed', 'provider_profile', provider.id,
    jsonb_build_object('eligible_proposal_count', (
      select count(*)::int
      from public.proposals p
      join public.public_proposals pp on pp.id = p.id
        and pp.withdrawn_at is null and pp.expires_at > now() and pp.published_at is not null
      join public.public_need_summaries s on s.id = pp.public_summary_id and s.group_id = p.group_id
        and s.published_at is not null and s.privacy_review_passed = true
      join public.need_groups g on g.id = s.group_id
        and g.status = 'published' and g.context_reidentification_passed = true
      where p.provider_id = provider.id and p.status = 'approved'
        and (select count(distinct ds.user_id) from public.demand_signals ds where ds.group_id = g.id) >= 5
    ))
  from public.provider_profiles provider
  where provider.owner_id = p_provider_user_id and provider.status = 'approved';

  select coalesce(jsonb_agg(jsonb_build_object(
    'proposal_id', candidate.id,
    'title', candidate.title,
    'provider_label', candidate.provider_label,
    'expires_at', candidate.expires_at,
    'published_at', candidate.published_at
  ) order by candidate.published_at desc), '[]'::jsonb)
  into v_proposals
  from (
    select pp.id, pp.title, pp.provider_label, pp.expires_at, pp.published_at
    from public.provider_profiles provider
    join public.proposals p on p.provider_id = provider.id and p.status = 'approved'
    join public.public_proposals pp on pp.id = p.id and pp.withdrawn_at is null and pp.expires_at > now() and pp.published_at is not null
    join public.public_need_summaries s on s.id = pp.public_summary_id and s.group_id = p.group_id
      and s.published_at is not null and s.privacy_review_passed = true
    join public.need_groups g on g.id = s.group_id and g.status = 'published' and g.context_reidentification_passed = true
    where provider.owner_id = p_provider_user_id and provider.status = 'approved'
      and (select count(distinct ds.user_id) from public.demand_signals ds where ds.group_id = g.id) >= 5
  ) candidate;
  return v_proposals;
end;
$$;

-- The provider identity is checked, consent checked and an access audit event written in one DB transaction.
create or replace function public.authorize_contact_access(
  p_provider_user_id uuid, p_proposal_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_consent public.contact_share_consents%rowtype;
  v_email text;
  v_phone text;
begin
  select c.* into v_consent
    from public.contact_share_consents c
    join public.proposals p on p.id = c.proposal_id and p.provider_id = c.provider_id and p.status = 'approved'
    join public.provider_profiles pp on pp.id = c.provider_id and pp.owner_id = p_provider_user_id and pp.status = 'approved'
    join public.public_proposals ppub on ppub.id = c.proposal_id and ppub.withdrawn_at is null and ppub.expires_at > now()
    join public.public_need_summaries s on s.id = ppub.public_summary_id and s.group_id = p.group_id
      and s.published_at is not null and s.privacy_review_passed = true
    join public.need_groups g on g.id = s.group_id and g.status = 'published' and g.context_reidentification_passed = true
    where c.proposal_id = p_proposal_id and c.revoked_at is null and c.expires_at > now()
      and (select count(distinct ds.user_id) from public.demand_signals ds where ds.group_id = g.id) >= 5
    -- Rotate among currently consented people by selecting the least recently accessed consent first.
    -- This avoids repeatedly returning the newest single consent when multiple people opted in.
    order by (
      select max(a.created_at) from public.audit_events a
      where a.actor_user_id = p_provider_user_id and a.action = 'consented_contact_accessed'
        and a.target_id = p_proposal_id and a.metadata->>'consent_id' = c.id::text
    ) nulls first, c.granted_at asc limit 1;
  if not found then raise exception 'active_contact_consent_not_found' using errcode = '42501'; end if;
  select email_for_contact, phone_for_contact into v_email, v_phone
    from public.private_contact_details where user_id = v_consent.requester_id;
  -- Never silently substitute the account-login email for contact-sharing consent.
  if v_email is null or btrim(v_email) = '' then raise exception 'contact_email_unavailable' using errcode = '42501'; end if;
  if v_consent.scope = 'email_and_phone' and (v_phone is null or btrim(v_phone) = '') then
    raise exception 'contact_phone_unavailable' using errcode = '42501';
  end if;
  insert into public.audit_events(actor_user_id, action, target_type, target_id, metadata)
    values (p_provider_user_id, 'consented_contact_accessed', 'proposal', p_proposal_id,
      jsonb_build_object('scope', v_consent.scope, 'consent_id', v_consent.id));
  if v_consent.scope = 'email' then v_phone := null; end if;
  -- Do not return the internal requester UUID to the provider; the contact address is itself the consented disclosure.
  return jsonb_build_object('email', v_email, 'phone', v_phone,
    'scope', v_consent.scope, 'consent_expires_at', v_consent.expires_at);
end;
$$;

create or replace function public.submit_need_appeal(p_user_id uuid, p_need_id uuid, p_appeal_text text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_review public.need_review_results%rowtype; v_appeal_id uuid;
begin
  if p_appeal_text is null or char_length(btrim(p_appeal_text)) < 20 or char_length(p_appeal_text) > 1200 then
    raise exception 'appeal_text_invalid' using errcode = '22023';
  end if;
  select rr.* into v_review from public.need_review_results rr
    join public.needs n on n.id = rr.need_id and n.author_id = p_user_id
    where rr.need_id = p_need_id and rr.owner_id = p_user_id and rr.decision = 'reject'
      and rr.appeal_available_until >= now();
  if not found then raise exception 'appeal_window_closed_or_need_not_eligible' using errcode = '42501'; end if;
  insert into public.moderation_appeals(need_id, user_id, review_result_id, appeal_text, appeal_deadline)
    values (p_need_id, p_user_id, v_review.id, btrim(p_appeal_text), v_review.appeal_available_until)
    returning id into v_appeal_id;
  insert into public.audit_events(actor_user_id, action, target_type, target_id, metadata)
    values (p_user_id, 'need_appeal_submitted', 'need', p_need_id, jsonb_build_object('appeal_id', v_appeal_id));
  return jsonb_build_object('appeal_id', v_appeal_id, 'status', 'pending', 'deadline', v_review.appeal_available_until);
end;
$$;

create or replace function public.get_appeal_queue(p_actor_user_id uuid, p_limit integer default 50)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_rows jsonb; v_limit integer := greatest(1, least(coalesce(p_limit, 50), 100));
begin
  if not (public.service_user_has_role(p_actor_user_id, 'moderator') or public.service_user_has_role(p_actor_user_id, 'admin')) then
    raise exception 'moderation_role_required' using errcode = '42501';
  end if;
  insert into public.audit_events(actor_user_id, action, target_type, metadata)
    values (p_actor_user_id, 'appeal_queue_viewed', 'moderation_appeals', jsonb_build_object('limit', v_limit));
  select coalesce(jsonb_agg(to_jsonb(q) order by q.submitted_at asc), '[]'::jsonb) into v_rows
  from (select a.id, a.need_id, a.user_id, a.appeal_text, a.status, a.submitted_at, a.appeal_deadline
    from public.moderation_appeals a where a.status in ('pending', 'reviewing')
    order by a.submitted_at asc limit v_limit) q;
  return v_rows;
end;
$$;

create or replace function public.review_appeal(p_actor_user_id uuid, p_appeal_id uuid, p_decision text, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_appeal public.moderation_appeals%rowtype; v_need_status text;
begin
  if not (public.service_user_has_role(p_actor_user_id, 'moderator') or public.service_user_has_role(p_actor_user_id, 'admin')) then
    raise exception 'moderation_role_required' using errcode = '42501';
  end if;
  if p_decision is null or p_decision not in ('upheld', 'reversed') then raise exception 'invalid_appeal_decision' using errcode = '22023'; end if;
  if p_reason is null or char_length(btrim(p_reason)) < 4 or char_length(p_reason) > 1200 then raise exception 'appeal_decision_reason_required' using errcode = '22023'; end if;
  select * into v_appeal from public.moderation_appeals where id = p_appeal_id for update;
  if not found or v_appeal.status not in ('pending', 'reviewing') then raise exception 'appeal_not_pending' using errcode = 'P0002'; end if;
  update public.moderation_appeals set status = p_decision, decision_reason = btrim(p_reason), reviewer_id = p_actor_user_id, decided_at = now()
    where id = p_appeal_id;
  if p_decision = 'reversed' then update public.needs set status = 'approved' where id = v_appeal.need_id; end if;
  select status into v_need_status from public.needs where id = v_appeal.need_id;
  insert into public.audit_events(actor_user_id, action, target_type, target_id, metadata)
    values (p_actor_user_id, 'need_appeal_decision', 'need', v_appeal.need_id,
      jsonb_build_object('appeal_id', p_appeal_id, 'decision', p_decision, 'reason_recorded', true));
  return jsonb_build_object('appeal_id', p_appeal_id, 'status', p_decision, 'need_status', v_need_status);
end;
$$;

create or replace function public.get_moderation_queue(p_actor_user_id uuid, p_limit integer default 50)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_rows jsonb;
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 100));
begin
  if not (public.service_user_has_role(p_actor_user_id, 'moderator') or public.service_user_has_role(p_actor_user_id, 'admin')) then
    raise exception 'moderation_role_required' using errcode = '42501';
  end if;
  insert into public.audit_events(actor_user_id, action, target_type, metadata)
    values (p_actor_user_id, 'moderation_queue_viewed', 'moderation_queue', jsonb_build_object('limit', v_limit));
  select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at asc), '[]'::jsonb) into v_rows
  from (
    select n.id, n.description, n.broad_area_label, n.category_key, n.frequency, n.budget_min_kobo,
      n.budget_max_kobo, n.timing, n.status, n.created_at
    from public.needs n where n.status = 'pending'
    order by n.created_at asc limit v_limit
  ) q;
  return v_rows;
end;
$$;

create or replace function public.review_need(p_actor_user_id uuid, p_need_id uuid, p_decision text, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_old_status text; v_case_id uuid; v_appeal_until timestamptz;
begin
  if not (public.service_user_has_role(p_actor_user_id, 'moderator') or public.service_user_has_role(p_actor_user_id, 'admin')) then
    raise exception 'moderation_role_required' using errcode = '42501';
  end if;
  if p_decision is null or p_decision not in ('approve', 'reject') then raise exception 'invalid_moderation_decision' using errcode = '22023'; end if;
  if p_reason is null or char_length(btrim(p_reason)) < 4 or char_length(p_reason) > 1200 then raise exception 'moderation_reason_required' using errcode = '22023'; end if;
  select status into v_old_status from public.needs where id = p_need_id for update;
  if not found or v_old_status <> 'pending' then raise exception 'need_not_pending' using errcode = 'P0002'; end if;
  v_appeal_until := case when p_decision = 'reject' then now() + interval '14 days' else null end;
  update public.needs set status = case when p_decision = 'approve' then 'approved' else 'rejected' end where id = p_need_id;
  insert into public.moderation_cases(need_id, assigned_to, status) values (p_need_id, p_actor_user_id, 'actioned') returning id into v_case_id;
  insert into public.moderation_actions(case_id, actor_id, action, reason, appeal_available_until)
    values (v_case_id, p_actor_user_id, p_decision, btrim(p_reason), v_appeal_until);
  insert into public.need_review_results(need_id, owner_id, decision, reason, appeal_available_until)
    select p_need_id, n.author_id, p_decision, btrim(p_reason), v_appeal_until
    from public.needs n where n.id = p_need_id;
  insert into public.audit_events(actor_user_id, action, target_type, target_id, metadata)
    values (p_actor_user_id, 'need_moderation_decision', 'need', p_need_id, jsonb_build_object('decision', p_decision, 'case_id', v_case_id, 'reason_recorded', true));
  return jsonb_build_object('need_id', p_need_id, 'status', case when p_decision = 'approve' then 'approved' else 'rejected' end,
    'case_id', v_case_id, 'appeal_available_until', v_appeal_until);
end;
$$;

create or replace function public.read_audit_events(p_actor_user_id uuid, p_limit integer default 50)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_rows jsonb; v_limit integer := greatest(1, least(coalesce(p_limit, 50), 100));
begin
  if not (public.service_user_has_role(p_actor_user_id, 'moderator') or public.service_user_has_role(p_actor_user_id, 'admin')) then
    raise exception 'moderation_role_required' using errcode = '42501';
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

-- Reports are accepted only for currently public-safe targets; direct browser inserts stay disabled.
create or replace function public.submit_report(
  p_user_id uuid, p_idempotency_key text, p_payload_hash text,
  p_target_type text, p_target_id uuid, p_reason_code text, p_details text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_existing public.idempotency_records%rowtype;
  v_report_id uuid;
  v_case_id uuid;
  v_response jsonb;
  v_target_exists boolean := false;
begin
  if p_user_id is null then raise exception 'reporter_required' using errcode = '22023'; end if;
  if p_idempotency_key is null or char_length(p_idempotency_key) < 8 or char_length(p_idempotency_key) > 200 then
    raise exception 'invalid_idempotency_key' using errcode = '22023';
  end if;
  if p_payload_hash is null or p_payload_hash !~ '^[0-9a-f]{64}$' then raise exception 'invalid_payload_hash' using errcode = '22023'; end if;
  if p_target_type is null or p_target_type not in ('need', 'provider', 'proposal', 'pilot') then raise exception 'invalid_report_target' using errcode = '22023'; end if;
  if p_reason_code is null or p_reason_code not in ('privacy', 'misleading_terms', 'harassment', 'safety', 'spam', 'other') then raise exception 'invalid_report_reason' using errcode = '22023'; end if;
  if p_details is not null and char_length(p_details) > 2000 then raise exception 'report_details_too_long' using errcode = '22023'; end if;

  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || ':submit_report:' || p_idempotency_key, 0));
  select * into v_existing from public.idempotency_records ir
    where ir.user_id = p_user_id and ir.operation = 'submit_report' and ir.idempotency_key = p_idempotency_key;
  if found then
    if v_existing.payload_hash <> p_payload_hash then raise exception 'idempotency_key_reused_with_different_payload' using errcode = '22023'; end if;
    return v_existing.response_json;
  end if;

  if (select count(*) from public.reports r where r.reporter_id = p_user_id and r.created_at > now() - interval '1 hour') >= 10 then
    raise exception 'report_rate_limited' using errcode = 'P0001';
  end if;

  if p_target_type = 'need' then
    select exists(select 1 from public.need_summary_feed f where f.id = p_target_id) into v_target_exists;
  elsif p_target_type = 'provider' then
    select exists(select 1 from public.public_proposal_feed f where f.provider_profile_id = p_target_id) into v_target_exists;
  elsif p_target_type = 'proposal' then
    select exists(select 1 from public.public_proposal_feed f where f.id = p_target_id) into v_target_exists;
  elsif p_target_type = 'pilot' then
    select exists(select 1 from public.pilots pi join public.public_proposal_feed f on f.id = pi.proposal_id
      where pi.id = p_target_id and pi.status in ('planned', 'running', 'completed')) into v_target_exists;
  end if;
  if not coalesce(v_target_exists, false) then raise exception 'report_target_not_available' using errcode = 'P0002'; end if;

  insert into public.reports(reporter_id, target_type, target_id, reason_code, details, status)
    values (p_user_id, p_target_type, p_target_id, p_reason_code, nullif(btrim(coalesce(p_details, '')), ''), 'open')
    returning id into v_report_id;
  insert into public.moderation_cases(report_id, severity, status)
    values (v_report_id, case when p_reason_code = 'safety' then 'urgent' when p_reason_code in ('privacy', 'harassment') then 'high' else 'normal' end, 'open')
    returning id into v_case_id;
  insert into public.audit_events(actor_user_id, action, target_type, target_id, metadata)
    values (p_user_id, 'report_submitted', 'report', v_report_id,
      jsonb_build_object('reason_code', p_reason_code, 'target_type', p_target_type, 'case_id', v_case_id));

  v_response := jsonb_build_object('report_id', v_report_id, 'status', 'open', 'case_id', v_case_id);
  insert into public.idempotency_records(user_id, operation, idempotency_key, payload_hash, response_json)
    values (p_user_id, 'submit_report', p_idempotency_key, p_payload_hash, v_response);
  return v_response;
end;
$$;

create or replace function public.get_report_queue(p_actor_user_id uuid, p_limit integer default 50)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_rows jsonb; v_limit integer := greatest(1, least(coalesce(p_limit, 50), 100));
begin
  if not (public.service_user_has_role(p_actor_user_id, 'moderator') or public.service_user_has_role(p_actor_user_id, 'admin')) then
    raise exception 'moderation_role_required' using errcode = '42501';
  end if;
  insert into public.audit_events(actor_user_id, action, target_type, metadata)
    values (p_actor_user_id, 'report_queue_viewed', 'reports', jsonb_build_object('limit', v_limit));
  select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at asc), '[]'::jsonb) into v_rows
  from (
    select r.id as report_id, r.reporter_id, r.target_type, r.target_id, r.reason_code, r.details,
      r.status as report_status, r.created_at, c.id as case_id, c.severity, c.status as case_status
    from public.reports r join public.moderation_cases c on c.report_id = r.id
    where r.status in ('open', 'reviewing')
    order by case c.severity when 'urgent' then 0 when 'high' then 1 when 'normal' then 2 else 3 end, r.created_at asc
    limit v_limit
  ) q;
  return v_rows;
end;
$$;

create or replace function public.review_report(
  p_actor_user_id uuid, p_report_id uuid, p_decision text, p_reason text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_report public.reports%rowtype; v_case public.moderation_cases%rowtype; v_action text;
begin
  if not (public.service_user_has_role(p_actor_user_id, 'moderator') or public.service_user_has_role(p_actor_user_id, 'admin')) then
    raise exception 'moderation_role_required' using errcode = '42501';
  end if;
  if p_decision is null or p_decision not in ('reviewing', 'resolved', 'dismissed') then raise exception 'invalid_report_decision' using errcode = '22023'; end if;
  if p_reason is null or char_length(btrim(p_reason)) < 4 or char_length(p_reason) > 1200 then raise exception 'report_decision_reason_required' using errcode = '22023'; end if;
  select * into v_report from public.reports where id = p_report_id for update;
  if not found or v_report.status not in ('open', 'reviewing') then raise exception 'report_not_pending' using errcode = 'P0002'; end if;
  select * into v_case from public.moderation_cases where report_id = p_report_id for update;
  if not found then raise exception 'report_case_not_found' using errcode = 'P0002'; end if;

  update public.reports set status = p_decision where id = p_report_id;
  update public.moderation_cases set status = case when p_decision = 'reviewing' then 'reviewing' else 'closed' end,
    assigned_to = p_actor_user_id where id = v_case.id;
  v_action := case when p_decision = 'resolved' then 'resolve' when p_decision = 'dismissed' then 'dismiss' else 'refer' end;
  insert into public.moderation_actions(case_id, actor_id, action, reason)
    values (v_case.id, p_actor_user_id, v_action, btrim(p_reason));
  insert into public.audit_events(actor_user_id, action, target_type, target_id, metadata)
    values (p_actor_user_id, 'report_review_decision', 'report', p_report_id,
      jsonb_build_object('decision', p_decision, 'case_id', v_case.id, 'reason_recorded', true));
  return jsonb_build_object('report_id', p_report_id, 'status', p_decision, 'case_id', v_case.id);
end;
$$;

-- These functions require the server-side Edge Function's service-role client after it validates the caller JWT.
revoke all on function public.submit_privacy_request(uuid, text, text, text, text) from public, anon, authenticated;
revoke all on function public.submit_need(uuid, text, text, text, text, text, text, bigint, bigint, text, boolean) from public, anon, authenticated;
revoke all on function public.close_need(uuid, uuid) from public, anon, authenticated;
revoke all on function public.edit_need(uuid, uuid, text, text, text, text, bigint, bigint, text) from public, anon, authenticated;
revoke all on function public.submit_need_appeal(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.get_appeal_queue(uuid, integer) from public, anon, authenticated;
revoke all on function public.review_appeal(uuid, uuid, text, text) from public, anon, authenticated;
revoke all on function public.set_proposal_interest(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.apply_contact_consent(uuid, uuid, boolean, text, text, integer) from public, anon, authenticated;
revoke all on function public.get_contact_consent_status(uuid, uuid) from public, anon, authenticated;
revoke all on function public.get_provider_proposals(uuid) from public, anon, authenticated;
revoke all on function public.authorize_contact_access(uuid, uuid) from public, anon, authenticated;
revoke all on function public.get_moderation_queue(uuid, integer) from public, anon, authenticated;
revoke all on function public.review_need(uuid, uuid, text, text) from public, anon, authenticated;
revoke all on function public.read_audit_events(uuid, integer) from public, anon, authenticated;
revoke all on function public.submit_report(uuid, text, text, text, uuid, text, text) from public, anon, authenticated;
revoke all on function public.get_report_queue(uuid, integer) from public, anon, authenticated;
revoke all on function public.review_report(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.submit_privacy_request(uuid, text, text, text, text) to service_role;
grant execute on function public.submit_need(uuid, text, text, text, text, text, text, bigint, bigint, text, boolean) to service_role;
grant execute on function public.close_need(uuid, uuid) to service_role;
grant execute on function public.edit_need(uuid, uuid, text, text, text, text, bigint, bigint, text) to service_role;
grant execute on function public.submit_need_appeal(uuid, uuid, text) to service_role;
grant execute on function public.get_appeal_queue(uuid, integer) to service_role;
grant execute on function public.review_appeal(uuid, uuid, text, text) to service_role;
grant execute on function public.set_proposal_interest(uuid, uuid, text) to service_role;
grant execute on function public.apply_contact_consent(uuid, uuid, boolean, text, text, integer) to service_role;
grant execute on function public.get_contact_consent_status(uuid, uuid) to service_role;
grant execute on function public.get_provider_proposals(uuid) to service_role;
grant execute on function public.authorize_contact_access(uuid, uuid) to service_role;
grant execute on function public.get_moderation_queue(uuid, integer) to service_role;
grant execute on function public.review_need(uuid, uuid, text, text) to service_role;
grant execute on function public.read_audit_events(uuid, integer) to service_role;
grant execute on function public.submit_report(uuid, text, text, text, uuid, text, text) to service_role;
grant execute on function public.get_report_queue(uuid, integer) to service_role;
grant execute on function public.review_report(uuid, uuid, text, text) to service_role;

commit;
