begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(26);

insert into public.institutions (
  id, name, institution_type, ownership, approval_status, source_url, source_checked_at
) values
  ('80000000-0000-4000-8000-000000000001', 'Approved Test Polytechnic', 'polytechnic', 'federal', 'approved', 'https://example.invalid/register', now()),
  ('80000000-0000-4000-8000-000000000002', 'Unverified Test University', 'university', 'state', 'unverified', null, null);

insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_user_meta_data, created_at, updated_at
) values
  ('10000000-0000-4000-8000-000000000061', 'authenticated', 'authenticated', 'signal-student-test@example.invalid', 'not-a-real-password-hash', now(),
    '{"display_name":"Student test","account_type":"student","institution_id":"80000000-0000-4000-8000-000000000001"}'::jsonb, now(), now()),
  ('10000000-0000-4000-8000-000000000062', 'authenticated', 'authenticated', 'signal-none-test@example.invalid', 'not-a-real-password-hash', now(),
    '{"display_name":"No school test","account_type":"student","institution_choice":"none"}'::jsonb, now(), now()),
  ('10000000-0000-4000-8000-000000000063', 'authenticated', 'authenticated', 'signal-unlisted-test@example.invalid', 'not-a-real-password-hash', now(),
    '{"display_name":"Unlisted test","account_type":"student","institution_choice":"not_listed","institution_name":"Unlisted Test School"}'::jsonb, now(), now()),
  ('10000000-0000-4000-8000-000000000064', 'authenticated', 'authenticated', 'signal-regular-test@example.invalid', 'not-a-real-password-hash', now(),
    '{"display_name":"Regular test","account_type":"student"}'::jsonb, now(), now()),
  ('10000000-0000-4000-8000-000000000065', 'authenticated', 'authenticated', 'signal-invalid-type-test@example.invalid', 'not-a-real-password-hash', now(),
    '{"display_name":"Invalid type test","account_type":"admin"}'::jsonb, now(), now());

select is((select display_name from public.profiles where id = '10000000-0000-4000-8000-000000000061'), 'Student test', 'sign-up persists display_name');
select is((select count(*)::int from public.user_roles where user_id = '10000000-0000-4000-8000-000000000061' and role = 'requester'), 1, 'new sign-up receives only the ordinary requester role');
select is((select account_type from public.profiles where id = '10000000-0000-4000-8000-000000000061'), 'regular', 'editable sign-up metadata cannot choose student classification');
select is((select account_setup_completed from public.profiles where id = '10000000-0000-4000-8000-000000000061'), false, 'new profile begins with account setup incomplete');
select is((select count(*)::int from public.student_profiles where user_id = '10000000-0000-4000-8000-000000000061'), 0, 'student profile is not created before verified onboarding');

insert into auth.sessions (id, user_id, created_at, updated_at, aal, not_after)
values
  ('20000000-0000-4000-8000-000000000061', '10000000-0000-4000-8000-000000000061', now(), now(), 'aal1', now() + interval '1 day'),
  ('20000000-0000-4000-8000-000000000062', '10000000-0000-4000-8000-000000000062', now(), now(), 'aal1', now() + interval '1 day'),
  ('20000000-0000-4000-8000-000000000063', '10000000-0000-4000-8000-000000000063', now(), now(), 'aal1', now() + interval '1 day'),
  ('20000000-0000-4000-8000-000000000064', '10000000-0000-4000-8000-000000000064', now(), now(), 'aal1', now() + interval '1 day'),
  ('20000000-0000-4000-8000-000000000065', '10000000-0000-4000-8000-000000000065', now(), now(), 'aal1', now() + interval '1 day');

