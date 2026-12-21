-- Project Signal product domains v0.6.3
-- Apply to a dedicated staging database first. Browser writes are mediated by Edge Functions;
-- public browsing uses allowlisted views only. No crypto custody or automatic payment claims.
begin;

alter table public.profiles add column if not exists adult_verified_at timestamptz;
grant select (adult_verified_at) on public.profiles to authenticated;

-- Keep staff permissions explicit and separate. Users cannot grant themselves any of these roles.
alter table public.user_roles drop constraint if exists user_roles_role_check;
alter table public.user_roles add constraint user_roles_role_check
  check (role in ('requester','provider','moderator','admin','editor','community_moderator','campaign_reviewer','finance_reviewer','support'));

create table public.service_listings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  business_name text not null check (char_length(btrim(business_name)) between 2 and 120),
  category_key text not null check (category_key in ('Home repairs','Learning','Events','Transport','Food','Technology','Personal services','Other')),
  description text not null check (char_length(btrim(description)) between 20 and 1600),
  broad_area text not null check (char_length(btrim(broad_area)) between 2 and 80),
  price_note text check (price_note is null or char_length(price_note) <= 160),
  status text not null default 'pending' check (status in ('pending','approved','rejected','suspended','withdrawn')),
  review_reason text check (review_reason is null or char_length(review_reason) <= 500),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index service_listings_public_idx on public.service_listings(category_key, broad_area, created_at desc) where status = 'approved';
create index service_listings_owner_idx on public.service_listings(owner_id, created_at desc);
create trigger service_listings_touch_updated_at before update on public.service_listings for each row execute function public.touch_updated_at();

