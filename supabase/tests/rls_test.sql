-- pgTAP-oriented security smoke tests for `supabase test db`.
-- Run only after applying migrations to a local disposable Supabase database.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(45);

-- Stable fixtures; auth user trigger creates a requester profile and role for each.
insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, raw_user_meta_data, created_at, updated_at)
values
 ('10000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'signal-owner-test@example.invalid', 'not-a-real-password-hash', now(), '{"display_name":"Owner test"}'::jsonb, now(), now()),
 ('10000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'signal-other-test@example.invalid', 'not-a-real-password-hash', now(), '{}'::jsonb, now(), now()),
 ('10000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'signal-third-test@example.invalid', 'not-a-real-password-hash', now(), '{}'::jsonb, now(), now()),
 ('10000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'signal-fourth-test@example.invalid', 'not-a-real-password-hash', now(), '{}'::jsonb, now(), now()),
 ('10000000-0000-4000-8000-000000000005', 'authenticated', 'authenticated', 'signal-fifth-test@example.invalid', 'not-a-real-password-hash', now(), '{}'::jsonb, now(), now())
on conflict (id) do nothing;

select is((select count(*)::int from public.profiles where id = '10000000-0000-4000-8000-000000000001'), 1, 'signup trigger creates a profile');
select is((select count(*)::int from public.user_roles where user_id = '10000000-0000-4000-8000-000000000001' and role = 'requester'), 1, 'signup trigger assigns only the requester baseline role');

insert into public.needs (id, author_id, description, broad_area_label, category_key, frequency, status, adult_attested_at)
values
 ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Test need for private RLS checks', 'Yaba', 'Learning and skills', 'Sometimes', 'pending', now()),
 ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002', 'Another private test need for access isolation', 'Yaba', 'Learning and skills', 'Sometimes', 'pending', now())
on conflict (id) do nothing;

insert into public.need_groups (id, category_key, broad_area_label, status, context_reidentification_passed)
values
 ('30000000-0000-4000-8000-000000000001', 'Learning and skills', 'Yaba', 'published', true),
 ('30000000-0000-4000-8000-000000000002', 'Learning and skills', 'Yaba', 'review', false)
on conflict (id) do nothing;

insert into public.demand_signals (group_id, user_id, signal_level)
select '30000000-0000-4000-8000-000000000001', u.id, 'curious'
from auth.users u where u.id in (
 '10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002',
 '10000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000005')
on conflict (group_id, user_id) do nothing;

-- A trusted reviewer must re-approve the current membership/context before the group is published.
update public.need_groups
set status = 'published', context_reidentification_passed = true
where id = '30000000-0000-4000-8000-000000000001';

insert into public.public_need_summaries (id, group_id, category_key, broad_area_label, summary_text, people_count, privacy_review_passed, published_at)
values ('40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'WRONG INPUT', 'Exact address must be ignored', 'A reviewed test summary for aggregate display', 999, false, now())
on conflict (id) do nothing;

insert into public.provider_profiles (id, owner_id, business_label, service_description, capacity_statement, status)
values ('50000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Test provider', 'A test service profile for privacy-gate coverage', 'One small test pilot', 'approved')
on conflict (id) do nothing;
insert into public.proposals (id, provider_id, group_id, title, price_amount_kobo, inclusions, exclusions, availability, capacity, cancellation_refund_terms, check_disclosure, expires_at, status)
values ('60000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'Test proposal', 50000, 'Defined test inclusions', 'Defined test exclusions', 'By arrangement', 'One small pilot', 'Cancellation terms disclosed before joining', 'No independent verification; test fixture only', now() + interval '1 day', 'approved')
on conflict (id) do nothing;
insert into public.public_proposals (id, public_summary_id, provider_label, title, price_amount_kobo, inclusions, exclusions, availability, capacity, cancellation_refund_terms, check_disclosure, expires_at, terms_version, published_at)
values ('60000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', 'Test provider', 'Test proposal', 50000, 'Defined test inclusions', 'Defined test exclusions', 'By arrangement', 'One small pilot', 'Cancellation terms disclosed before joining', 'No independent verification; test fixture only', now() + interval '1 day', 1, now())
on conflict (id) do nothing;

-- The data-subject request endpoint persists a tracked request, is idempotent, and creates an audit event.
select is((public.submit_privacy_request('10000000-0000-4000-8000-000000000001', 'privacy-request-test-key-001', repeat('a', 64), 'access', null)->>'status'), 'received',
  'privacy access request is accepted into the tracked workflow');
select public.submit_privacy_request('10000000-0000-4000-8000-000000000001', 'privacy-request-test-key-001', repeat('a', 64), 'access', null);
select is((select count(*)::int from public.privacy_requests where user_id = '10000000-0000-4000-8000-000000000001' and request_type = 'access'), 1,
  'retry with the same privacy request key does not create a duplicate');
select throws_ok(
  $$select public.submit_privacy_request('10000000-0000-4000-8000-000000000001', 'privacy-request-test-key-001', repeat('b', 64), 'access', null)$$,
  '22023', 'idempotency_key_reused_with_different_payload', 'privacy request key cannot be reused with a changed payload');
select throws_ok(
  $$select public.submit_privacy_request('10000000-0000-4000-8000-000000000002', 'privacy-correction-test-key-01', repeat('c', 64), 'correction', null)$$,
  '22023', 'privacy_correction_details_required', 'correction request requires enough context to act');
select is((select count(*)::int from public.audit_events where actor_user_id = '10000000-0000-4000-8000-000000000001' and action = 'privacy_request_created'), 1,
  'privacy request creation is audited by the database trigger');

-- Anonymous users have no privileges on raw needs or internal group/member tables.
set local role anon;
select throws_ok('select * from public.needs', '42501', null, 'anonymous cannot select raw needs');
select throws_ok('select * from public.need_groups', '42501', null, 'anonymous cannot select internal groupings');
reset role;
select is(jsonb_array_length(public.read_app_feed('need_summary_feed',null,100)), 1, 'only a privacy-passed five-person summary is visible publicly');
select is((public.read_app_feed('need_summary_feed',null,100)->0->>'people_count')::int, 5, 'published count is recomputed from distinct accounts');
set local role anon;
select throws_ok('select privacy_review_passed from public.public_need_summaries', '42501', null, 'internal privacy-review flag is not exposed as a public column');
reset role;
select is(jsonb_array_length(public.read_app_feed('public_proposal_feed',null,100)), 1, 'approved proposal with safe live summary is visible');
reset role;
select is(jsonb_array_length(public.get_provider_proposals('10000000-0000-4000-8000-000000000001')), 1,
  'provider can list only own currently eligible published proposals through the server RPC');
select is(jsonb_array_length(public.get_provider_proposals('10000000-0000-4000-8000-000000000002')), 0,
  'account without an approved provider profile receives no provider proposals');

-- A login email is not contact-sharing consent: the owner must separately configure an address.
insert into public.contact_share_consents (proposal_id, requester_id, provider_id, scope, purpose, expires_at)
values ('60000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002',
  '50000000-0000-4000-8000-000000000001', 'email', 'discuss_proposal', now() + interval '1 hour');
select throws_ok(
  $$select public.authorize_contact_access('10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001')$$,
  '42501', 'contact_email_unavailable', 'provider cannot use a login email as fallback for contact-sharing consent');
insert into public.private_contact_details(user_id, email_for_contact, phone_for_contact)
values ('10000000-0000-4000-8000-000000000002', 'contact-choice@example.invalid', null)
on conflict (user_id) do update set email_for_contact = excluded.email_for_contact, phone_for_contact = excluded.phone_for_contact;
select ok((select revoked_at is not null from public.contact_share_consents where requester_id = '10000000-0000-4000-8000-000000000002' and proposal_id = '60000000-0000-4000-8000-000000000001'), 'adding a separate contact method invalidates any old consent');
select is((select count(*)::int from public.consent_events where requester_id = '10000000-0000-4000-8000-000000000002' and proposal_id = '60000000-0000-4000-8000-000000000001' and event_type = 'revoked'), 1, 'contact update records consent revocation history');
insert into public.contact_share_consents (proposal_id, requester_id, provider_id, scope, purpose, expires_at)
values ('60000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002',
  '50000000-0000-4000-8000-000000000001', 'email', 'discuss_proposal', now() + interval '1 hour');
select ok((public.get_contact_consent_status('10000000-0000-4000-8000-000000000002', '60000000-0000-4000-8000-000000000001')->>'active')::boolean, 'requester can retrieve only minimal own proposal-consent status through the server RPC');
select is((public.authorize_contact_access('10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001')->>'email'), 'contact-choice@example.invalid', 'provider receives the deliberately configured email after fresh proposal consent');
select is((select count(*)::int from public.audit_events where actor_user_id = '10000000-0000-4000-8000-000000000001' and action = 'consented_contact_accessed' and target_id = '60000000-0000-4000-8000-000000000001'), 1, 'successful contact access is audited');
-- A second explicit opt-in must be retrievable separately; repeated calls rotate rather than exposing a bulk list.
insert into public.private_contact_details(user_id, email_for_contact, phone_for_contact)
values ('10000000-0000-4000-8000-000000000003', 'contact-choice-three@example.invalid', null)
on conflict (user_id) do update set email_for_contact = excluded.email_for_contact, phone_for_contact = excluded.phone_for_contact;
select public.set_proposal_interest('10000000-0000-4000-8000-000000000003', '60000000-0000-4000-8000-000000000001', 'terms_review');
select public.apply_contact_consent('10000000-0000-4000-8000-000000000003', '60000000-0000-4000-8000-000000000001', true, 'email', 'discuss_proposal', 168);
select is((public.authorize_contact_access('10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001')->>'email'), 'contact-choice-three@example.invalid', 'provider contact retrieval rotates to a separately consenting requester not yet accessed');
select is((select count(*)::int from public.audit_events where actor_user_id = '10000000-0000-4000-8000-000000000001' and action = 'consented_contact_accessed' and target_id = '60000000-0000-4000-8000-000000000001'), 2, 'each separately retrieved contact is audited');

-- Approval decisions must not advertise an appeal deadline; only a rejection receives the provisional window.
insert into public.user_roles(user_id, role) values ('10000000-0000-4000-8000-000000000005', 'moderator') on conflict do nothing;
select ok(
  (public.review_need('10000000-0000-4000-8000-000000000005', '20000000-0000-4000-8000-000000000002', 'approve', 'Approved in test')->'appeal_available_until') = 'null'::jsonb,
  'approval response has no appeal deadline');
select ok(
  (select appeal_available_until is null from public.need_review_results where need_id = '20000000-0000-4000-8000-000000000002'),
  'approval review record has no appeal deadline');

-- Simulate withdrawal/deletion: both the summary and its proposal disappear as soon as fewer than five unique accounts remain.
delete from public.demand_signals where group_id = '30000000-0000-4000-8000-000000000001' and user_id = '10000000-0000-4000-8000-000000000005';
select is((select count(*)::int from public.need_groups where id = '30000000-0000-4000-8000-000000000001' and status = 'review' and context_reidentification_passed = false), 1, 'any membership change invalidates the previous contextual privacy review');
select is((select count(*)::int from public.public_need_summaries where group_id = '30000000-0000-4000-8000-000000000001' and published_at is null and privacy_review_passed = false), 1, 'membership change unpublishes the old summary pending a fresh review');
select is(jsonb_array_length(public.read_app_feed('need_summary_feed',null,100)), 0, 'summary is immediately suppressed after unique count falls below five');
select is(jsonb_array_length(public.read_app_feed('public_proposal_feed',null,100)), 0, 'proposal is suppressed when its linked summary is no longer safe');
reset role;
select is(jsonb_array_length(public.get_provider_proposals('10000000-0000-4000-8000-000000000001')), 0,
  'provider proposal list removes offers as soon as the linked demand summary becomes unsafe');
select is((select count(*)::int from public.audit_events where actor_user_id = '10000000-0000-4000-8000-000000000001'
  and action = 'provider_proposal_list_viewed' and target_id = '50000000-0000-4000-8000-000000000001'
  and metadata->>'eligible_proposal_count' = '0'), 1,
  'empty provider proposal list access is still audited after the linked demand becomes unsafe');

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select is((select count(*)::int from public.needs), 1, 'requester can read their own raw need only');
select is((select count(*)::int from public.needs where id = '20000000-0000-4000-8000-000000000002'), 0, 'requester cannot read another account raw need');
select is((select count(*)::int from public.privacy_requests where user_id = auth.uid()), 1, 'requester can view own privacy request history');
select is((select count(*)::int from public.privacy_requests where user_id = '10000000-0000-4000-8000-000000000002'), 0, 'requester cannot view another account privacy requests');
select throws_ok('insert into public.privacy_requests (user_id, request_type, details) values (auth.uid(), ''access'', null)', '42501', null, 'browser cannot bypass the privacy request Edge Function');
select throws_ok('select public.submit_privacy_request(auth.uid(), ''privacy-direct-call-key-01'', repeat(''d'', 64), ''access'', null)', '42501', null, 'privacy request RPC is not executable by browser users');
select throws_ok('insert into public.needs (author_id, description, broad_area_label, category_key, frequency, adult_attested_at) values (auth.uid(), ''A direct insert must be blocked'', ''Yaba'', ''Learning and skills'', ''Often'', now())', '42501', null, 'browser role cannot bypass the submission Edge Function');
select throws_ok('select * from public.user_roles', '42501', null, 'role assignment records are not directly readable');
select throws_ok('select * from public.moderation_cases', '42501', null, 'ordinary requester cannot read moderation cases directly');
select throws_ok('insert into public.reports (reporter_id, target_type, target_id, reason_code) values (auth.uid(), ''proposal'', ''60000000-0000-4000-8000-000000000001'', ''spam'')', '42501', null, 'browser cannot bypass the report Edge Function');
select throws_ok('select public.submit_report(auth.uid(), ''report-test-key-0001'', repeat(''a'', 64), ''proposal'', ''60000000-0000-4000-8000-000000000001'', ''spam'', null)', '42501', null, 'report RPC is not executable by browser users');
select throws_ok('select public.get_report_queue(auth.uid(), 10)', '42501', null, 'moderation report queue RPC is not executable by browser users');
select throws_ok('select public.get_contact_consent_status(auth.uid(), ''60000000-0000-4000-8000-000000000001'')', '42501', null, 'contact-consent status is accessible only via its authenticated Edge Function');
select throws_ok('select public.get_provider_proposals(auth.uid())', '42501', null, 'provider proposal listing is server-only');
select * from finish();
rollback;