insert into public.verified_app_sessions (session_id, user_id, credential_hash, expires_at)
select s.id, s.user_id, encode(extensions.digest(u.encrypted_password, 'sha256'), 'hex'), now() + interval '1 day'
from auth.sessions s
join auth.users u on u.id = s.user_id
where s.id::text like '20000000-0000-4000-8000-00000000006%';

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000061', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000061","role":"authenticated","session_id":"20000000-0000-4000-8000-000000000061"}', true);
select public.complete_account_setup('student', '80000000-0000-4000-8000-000000000001', null);
select is((select account_type from public.profiles where id = auth.uid()), 'student', 'verified onboarding assigns the selected student account type');
select is((select account_setup_completed from public.profiles where id = auth.uid()), true, 'successful onboarding marks setup complete');
select is((select institution_choice from public.student_profiles where user_id = auth.uid()), 'listed', 'approved institution selection is stored');
select is((select institution_id from public.student_profiles where user_id = auth.uid()), '80000000-0000-4000-8000-000000000001'::uuid, 'approved directory entry is resolved by its id');
select is((select student_verification_status from public.student_profiles where user_id = auth.uid()), 'not_submitted', 'institution selection does not imply student verification');
select throws_ok(
  $$select public.complete_account_setup('regular', null, null)$$,
  'P0001', 'account_setup_already_completed', 'account setup can only be completed once');

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000062', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000062","role":"authenticated","session_id":"20000000-0000-4000-8000-000000000062"}', true);
select public.complete_account_setup('student', null, null);
select is((select account_type from public.profiles where id = auth.uid()), 'student', 'no-institution student choice still creates a student account');
select is((select institution_choice from public.student_profiles where user_id = auth.uid()), 'none', 'student can explicitly choose no institution');

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000063', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000063","role":"authenticated","session_id":"20000000-0000-4000-8000-000000000063"}', true);
select public.complete_account_setup('student', null, 'Unlisted Test School');
select is((select institution_choice from public.student_profiles where user_id = auth.uid()), 'not_listed', 'unlisted school is stored as an unverified name');
select is((select institution_id from public.student_profiles where user_id = auth.uid()), null::uuid, 'unlisted school is never treated as a directory entry');
select is((select institution_name from public.student_profiles where user_id = auth.uid()), 'Unlisted Test School', 'student can enter a school not in the approved directory');

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000064', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000064","role":"authenticated","session_id":"20000000-0000-4000-8000-000000000064"}', true);
select public.complete_account_setup('regular', null, null);
select is((select account_type from public.profiles where id = auth.uid()), 'regular', 'regular account setup completes without student metadata');
select is((select count(*)::int from public.student_profiles where user_id = auth.uid()), 0, 'regular account never receives a student profile');

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000065', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000065","role":"authenticated","session_id":"20000000-0000-4000-8000-000000000065"}', true);
select throws_ok(
  $$select public.complete_account_setup('admin', null, null)$$,
  '22023', 'account_type_invalid', 'client cannot promote an account to an unsupported type');
select is((select account_setup_completed from public.profiles where id = auth.uid()), false, 'rejected account type leaves setup incomplete');

reset role;
set local role anon;
select is((select count(*)::int from public.institutions where id = '80000000-0000-4000-8000-000000000001'), 1, 'anonymous users can read approved active directory entries');
select is((select count(*)::int from public.institutions where id = '80000000-0000-4000-8000-000000000002'), 0, 'unverified institutions are not published');
select throws_ok(
  $$insert into public.institutions (name, institution_type, ownership) values ('Forged school', 'university', 'private')$$,
  '42501', null, 'anonymous users cannot edit the institution directory');
select throws_ok(
  $$select public.complete_account_setup('regular', null, null)$$,
  '42501', null, 'anonymous users cannot call the account setup procedure');

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000061', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000061","role":"authenticated","session_id":"20000000-0000-4000-8000-000000000061"}', true);
select is((select count(*)::int from public.student_profiles), 1, 'student can read their own academic profile');
select is((select count(*)::int from public.student_profiles where user_id = '10000000-0000-4000-8000-000000000062'), 0, 'student cannot read another account academic profile');
select throws_ok(
  $$update public.student_profiles set student_verification_status = 'approved' where user_id = auth.uid()$$,
  '42501', null, 'student cannot approve their own academic verification');

select * from finish();
rollback;