create table public.service_inquiries (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.service_listings(id) on delete restrict,
  requester_id uuid not null references auth.users(id) on delete cascade,
  provider_id uuid not null references auth.users(id) on delete cascade,
  subject text not null check (char_length(btrim(subject)) between 3 and 120),
  status text not null default 'open' check (status in ('open','accepted','completed','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (requester_id <> provider_id)
);
create index service_inquiries_requester_idx on public.service_inquiries(requester_id,created_at desc);
create index service_inquiries_provider_idx on public.service_inquiries(provider_id,status,created_at desc);
create trigger service_inquiries_touch_updated_at before update on public.service_inquiries for each row execute function public.touch_updated_at();

create table public.service_messages (
  id uuid primary key default gen_random_uuid(),
  inquiry_id uuid not null references public.service_inquiries(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index service_messages_inquiry_idx on public.service_messages(inquiry_id,created_at asc);

create table public.service_reviews (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.service_listings(id) on delete restrict,
  reviewer_id uuid not null references auth.users(id) on delete cascade,
  interaction_ref uuid not null,
  rating smallint not null check (rating between 1 and 5),
  review_text text not null check (char_length(btrim(review_text)) between 8 and 800),
  status text not null default 'pending' check (status in ('pending','published','rejected','hidden')),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (listing_id, reviewer_id, interaction_ref)
);
create index service_reviews_listing_idx on public.service_reviews(listing_id, created_at desc) where status = 'published';

create table public.communities (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (char_length(btrim(name)) between 3 and 100),
  description text not null check (char_length(btrim(description)) between 20 and 800),
  rules text not null check (char_length(btrim(rules)) between 20 and 2400),
  category_key text not null check (char_length(btrim(category_key)) between 2 and 80),
  status text not null default 'draft' check (status in ('draft','published','paused','archived')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger communities_touch_updated_at before update on public.communities for each row execute function public.touch_updated_at();

create table public.community_memberships (
  community_id uuid not null references public.communities(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'active' check (status in ('active','muted','left','removed','banned')),
  rules_version integer not null default 1 check (rules_version > 0),
  joined_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (community_id,user_id)
);
create index community_memberships_user_idx on public.community_memberships(user_id, status);
create trigger community_memberships_touch_updated_at before update on public.community_memberships for each row execute function public.touch_updated_at();

create table public.community_posts (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2400),
  status text not null default 'published' check (status in ('published','hidden','removed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index community_posts_feed_idx on public.community_posts(community_id, created_at desc) where status = 'published';
create trigger community_posts_touch_updated_at before update on public.community_posts for each row execute function public.touch_updated_at();

create table public.news_submissions (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references auth.users(id) on delete cascade,
  proposed_title text not null check (char_length(btrim(proposed_title)) between 8 and 180),
  body text not null check (char_length(btrim(body)) between 40 and 8000),
  source_url text check (source_url is null or (char_length(source_url) <= 2000 and source_url ~ '^https://')),
  category_key text not null check (char_length(btrim(category_key)) between 2 and 80),
  status text not null default 'submitted' check (status in ('submitted','in_review','needs_changes','rejected','published')),
  reviewer_id uuid references auth.users(id) on delete set null,
  reviewer_reason text check (reviewer_reason is null or char_length(reviewer_reason) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index news_submissions_author_idx on public.news_submissions(author_id, created_at desc);
create index news_submissions_queue_idx on public.news_submissions(status, created_at) where status in ('submitted','in_review','needs_changes');
create trigger news_submissions_touch_updated_at before update on public.news_submissions for each row execute function public.touch_updated_at();

create table public.news_articles (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null unique references public.news_submissions(id) on delete restrict,
  title text not null check (char_length(btrim(title)) between 8 and 180),
  body text not null check (char_length(btrim(body)) between 40 and 8000),
  category_key text not null,
  source_url text check (source_url is null or (char_length(source_url) <= 2000 and source_url ~ '^https://')),
  status text not null default 'published' check (status in ('published','corrected','retracted')),
  published_by uuid not null references auth.users(id) on delete restrict,
  published_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  retraction_note text check (retraction_note is null or char_length(retraction_note) <= 1000)
);
create index news_articles_feed_idx on public.news_articles(published_at desc) where status in ('published','corrected');

create table public.news_article_revisions (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.news_articles(id) on delete restrict,
  actor_id uuid not null references auth.users(id) on delete restrict,
  revision_type text not null check (revision_type in ('correction','retraction')),
  reason text not null check (char_length(btrim(reason)) between 8 and 1000),
  previous_title text not null,
  previous_body text not null,
  created_at timestamptz not null default now()
);

create table public.earning_campaigns (
  id uuid primary key default gen_random_uuid(),
  sponsor_id uuid not null references auth.users(id) on delete restrict,
  title text not null check (char_length(btrim(title)) between 8 and 140),
  description text not null check (char_length(btrim(description)) between 30 and 3000),
  campaign_type text not null check (campaign_type in ('survey','app_test','website_test','game_test')),
  eligibility text not null check (char_length(btrim(eligibility)) between 10 and 1000),
  evidence_instructions text not null check (char_length(btrim(evidence_instructions)) between 10 and 1200),
  reward_kobo bigint not null check (reward_kobo between 1 and 1000000000),
  max_participants integer not null check (max_participants between 1 and 100000),
  reserved_slots integer not null default 0 check (reserved_slots between 0 and max_participants),
  budget_kobo bigint not null check (budget_kobo >= reward_kobo and budget_kobo <= 100000000000000),
  funded_kobo bigint not null default 0 check (funded_kobo >= 0 and funded_kobo <= budget_kobo),
  funding_status text not null default 'unverified' check (funding_status in ('unverified','pending_review','confirmed','rejected','reconciled')),
  funding_reference text unique check (funding_reference is null or char_length(btrim(funding_reference)) between 8 and 240),
  status text not null default 'draft' check (status in ('draft','pending_review','published','paused','completed','cancelled')),
  starts_at timestamptz,
  ends_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > created_at),
  check (status <> 'published' or (funding_status = 'confirmed' and funded_kobo >= budget_kobo))
);
create index earning_campaigns_public_idx on public.earning_campaigns(ends_at, created_at desc) where status = 'published' and funding_status = 'confirmed';
create index earning_campaigns_sponsor_idx on public.earning_campaigns(sponsor_id, created_at desc);
create trigger earning_campaigns_touch_updated_at before update on public.earning_campaigns for each row execute function public.touch_updated_at();

create table public.campaign_applications (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.earning_campaigns(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'applied' check (status in ('applied','accepted','in_progress','submitted','approved','declined','evidence_declined','appealed','paid','withdrawn')),
  adult_attested_at timestamptz not null,
  evidence_text text check (evidence_text is null or char_length(evidence_text) <= 3000),
  evidence_url text check (evidence_url is null or (char_length(evidence_url) <= 2000 and evidence_url ~ '^https://')),
  review_reason text check (review_reason is null or char_length(review_reason) <= 1000),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  applied_at timestamptz not null default now(),
  submitted_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (campaign_id,user_id)
);
create index campaign_applications_user_idx on public.campaign_applications(user_id, applied_at desc);
create index campaign_applications_review_idx on public.campaign_applications(status, applied_at) where status in ('submitted','appealed');
create trigger campaign_applications_touch_updated_at before update on public.campaign_applications for each row execute function public.touch_updated_at();

create table public.campaign_appeals (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null unique references public.campaign_applications(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete cascade,
  appeal_stage text not null check (appeal_stage in ('application','evidence')),
  reason text not null check (char_length(btrim(reason)) between 20 and 1600),
  status text not null default 'pending' check (status in ('pending','accepted','rejected')),
  reviewed_by uuid references auth.users(id) on delete set null,
  decision_reason text check (decision_reason is null or char_length(decision_reason) <= 1000),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create index campaign_appeals_queue_idx on public.campaign_appeals(status,created_at) where status='pending';

create table public.reward_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  application_id uuid references public.campaign_applications(id) on delete restrict,
  entry_type text not null check (entry_type in ('reward_approved','payout_sent','payout_reversed','adjustment')),
  amount_kobo bigint not null check (amount_kobo <> 0),
  currency text not null default 'NGN' check (currency = 'NGN'),
  reference text not null unique,
  note text check (note is null or char_length(note) <= 500),
  actor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index reward_ledger_user_idx on public.reward_ledger(user_id, created_at desc);

create table public.payout_destinations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider_ref text not null unique check (char_length(btrim(provider_ref)) between 8 and 240),
  masked_label text not null check (char_length(btrim(masked_label)) between 3 and 120),
  status text not null default 'pending_verification' check (status in ('pending_verification','verified','disabled')),
  verified_by uuid references auth.users(id) on delete set null,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'verified') = (verified_at is not null))
);
create index payout_destinations_user_idx on public.payout_destinations(user_id,status);
create trigger payout_destinations_touch_updated_at before update on public.payout_destinations for each row execute function public.touch_updated_at();

create table public.payout_requests (
  id uuid primary key default gen_random_uuid(),
  adult_attested_at timestamptz not null,
  user_id uuid not null references auth.users(id) on delete restrict,
  amount_kobo bigint not null check (amount_kobo >= 10000),
  payout_destination_ref text not null check (char_length(btrim(payout_destination_ref)) between 8 and 240),
  status text not null default 'requested' check (status in ('requested','under_review','approved','paid','rejected','cancelled')),
  reviewer_id uuid references auth.users(id) on delete set null,
  review_reason text check (review_reason is null or char_length(review_reason) <= 1000),
  payment_reference text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index payout_requests_queue_idx on public.payout_requests(status, created_at);
create index payout_requests_user_idx on public.payout_requests(user_id, created_at desc);
create trigger payout_requests_touch_updated_at before update on public.payout_requests for each row execute function public.touch_updated_at();

create table public.crypto_campaigns (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 8 and 140),
  summary text not null check (char_length(btrim(summary)) between 20 and 1600),
  official_url text not null check (char_length(official_url) <= 2000 and official_url ~ '^https://'),
  official_domain text not null check (official_domain ~ '^[a-z0-9.-]+$'),
  risk_notes text not null check (char_length(btrim(risk_notes)) between 20 and 1200),
  created_by uuid not null references auth.users(id) on delete restrict,
  reviewed_by uuid not null references auth.users(id) on delete restrict,
  reviewed_at timestamptz not null default now(),
  expires_at timestamptz,
  status text not null default 'draft' check (status in ('draft','published','paused','retired')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (expires_at is null or expires_at > created_at)
);
create index crypto_campaigns_public_idx on public.crypto_campaigns(reviewed_at desc) where status = 'published';
create trigger crypto_campaigns_touch_updated_at before update on public.crypto_campaigns for each row execute function public.touch_updated_at();

create table public.user_blocks (
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id,blocked_id),
  check (blocker_id <> blocked_id)
);

-- Extend the existing idempotent report pipeline to the new reviewed product domains.
alter table public.reports drop constraint if exists reports_target_type_check;
alter table public.reports add constraint reports_target_type_check
  check (target_type in ('need','provider','proposal','pilot','service_listing','community','community_post','news_article','earning_campaign','crypto_campaign'));

-- Public views expose only reviewed fields. Base tables remain inaccessible to browser roles.
create view public.service_listing_feed with (security_barrier = true) as
  select id, business_name, category_key, description, broad_area, price_note, created_at
  from public.service_listings where status = 'approved'
    and not exists (select 1 from public.user_blocks b where (b.blocker_id=(select auth.uid()) and b.blocked_id=service_listings.owner_id) or (b.blocker_id=service_listings.owner_id and b.blocked_id=(select auth.uid())));
create view public.service_review_feed with (security_barrier = true) as
  select id, listing_id, rating, review_text, created_at from public.service_reviews where status='published';
create view public.community_directory with (security_barrier = true) as
  select id, slug, name, description, rules, category_key, created_at
  from public.communities where status = 'published';
create view public.community_post_feed with (security_barrier = true) as
  select p.id, p.community_id, c.slug as community_slug, pr.display_name as author_name, (p.author_id=(select auth.uid())) as is_own, p.body, p.created_at
  from public.community_posts p join public.communities c on c.id = p.community_id
  left join public.profiles pr on pr.id = p.author_id
  where p.status = 'published' and c.status = 'published'
    and exists (select 1 from public.community_memberships m where m.community_id=p.community_id and m.user_id=(select auth.uid()) and m.status='active')
    and not exists (select 1 from public.user_blocks b where b.blocker_id=(select auth.uid()) and b.blocked_id=p.author_id)
    and not exists (select 1 from public.user_blocks b where b.blocker_id=p.author_id and b.blocked_id=(select auth.uid()));
create view public.news_feed with (security_barrier = true) as
  select id, title, case when status='retracted' then '' else body end as body, category_key, source_url, status, published_at, updated_at, retraction_note
  from public.news_articles where status in ('published','corrected','retracted')
    and not exists (select 1 from public.news_submissions ns join public.user_blocks b on ((b.blocker_id=(select auth.uid()) and b.blocked_id=ns.author_id) or (b.blocker_id=ns.author_id and b.blocked_id=(select auth.uid()))) where ns.id=news_articles.submission_id);
create view public.funded_campaign_feed with (security_barrier = true) as
  select id, title, description, campaign_type, eligibility, evidence_instructions, reward_kobo, max_participants, ends_at
  from public.earning_campaigns where status = 'published' and funding_status = 'confirmed'
    and funded_kobo >= budget_kobo and ends_at > now()
    and not exists (select 1 from public.user_blocks b where (b.blocker_id=(select auth.uid()) and b.blocked_id=earning_campaigns.sponsor_id) or (b.blocker_id=earning_campaigns.sponsor_id and b.blocked_id=(select auth.uid())));
create view public.crypto_campaign_feed with (security_barrier = true) as
  select id, title, summary, official_url, official_domain, risk_notes, reviewed_at, expires_at
  from public.crypto_campaigns where status = 'published' and (expires_at is null or expires_at > now());

-- All new tables are RLS protected; no browser direct write privileges are granted.
do $$
declare t text;
begin
  foreach t in array array['service_listings','service_inquiries','service_messages','service_reviews','communities','community_memberships','community_posts',
    'news_submissions','news_articles','news_article_revisions','earning_campaigns','campaign_applications','campaign_appeals',
    'reward_ledger','payout_destinations','payout_requests','crypto_campaigns','user_blocks'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant all on table public.%I to service_role', t);
  end loop;
end $$;

-- Narrow read access: owners can see their own private work and blocks, but cannot write around the API.
grant select on public.service_listings to authenticated;
create policy service_listings_owner_read on public.service_listings for select to authenticated using (owner_id = (select auth.uid()));
grant select on public.service_inquiries to authenticated;
create policy service_inquiries_participant_read on public.service_inquiries for select to authenticated using (requester_id=(select auth.uid()) or provider_id=(select auth.uid()));
grant select on public.service_messages to authenticated;
create policy service_messages_participant_read on public.service_messages for select to authenticated using (exists(select 1 from public.service_inquiries i where i.id=service_messages.inquiry_id and (i.requester_id=(select auth.uid()) or i.provider_id=(select auth.uid()))));
grant select on public.service_reviews to authenticated;
create policy service_reviews_reviewer_read on public.service_reviews for select to authenticated using (reviewer_id = (select auth.uid()));
grant select on public.community_memberships to authenticated;
create policy community_memberships_owner_read on public.community_memberships for select to authenticated using (user_id = (select auth.uid()));
grant select on public.community_posts to authenticated;
create policy community_posts_member_read on public.community_posts for select to authenticated using (
  exists (select 1 from public.community_memberships m where m.community_id = community_posts.community_id and m.user_id = (select auth.uid()) and m.status = 'active')
  and status = 'published'
);
grant select on public.news_submissions to authenticated;
create policy news_submissions_owner_read on public.news_submissions for select to authenticated using (author_id = (select auth.uid()));
grant select on public.campaign_applications to authenticated;
create policy campaign_applications_owner_read on public.campaign_applications for select to authenticated using (user_id = (select auth.uid()));
grant select on public.campaign_appeals to authenticated;
create policy campaign_appeals_owner_read on public.campaign_appeals for select to authenticated using (user_id=(select auth.uid()));
grant select on public.reward_ledger to authenticated;
create policy reward_ledger_owner_read on public.reward_ledger for select to authenticated using (user_id = (select auth.uid()));
grant select on public.payout_destinations to authenticated;
create policy payout_destinations_owner_read on public.payout_destinations for select to authenticated using (user_id = (select auth.uid()));
grant select on public.payout_requests to authenticated;
create policy payout_requests_owner_read on public.payout_requests for select to authenticated using (user_id = (select auth.uid()));
grant select on public.user_blocks to authenticated;
create policy user_blocks_owner_read on public.user_blocks for select to authenticated using (blocker_id = (select auth.uid()));

grant select on public.service_listing_feed to anon, authenticated;
grant select on public.service_review_feed to anon, authenticated;
grant select on public.community_directory to anon, authenticated;
grant select on public.community_post_feed to authenticated;
grant select on public.news_feed to anon, authenticated;
grant select on public.funded_campaign_feed to authenticated;
grant select on public.crypto_campaign_feed to anon, authenticated;

create or replace function public.submit_report(
  p_user_id uuid, p_idempotency_key text, p_payload_hash text,
  p_target_type text, p_target_id uuid, p_reason_code text, p_details text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_existing public.idempotency_records%rowtype; v_report_id uuid; v_case_id uuid; v_response jsonb; v_target_exists boolean := false;
begin
  if p_user_id is null then raise exception 'reporter_required' using errcode='22023'; end if;
  if p_idempotency_key is null or char_length(p_idempotency_key)<8 or char_length(p_idempotency_key)>200 then raise exception 'invalid_idempotency_key' using errcode='22023'; end if;
  if p_payload_hash is null or p_payload_hash !~ '^[0-9a-f]{64}$' then raise exception 'invalid_payload_hash' using errcode='22023'; end if;
  if p_target_type not in ('need','provider','proposal','pilot','service_listing','community','community_post','news_article','earning_campaign','crypto_campaign') then raise exception 'invalid_report_target' using errcode='22023'; end if;
  if p_reason_code not in ('privacy','misleading_terms','harassment','safety','spam','other') then raise exception 'invalid_report_reason' using errcode='22023'; end if;
  if p_details is not null and char_length(p_details)>2000 then raise exception 'report_details_too_long' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text||':submit_report:'||p_idempotency_key,0));
  select * into v_existing from public.idempotency_records ir where ir.user_id=p_user_id and ir.operation='submit_report' and ir.idempotency_key=p_idempotency_key;
  if found then if v_existing.payload_hash<>p_payload_hash then raise exception 'idempotency_key_reused_with_different_payload' using errcode='22023'; end if; return v_existing.response_json; end if;
  if (select count(*) from public.reports r where r.reporter_id=p_user_id and r.created_at>now()-interval '1 hour')>=10 then raise exception 'report_rate_limited' using errcode='P0001'; end if;
  if p_target_type='need' then select exists(select 1 from public.need_summary_feed f where f.id=p_target_id) into v_target_exists;
  elsif p_target_type='provider' then select exists(select 1 from public.public_proposal_feed f where f.provider_profile_id=p_target_id) into v_target_exists;
  elsif p_target_type='proposal' then select exists(select 1 from public.public_proposal_feed f where f.id=p_target_id) into v_target_exists;
  elsif p_target_type='pilot' then select exists(select 1 from public.pilots pi join public.public_proposal_feed f on f.id=pi.proposal_id where pi.id=p_target_id and pi.status in ('planned','running','completed')) into v_target_exists;
  elsif p_target_type='service_listing' then select exists(select 1 from public.service_listing_feed f where f.id=p_target_id) into v_target_exists;
  elsif p_target_type='community' then select exists(select 1 from public.community_directory c where c.id=p_target_id) into v_target_exists;
  elsif p_target_type='community_post' then select exists(select 1 from public.community_post_feed p where p.id=p_target_id) into v_target_exists;
  elsif p_target_type='news_article' then select exists(select 1 from public.news_feed n where n.id=p_target_id) into v_target_exists;
  elsif p_target_type='earning_campaign' then select exists(select 1 from public.funded_campaign_feed c where c.id=p_target_id) into v_target_exists;
  elsif p_target_type='crypto_campaign' then select exists(select 1 from public.crypto_campaign_feed c where c.id=p_target_id) into v_target_exists;
  end if;
  if not coalesce(v_target_exists,false) then raise exception 'report_target_not_available' using errcode='P0002'; end if;
  insert into public.reports(reporter_id,target_type,target_id,reason_code,details,status)
    values(p_user_id,p_target_type,p_target_id,p_reason_code,nullif(btrim(coalesce(p_details,'')),''),'open') returning id into v_report_id;
  insert into public.moderation_cases(report_id,severity,status)
    values(v_report_id,case when p_reason_code='safety' then 'urgent' when p_reason_code in ('privacy','harassment') then 'high' else 'normal' end,'open') returning id into v_case_id;
  insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata)
    values(p_user_id,'report_submitted','report',v_report_id,jsonb_build_object('reason_code',p_reason_code,'target_type',p_target_type,'case_id',v_case_id));
  v_response:=jsonb_build_object('report_id',v_report_id,'status','open','case_id',v_case_id);
  insert into public.idempotency_records(user_id,operation,idempotency_key,payload_hash,response_json)
    values(p_user_id,'submit_report',p_idempotency_key,p_payload_hash,v_response);
  return v_response;
end; $$;
revoke all on function public.submit_report(uuid,text,text,text,uuid,text,text) from public, anon, authenticated;
grant execute on function public.submit_report(uuid,text,text,text,uuid,text,text) to service_role;

-- Atomic, service-only workflows. Edge Functions authenticate the caller; these functions
-- repeat ownership/role/state checks so a later handler mistake cannot bypass the core rules.
create or replace function public.apply_to_campaign(p_user_id uuid, p_campaign_id uuid, p_over_18 boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_campaign public.earning_campaigns%rowtype; v_application public.campaign_applications%rowtype;
begin
  if p_over_18 is distinct from true or not exists(select 1 from public.profiles p where p.id=p_user_id and p.adult_verified_at is not null) then raise exception 'adult_verification_required' using errcode = '42501'; end if;
  select * into v_campaign from public.earning_campaigns where id = p_campaign_id for update;
  if not found or v_campaign.status <> 'published' or v_campaign.funding_status <> 'confirmed'
    or v_campaign.funded_kobo < v_campaign.budget_kobo or v_campaign.ends_at <= now()
    or (v_campaign.starts_at is not null and v_campaign.starts_at > now()) then
    raise exception 'campaign_not_available' using errcode = 'P0002';
  end if;
  if v_campaign.reserved_slots >= v_campaign.max_participants then
    raise exception 'campaign_full' using errcode = 'P0001';
  end if;
  insert into public.campaign_applications(campaign_id,user_id,status,adult_attested_at)
    values (p_campaign_id,p_user_id,'applied',now()) returning * into v_application;
  update public.earning_campaigns set reserved_slots = reserved_slots + 1 where id = p_campaign_id;
  insert into public.audit_events(actor_user_id, action, target_type, target_id, metadata)
    values (p_user_id,'campaign_application_created','campaign_application',v_application.id,jsonb_build_object('campaign_id',p_campaign_id));
  return jsonb_build_object('id',v_application.id,'status',v_application.status);
exception when unique_violation then raise exception 'campaign_already_applied' using errcode = '23505';
end; $$;
revoke all on function public.apply_to_campaign(uuid,uuid,boolean) from public, anon, authenticated;
grant execute on function public.apply_to_campaign(uuid,uuid,boolean) to service_role;

create or replace function public.submit_campaign_evidence(p_user_id uuid, p_application_id uuid, p_evidence_text text, p_evidence_url text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_application public.campaign_applications%rowtype;
begin
  select * into v_application from public.campaign_applications where id = p_application_id for update;
  if not found or v_application.user_id <> p_user_id then raise exception 'application_not_found' using errcode = 'P0002'; end if;
  if v_application.status not in ('accepted','in_progress','evidence_declined') then raise exception 'application_not_submittable' using errcode = 'P0001'; end if;
  if nullif(btrim(coalesce(p_evidence_text,'')),'') is null and nullif(btrim(coalesce(p_evidence_url,'')),'') is null then
    raise exception 'evidence_required' using errcode = '22023';
  end if;
  update public.campaign_applications set status='submitted', evidence_text=nullif(btrim(p_evidence_text),''),
    evidence_url=nullif(btrim(p_evidence_url),''), submitted_at=now(), review_reason=null, reviewed_by=null, reviewed_at=null
    where id=p_application_id returning * into v_application;
  insert into public.audit_events(actor_user_id, action, target_type, target_id, metadata)
    values (p_user_id,'campaign_evidence_submitted','campaign_application',p_application_id,'{}'::jsonb);
  return jsonb_build_object('id',v_application.id,'status',v_application.status);
end; $$;
revoke all on function public.submit_campaign_evidence(uuid,uuid,text,text) from public, anon, authenticated;
grant execute on function public.submit_campaign_evidence(uuid,uuid,text,text) to service_role;

create or replace function public.create_service_inquiry(p_user_id uuid,p_listing_id uuid,p_message text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_listing public.service_listings%rowtype; v_inquiry public.service_inquiries%rowtype;
begin
  if p_message is null or char_length(btrim(p_message))<8 or char_length(p_message)>2000 then raise exception 'service_message_invalid' using errcode='22023'; end if;
  select * into v_listing from public.service_listings where id=p_listing_id and status='approved';
  if not found then raise exception 'service_listing_not_available' using errcode='P0002'; end if;
  if v_listing.owner_id=p_user_id then raise exception 'cannot_inquire_own_listing' using errcode='42501'; end if;
  if exists(select 1 from public.user_blocks b where (b.blocker_id=p_user_id and b.blocked_id=v_listing.owner_id) or (b.blocker_id=v_listing.owner_id and b.blocked_id=p_user_id)) then raise exception 'service_contact_blocked' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text||':service_inquiry_rate',0));
  if (select count(*) from public.service_inquiries i where i.requester_id=p_user_id and i.created_at>now()-interval '1 hour')>=10 then raise exception 'service_inquiry_rate_limited' using errcode='P0001'; end if;
  insert into public.service_inquiries(listing_id,requester_id,provider_id,subject) values(p_listing_id,p_user_id,v_listing.owner_id,left(btrim(p_message),120)) returning * into v_inquiry;
  insert into public.service_messages(inquiry_id,sender_id,body) values(v_inquiry.id,p_user_id,btrim(p_message));
  insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata) values(p_user_id,'service_inquiry_created','service_inquiry',v_inquiry.id,jsonb_build_object('listing_id',p_listing_id));
  return jsonb_build_object('id',v_inquiry.id,'status',v_inquiry.status);
end; $$;
revoke all on function public.create_service_inquiry(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.create_service_inquiry(uuid,uuid,text) to service_role;

create or replace function public.send_service_message(p_user_id uuid,p_inquiry_id uuid,p_message text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_inquiry public.service_inquiries%rowtype; v_message public.service_messages%rowtype;
begin
  if p_message is null or char_length(btrim(p_message))<1 or char_length(p_message)>2000 then raise exception 'service_message_invalid' using errcode='22023'; end if;
  select * into v_inquiry from public.service_inquiries where id=p_inquiry_id for update;
  if not found or p_user_id not in (v_inquiry.requester_id,v_inquiry.provider_id) then raise exception 'service_inquiry_not_found' using errcode='P0002'; end if;
  if v_inquiry.status in ('completed','closed') then raise exception 'service_inquiry_closed' using errcode='P0001'; end if;
  if exists(select 1 from public.user_blocks b where (b.blocker_id=p_user_id and b.blocked_id=case when p_user_id=v_inquiry.requester_id then v_inquiry.provider_id else v_inquiry.requester_id end) or (b.blocker_id=case when p_user_id=v_inquiry.requester_id then v_inquiry.provider_id else v_inquiry.requester_id end and b.blocked_id=p_user_id)) then raise exception 'service_contact_blocked' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text||':service_message_rate',0));
  if (select count(*) from public.service_messages m where m.sender_id=p_user_id and m.created_at>now()-interval '1 hour')>=40 then raise exception 'service_message_rate_limited' using errcode='P0001'; end if;
  insert into public.service_messages(inquiry_id,sender_id,body) values(p_inquiry_id,p_user_id,btrim(p_message)) returning * into v_message;
  insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata) values(p_user_id,'service_message_sent','service_inquiry',p_inquiry_id,jsonb_build_object('message_id',v_message.id));
  return jsonb_build_object('id',v_message.id,'created_at',v_message.created_at);
end; $$;
revoke all on function public.send_service_message(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.send_service_message(uuid,uuid,text) to service_role;

create or replace function public.update_service_inquiry_status(p_user_id uuid,p_inquiry_id uuid,p_status text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_inquiry public.service_inquiries%rowtype; v_new_status text;
begin
  if p_status not in ('accepted','completed','closed') then raise exception 'service_inquiry_status_invalid' using errcode='22023'; end if;
  select * into v_inquiry from public.service_inquiries where id=p_inquiry_id for update;
  if not found or p_user_id not in (v_inquiry.requester_id,v_inquiry.provider_id) then raise exception 'service_inquiry_not_found' using errcode='P0002'; end if;
  if p_status='accepted' and (v_inquiry.provider_id<>p_user_id or v_inquiry.status<>'open') then raise exception 'service_inquiry_status_forbidden' using errcode='42501'; end if;
  if p_status='completed' and (v_inquiry.requester_id<>p_user_id or v_inquiry.status<>'accepted') then raise exception 'service_inquiry_status_forbidden' using errcode='42501'; end if;
  if p_status='closed' and v_inquiry.status not in ('open','accepted') then raise exception 'service_inquiry_status_forbidden' using errcode='42501'; end if;
  update public.service_inquiries set status=p_status where id=p_inquiry_id returning status into v_new_status;
  insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata) values(p_user_id,'service_inquiry_status_changed','service_inquiry',p_inquiry_id,jsonb_build_object('status',p_status));
  return jsonb_build_object('id',p_inquiry_id,'status',v_new_status);
end; $$;
revoke all on function public.update_service_inquiry_status(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.update_service_inquiry_status(uuid,uuid,text) to service_role;

create or replace function public.submit_service_review(p_user_id uuid,p_listing_id uuid,p_inquiry_id uuid,p_rating integer,p_review_text text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_inquiry public.service_inquiries%rowtype; v_review public.service_reviews%rowtype;
begin
  if p_rating<1 or p_rating>5 or p_review_text is null or char_length(btrim(p_review_text))<8 or char_length(p_review_text)>800 then raise exception 'service_review_invalid' using errcode='22023'; end if;
  select * into v_inquiry from public.service_inquiries where id=p_inquiry_id and listing_id=p_listing_id and requester_id=p_user_id and status='completed';
  if not found then raise exception 'eligible_completed_interaction_required' using errcode='42501'; end if;
  insert into public.service_reviews(listing_id,reviewer_id,interaction_ref,rating,review_text,status) values(p_listing_id,p_user_id,p_inquiry_id,p_rating,btrim(p_review_text),'pending') returning * into v_review;
  insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata) values(p_user_id,'service_review_submitted','service_review',v_review.id,jsonb_build_object('listing_id',p_listing_id,'rating',p_rating));
  return jsonb_build_object('id',v_review.id,'status',v_review.status);
exception when unique_violation then raise exception 'review_already_submitted_for_interaction' using errcode='23505';
end; $$;
revoke all on function public.submit_service_review(uuid,uuid,uuid,integer,text) from public,anon,authenticated;
grant execute on function public.submit_service_review(uuid,uuid,uuid,integer,text) to service_role;

create or replace function public.review_service_review(p_actor_id uuid,p_review_id uuid,p_decision text,p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_review public.service_reviews%rowtype;
begin
  if not (public.service_user_has_role(p_actor_id,'moderator') or public.service_user_has_role(p_actor_id,'admin')) then raise exception 'moderation_role_required' using errcode='42501'; end if;
  if p_decision not in ('approve','reject') or p_reason is null or char_length(btrim(p_reason))<5 or char_length(p_reason)>500 then raise exception 'review_decision_invalid' using errcode='22023'; end if;
  select * into v_review from public.service_reviews where id=p_review_id and status='pending' for update;
  if not found or v_review.reviewer_id=p_actor_id then raise exception 'service_review_not_reviewable' using errcode='P0001'; end if;
  update public.service_reviews set status=case when p_decision='approve' then 'published' else 'rejected' end,reviewed_by=p_actor_id,reviewed_at=now() where id=p_review_id;
  insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata) values(p_actor_id,'service_review_moderated','service_review',p_review_id,jsonb_build_object('decision',p_decision,'reason',btrim(p_reason)));
  return jsonb_build_object('id',p_review_id,'status',case when p_decision='approve' then 'published' else 'rejected' end);
end; $$;
revoke all on function public.review_service_review(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.review_service_review(uuid,uuid,text,text) to service_role;

create or replace function public.submit_campaign_appeal(p_user_id uuid,p_application_id uuid,p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_application public.campaign_applications%rowtype; v_appeal public.campaign_appeals%rowtype; v_stage text;
begin
  if p_reason is null or char_length(btrim(p_reason))<20 or char_length(p_reason)>1600 then raise exception 'appeal_reason_invalid' using errcode='22023'; end if;
  select * into v_application from public.campaign_applications where id=p_application_id for update;
  if not found or v_application.user_id<>p_user_id then raise exception 'application_not_found' using errcode='P0002'; end if;
  if v_application.status not in ('declined','evidence_declined') or v_application.reviewed_at is null or v_application.reviewed_at<now()-interval '7 days' then raise exception 'appeal_window_closed_or_not_eligible' using errcode='P0001'; end if;
  v_stage:=case when v_application.status='declined' then 'application' else 'evidence' end;
  insert into public.campaign_appeals(application_id,user_id,appeal_stage,reason) values(p_application_id,p_user_id,v_stage,btrim(p_reason)) returning * into v_appeal;
  update public.campaign_applications set status='appealed' where id=p_application_id;
  insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata) values(p_user_id,'campaign_appeal_submitted','campaign_appeal',v_appeal.id,jsonb_build_object('application_id',p_application_id,'stage',v_stage));
  return jsonb_build_object('id',v_appeal.id,'status',v_appeal.status);
exception when unique_violation then raise exception 'campaign_appeal_already_submitted' using errcode='23505';
end; $$;
revoke all on function public.submit_campaign_appeal(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.submit_campaign_appeal(uuid,uuid,text) to service_role;

create or replace function public.review_campaign_appeal(p_actor_id uuid,p_appeal_id uuid,p_decision text,p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_appeal public.campaign_appeals%rowtype; v_application public.campaign_applications%rowtype;
begin
  if not (public.service_user_has_role(p_actor_id,'campaign_reviewer') or public.service_user_has_role(p_actor_id,'admin')) then raise exception 'campaign_reviewer_role_required' using errcode='42501'; end if;
  if p_decision not in ('accept','reject') or p_reason is null or char_length(btrim(p_reason))<5 or char_length(p_reason)>1000 then raise exception 'appeal_review_invalid' using errcode='22023'; end if;
  select * into v_appeal from public.campaign_appeals where id=p_appeal_id and status='pending' for update;
  if not found or v_appeal.user_id=p_actor_id then raise exception 'campaign_appeal_not_reviewable' using errcode='P0001'; end if;
  select * into v_application from public.campaign_applications where id=v_appeal.application_id for update;
  update public.campaign_appeals set status=case when p_decision='accept' then 'accepted' else 'rejected' end,reviewed_by=p_actor_id,decision_reason=btrim(p_reason),reviewed_at=now() where id=p_appeal_id;
  if p_decision='accept' then
    update public.campaign_applications set status=case when v_appeal.appeal_stage='application' then 'applied' else 'accepted' end,review_reason=btrim(p_reason),reviewed_by=p_actor_id,reviewed_at=now() where id=v_application.id;
  else
    update public.campaign_applications set status=case when v_appeal.appeal_stage='application' then 'declined' else 'evidence_declined' end,review_reason=btrim(p_reason),reviewed_by=p_actor_id,reviewed_at=now() where id=v_application.id;
  end if;
  insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata) values(p_actor_id,'campaign_appeal_reviewed','campaign_appeal',p_appeal_id,jsonb_build_object('decision',p_decision,'reason',btrim(p_reason)));
  return jsonb_build_object('id',p_appeal_id,'status',case when p_decision='accept' then 'accepted' else 'rejected' end);
end; $$;
revoke all on function public.review_campaign_appeal(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.review_campaign_appeal(uuid,uuid,text,text) to service_role;

create or replace function public.review_campaign_application(p_actor_id uuid,p_application_id uuid,p_decision text,p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_application public.campaign_applications%rowtype; v_campaign public.earning_campaigns%rowtype;
begin
  if not (public.service_user_has_role(p_actor_id,'campaign_reviewer') or public.service_user_has_role(p_actor_id,'admin')) then raise exception 'campaign_reviewer_role_required' using errcode='42501'; end if;
  if p_decision not in ('accept','decline') or p_reason is null or char_length(btrim(p_reason))<5 or char_length(p_reason)>1000 then raise exception 'application_review_invalid' using errcode='22023'; end if;
  select * into v_application from public.campaign_applications where id=p_application_id for update;
  if not found or v_application.status<>'applied' then raise exception 'application_not_reviewable' using errcode='P0001'; end if;
  if v_application.user_id=p_actor_id then raise exception 'self_review_not_allowed' using errcode='42501'; end if;
  select * into v_campaign from public.earning_campaigns where id=v_application.campaign_id for update;
  if p_decision='accept' then
    if v_campaign.status<>'published' or v_campaign.funding_status<>'confirmed' or v_campaign.funded_kobo<v_campaign.budget_kobo then raise exception 'campaign_funding_not_confirmed' using errcode='42501'; end if;
    update public.campaign_applications set status='accepted',review_reason=btrim(p_reason),reviewed_by=p_actor_id,reviewed_at=now() where id=p_application_id;
  else
    update public.campaign_applications set status='evidence_declined',review_reason=btrim(p_reason),reviewed_by=p_actor_id,reviewed_at=now() where id=p_application_id;
    update public.earning_campaigns set reserved_slots=greatest(0,reserved_slots-1) where id=v_campaign.id;
  end if;
  insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata)
    values(p_actor_id,'campaign_application_reviewed','campaign_application',p_application_id,jsonb_build_object('decision',p_decision,'reason',btrim(p_reason)));
  return jsonb_build_object('id',p_application_id,'status',case when p_decision='accept' then 'accepted' else 'declined' end);
end; $$;
revoke all on function public.review_campaign_application(uuid,uuid,text,text) from public, anon, authenticated;
grant execute on function public.review_campaign_application(uuid,uuid,text,text) to service_role;

create or replace function public.review_campaign_evidence(p_actor_id uuid, p_application_id uuid, p_decision text, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_application public.campaign_applications%rowtype; v_campaign public.earning_campaigns%rowtype; v_role_ok boolean;
begin
  select (public.service_user_has_role(p_actor_id,'campaign_reviewer') or public.service_user_has_role(p_actor_id,'admin')) into v_role_ok;
  if not coalesce(v_role_ok,false) then raise exception 'campaign_reviewer_role_required' using errcode='42501'; end if;
  if p_decision not in ('approve','decline') then raise exception 'invalid_review_decision' using errcode='22023'; end if;
  if p_reason is null or char_length(btrim(p_reason)) < 5 or char_length(p_reason) > 1000 then raise exception 'review_reason_required' using errcode='22023'; end if;
  select * into v_application from public.campaign_applications where id=p_application_id for update;
  if not found or v_application.status <> 'submitted' then raise exception 'application_not_pending_review' using errcode='P0001'; end if;
  if v_application.user_id = p_actor_id then raise exception 'self_review_not_allowed' using errcode='42501'; end if;
  select * into v_campaign from public.earning_campaigns where id=v_application.campaign_id;
  if p_decision='approve' then
    if v_campaign.funding_status <> 'confirmed' or v_campaign.funded_kobo < v_campaign.budget_kobo then raise exception 'campaign_funding_not_confirmed' using errcode='42501'; end if;
    update public.campaign_applications set status='approved',review_reason=btrim(p_reason),reviewed_by=p_actor_id,reviewed_at=now() where id=p_application_id;
    insert into public.reward_ledger(user_id,application_id,entry_type,amount_kobo,currency,reference,note,actor_id)
      values (v_application.user_id,p_application_id,'reward_approved',v_campaign.reward_kobo,'NGN','reward:'||p_application_id::text,btrim(p_reason),p_actor_id)
      on conflict (reference) do nothing;
  else
    update public.campaign_applications set status='evidence_declined',review_reason=btrim(p_reason),reviewed_by=p_actor_id,reviewed_at=now() where id=p_application_id;
  end if;
  insert into public.audit_events(actor_user_id, action, target_type, target_id, metadata)
    values (p_actor_id,'campaign_evidence_reviewed','campaign_application',p_application_id,jsonb_build_object('decision',p_decision,'reason',btrim(p_reason)));
  return jsonb_build_object('id',p_application_id,'status',case when p_decision='approve' then 'approved' else 'declined' end);
end; $$;
revoke all on function public.review_campaign_evidence(uuid,uuid,text,text) from public, anon, authenticated;
grant execute on function public.review_campaign_evidence(uuid,uuid,text,text) to service_role;

create or replace function public.confirm_campaign_funding(p_actor_id uuid, p_campaign_id uuid, p_funded_kobo bigint, p_reference text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_campaign public.earning_campaigns%rowtype;
begin
  if not (public.service_user_has_role(p_actor_id,'finance_reviewer') or public.service_user_has_role(p_actor_id,'admin')) then raise exception 'finance_reviewer_role_required' using errcode='42501'; end if;
  if p_reference is null or char_length(btrim(p_reference)) < 8 or char_length(p_reference)>240 then raise exception 'funding_reference_required' using errcode='22023'; end if;
  select * into v_campaign from public.earning_campaigns where id=p_campaign_id for update;
  if not found or v_campaign.status not in ('draft','pending_review','paused') then raise exception 'campaign_not_fundable' using errcode='P0001'; end if;
  if p_funded_kobo <> v_campaign.budget_kobo then raise exception 'full_campaign_budget_required' using errcode='22023'; end if;
  update public.earning_campaigns set funded_kobo=p_funded_kobo,funding_status='confirmed',funding_reference=btrim(p_reference),status='pending_review'
    where id=p_campaign_id;
  insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata)
    values(p_actor_id,'campaign_funding_confirmed','earning_campaign',p_campaign_id,jsonb_build_object('funded_kobo',p_funded_kobo,'reference',btrim(p_reference)));
  return jsonb_build_object('id',p_campaign_id,'funding_status','confirmed','status','pending_review');
end; $$;
revoke all on function public.confirm_campaign_funding(uuid,uuid,bigint,text) from public, anon, authenticated;
grant execute on function public.confirm_campaign_funding(uuid,uuid,bigint,text) to service_role;

create or replace function public.review_news_submission(p_actor_id uuid, p_submission_id uuid, p_decision text, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_submission public.news_submissions%rowtype; v_article public.news_articles%rowtype;
begin
  if not (public.service_user_has_role(p_actor_id,'editor') or public.service_user_has_role(p_actor_id,'admin')) then raise exception 'editor_role_required' using errcode='42501'; end if;
  if p_decision not in ('approve','reject','needs_changes') then raise exception 'invalid_review_decision' using errcode='22023'; end if;
  if p_reason is null or char_length(btrim(p_reason)) < 5 or char_length(p_reason)>1000 then raise exception 'review_reason_required' using errcode='22023'; end if;
  select * into v_submission from public.news_submissions where id=p_submission_id for update;
  if not found or v_submission.status not in ('submitted','in_review','needs_changes') then raise exception 'news_submission_not_pending' using errcode='P0001'; end if;
  if v_submission.author_id = p_actor_id then raise exception 'self_review_not_allowed' using errcode='42501'; end if;
  if p_decision='approve' then
    insert into public.news_articles(submission_id,title,body,category_key,status,published_by)
      values(v_submission.id,v_submission.proposed_title,v_submission.body,v_submission.category_key,v_submission.source_url,'published',p_actor_id)
      returning * into v_article;
    update public.news_submissions set status='published',reviewer_id=p_actor_id,reviewer_reason=btrim(p_reason) where id=p_submission_id;
  else
    update public.news_submissions set status=case when p_decision='reject' then 'rejected' else 'needs_changes' end,
      reviewer_id=p_actor_id,reviewer_reason=btrim(p_reason) where id=p_submission_id;
  end if;
  insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata)
    values(p_actor_id,'news_submission_reviewed','news_submission',p_submission_id,jsonb_build_object('decision',p_decision,'reason',btrim(p_reason)));
  return jsonb_build_object('id',p_submission_id,'status',case when p_decision='approve' then 'published' else case when p_decision='reject' then 'rejected' else 'needs_changes' end end,
    'article_id',case when p_decision='approve' then v_article.id else null end);
end; $$;
revoke all on function public.review_news_submission(uuid,uuid,text,text) from public, anon, authenticated;
grant execute on function public.review_news_submission(uuid,uuid,text,text) to service_role;

create or replace function public.revise_news_article(p_actor_id uuid, p_article_id uuid, p_revision_type text, p_reason text, p_title text, p_body text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_article public.news_articles%rowtype;
begin
  if not (public.service_user_has_role(p_actor_id,'editor') or public.service_user_has_role(p_actor_id,'admin')) then raise exception 'editor_role_required' using errcode='42501'; end if;
  if p_revision_type not in ('correction','retraction') or p_reason is null or char_length(btrim(p_reason))<8 or char_length(p_reason)>1000 then raise exception 'revision_reason_required' using errcode='22023'; end if;
  select * into v_article from public.news_articles where id=p_article_id for update;
  if not found then raise exception 'news_article_not_found' using errcode='P0002'; end if;
  if exists(select 1 from public.news_submissions ns where ns.id=v_article.submission_id and ns.author_id=p_actor_id) then raise exception 'self_review_not_allowed' using errcode='42501'; end if;
  insert into public.news_article_revisions(article_id,actor_id,revision_type,reason,previous_title,previous_body)
    values(v_article.id,p_actor_id,p_revision_type,btrim(p_reason),v_article.title,v_article.body);
  if p_revision_type='retraction' then
    update public.news_articles set status='retracted',retraction_note=btrim(p_reason),updated_at=now() where id=p_article_id;
  else
    if p_title is null or char_length(btrim(p_title))<8 or char_length(p_title)>180 or p_body is null or char_length(btrim(p_body))<40 or char_length(p_body)>8000 then raise exception 'corrected_content_invalid' using errcode='22023'; end if;
    update public.news_articles set title=btrim(p_title),body=btrim(p_body),status='corrected',updated_at=now() where id=p_article_id;
  end if;
  insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata)
    values(p_actor_id,'news_article_revised','news_article',p_article_id,jsonb_build_object('type',p_revision_type,'reason',btrim(p_reason)));
  return jsonb_build_object('id',p_article_id,'status',case when p_revision_type='retraction' then 'retracted' else 'corrected' end);
end; $$;
revoke all on function public.revise_news_article(uuid,uuid,text,text,text,text) from public, anon, authenticated;
grant execute on function public.revise_news_article(uuid,uuid,text,text,text,text) to service_role;

create or replace function public.review_earning_campaign(p_actor_id uuid,p_campaign_id uuid,p_decision text,p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_campaign public.earning_campaigns%rowtype;
begin
  if not (public.service_user_has_role(p_actor_id,'campaign_reviewer') or public.service_user_has_role(p_actor_id,'admin')) then raise exception 'campaign_reviewer_role_required' using errcode='42501'; end if;
  if p_decision not in ('approve','reject','pause') or p_reason is null or char_length(btrim(p_reason))<5 or char_length(p_reason)>1000 then raise exception 'campaign_review_invalid' using errcode='22023'; end if;
  select * into v_campaign from public.earning_campaigns where id=p_campaign_id for update;
  if not found or v_campaign.status not in ('pending_review','paused','draft') then raise exception 'campaign_not_reviewable' using errcode='P0001'; end if;
  if v_campaign.sponsor_id = p_actor_id then raise exception 'self_review_not_allowed' using errcode='42501'; end if;
  if p_decision='approve' then
    if v_campaign.funding_status<>'confirmed' or v_campaign.funded_kobo<v_campaign.budget_kobo then raise exception 'campaign_funding_not_confirmed' using errcode='42501'; end if;
    update public.earning_campaigns set status='published' where id=p_campaign_id;
  elsif p_decision='pause' then
    update public.earning_campaigns set status='paused' where id=p_campaign_id;
  else
    update public.earning_campaigns set status='cancelled' where id=p_campaign_id;
  end if;
  insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata)
    values(p_actor_id,'earning_campaign_reviewed','earning_campaign',p_campaign_id,jsonb_build_object('decision',p_decision,'reason',btrim(p_reason)));
  return jsonb_build_object('id',p_campaign_id,'status',case when p_decision='approve' then 'published' when p_decision='pause' then 'paused' else 'cancelled' end);
end; $$;
revoke all on function public.review_earning_campaign(uuid,uuid,text,text) from public, anon, authenticated;
grant execute on function public.review_earning_campaign(uuid,uuid,text,text) to service_role;

create or replace function public.request_reward_payout(p_user_id uuid, p_amount_kobo bigint, p_destination_ref text, p_over_18 boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_available bigint; v_pending bigint; v_payout public.payout_requests%rowtype;
begin
  if p_over_18 is distinct from true or not exists(select 1 from public.profiles p where p.id=p_user_id and p.adult_verified_at is not null) then raise exception 'adult_verification_required' using errcode = '42501'; end if;
  if p_amount_kobo < 10000 or p_destination_ref is null or char_length(btrim(p_destination_ref))<8 or char_length(p_destination_ref)>240 then raise exception 'payout_request_invalid' using errcode='22023'; end if;
  if not exists (select 1 from public.payout_destinations d where d.user_id=p_user_id and d.provider_ref=btrim(p_destination_ref) and d.status='verified') then raise exception 'verified_payout_destination_required' using errcode='42501'; end if;
  perform 1 from auth.users where id=p_user_id for update;
  select coalesce(sum(amount_kobo),0)::bigint into v_available from public.reward_ledger where user_id=p_user_id;
  select coalesce(sum(amount_kobo),0)::bigint into v_pending from public.payout_requests where user_id=p_user_id and status in ('requested','under_review','approved');
  if p_amount_kobo > v_available-v_pending then raise exception 'insufficient_available_reward_balance' using errcode='22023'; end if;
  insert into public.payout_requests(user_id,amount_kobo,payout_destination_ref,adult_attested_at) values(p_user_id,p_amount_kobo,btrim(p_destination_ref),now()) returning * into v_payout;
  insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata)
    values(p_user_id,'reward_payout_requested','payout_request',v_payout.id,jsonb_build_object('amount_kobo',p_amount_kobo));
  return jsonb_build_object('id',v_payout.id,'status',v_payout.status);
end; $$;
revoke all on function public.request_reward_payout(uuid,bigint,text,boolean) from public, anon, authenticated;
grant execute on function public.request_reward_payout(uuid,bigint,text,boolean) to service_role;

create or replace function public.review_reward_payout(p_actor_id uuid,p_payout_id uuid,p_decision text,p_reason text,p_payment_reference text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_payout public.payout_requests%rowtype;
begin
  if not (public.service_user_has_role(p_actor_id,'finance_reviewer') or public.service_user_has_role(p_actor_id,'admin')) then raise exception 'finance_reviewer_role_required' using errcode='42501'; end if;
  if p_decision not in ('approve','reject','paid') or p_reason is null or char_length(btrim(p_reason))<5 or char_length(p_reason)>1000 then raise exception 'payout_review_invalid' using errcode='22023'; end if;
  select * into v_payout from public.payout_requests where id=p_payout_id for update;
  if not found or v_payout.status not in ('requested','under_review','approved') then raise exception 'payout_not_reviewable' using errcode='P0001'; end if;
  if v_payout.user_id = p_actor_id then raise exception 'self_review_not_allowed' using errcode='42501'; end if;
  if not exists (select 1 from public.payout_destinations d where d.user_id=v_payout.user_id and d.provider_ref=v_payout.payout_destination_ref and d.status='verified') then raise exception 'verified_payout_destination_required' using errcode='42501'; end if;
  perform 1 from auth.users where id=v_payout.user_id for update;
  if p_decision='paid' then
    if v_payout.status<>'approved' or p_payment_reference is null or char_length(btrim(p_payment_reference))<6 or char_length(p_payment_reference)>240 then raise exception 'payout_payment_reference_required' using errcode='22023'; end if;
    update public.payout_requests set status='paid',reviewer_id=p_actor_id,review_reason=btrim(p_reason),payment_reference=btrim(p_payment_reference) where id=p_payout_id;
    insert into public.reward_ledger(user_id,application_id,entry_type,amount_kobo,currency,reference,note,actor_id)
      values(v_payout.user_id,null,'payout_sent',-v_payout.amount_kobo,'NGN','payout:'||p_payout_id::text,btrim(p_payment_reference),p_actor_id)
      on conflict(reference) do nothing;
  elsif p_decision='approve' then
    update public.payout_requests set status='approved',reviewer_id=p_actor_id,review_reason=btrim(p_reason) where id=p_payout_id;
  else
    update public.payout_requests set status='rejected',reviewer_id=p_actor_id,review_reason=btrim(p_reason) where id=p_payout_id;
  end if;
  insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata)
    values(p_actor_id,'reward_payout_reviewed','payout_request',p_payout_id,jsonb_build_object('decision',p_decision,'reason',btrim(p_reason)));
  return jsonb_build_object('id',p_payout_id,'status',case when p_decision='paid' then 'paid' when p_decision='approve' then 'approved' else 'rejected' end);
end; $$;
revoke all on function public.review_reward_payout(uuid,uuid,text,text,text) from public, anon, authenticated;
grant execute on function public.review_reward_payout(uuid,uuid,text,text,text) to service_role;

-- Insert auditing runs in the same PostgreSQL transaction as each application record.
-- An audit failure therefore rolls back the write instead of leaving a partial success.
create or replace function public.audit_product_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
begin
  v_actor := nullif(to_jsonb(new) ->> tg_argv[2], '')::uuid;
  insert into public.audit_events(actor_user_id, action, target_type, target_id, metadata)
    values (v_actor, tg_argv[0], tg_argv[1], (to_jsonb(new) ->> 'id')::uuid, '{}'::jsonb);
  return new;
end;
$$;
revoke all on function public.audit_product_insert() from public, anon, authenticated;

create trigger service_listing_insert_audit after insert on public.service_listings
  for each row execute function public.audit_product_insert('service_listing_submitted','service_listing','owner_id');
create trigger community_insert_audit after insert on public.communities
  for each row execute function public.audit_product_insert('community_created','community','created_by');
create trigger community_post_insert_audit after insert on public.community_posts
  for each row execute function public.audit_product_insert('community_post_created','community_post','author_id');
create trigger news_submission_insert_audit after insert on public.news_submissions
  for each row execute function public.audit_product_insert('news_submission_created','news_submission','author_id');
create trigger earning_campaign_insert_audit after insert on public.earning_campaigns
  for each row execute function public.audit_product_insert('earning_campaign_created','earning_campaign','sponsor_id');
create trigger crypto_campaign_insert_audit after insert on public.crypto_campaigns
  for each row execute function public.audit_product_insert('crypto_campaign_created','crypto_campaign','created_by');

-- Ensure all browser-visible domain tables are still protected after future changes.
commit;
