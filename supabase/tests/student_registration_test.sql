begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(18);

insert into public.institutions (
  id, name, institution_type, ownership, approval_status, source_url, source_checked_at
) values
  ('80000000-0000-4000-8000-000000000001', 'Approved Test Polytechnic', 'polytechnic', 'federal', 'approved', 'https://example.invalid/register', now()),
  ('80000000-0000-4000-8000-000000000002', 'Unverified Test University', 'university', 'state', 'unverified', null, null);

insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, raw_user_meta_data, created_at, updated_at)
values
  ('10000000-0000-4000-8000-000000000061', 'authenticated', 'authenticated', 'signal-student-test@example.invalid', 'not-a-real-password-hash', now(),
    '{"display_name":"Student test","account_type":"student","institution_id":"80000000-0000-4000-8000-000000000001","institution_choice":"listed"}'::jsonb, now(), now()),
  ('10000000-0000-4000-8000-000000000062', 'authenticated', 'authenticated', 'signal-regular-test@example.invalid', 'not-a-real-password-hash', now(),
    '{"display_name":"Regular test","account_type":"regular","student_verification_status":"approved"}'::jsonb, now(), now()),
  ('10000000-0000-4000-8000-000000000063', 'authenticated', 'authenticated', 'signal-invalid-type-test@example.invalid', 'not-a-real-password-hash', now(),
    '{"account_type":"admin"}'::jsonb, now(), now()),
  ('10000000-0000-4000-8000-000000000064', 'authenticated', 'authenticated', 'signal-no-school-test@example.invalid', 'not-a-real-password-hash', now(),
    '{"account_type":"student","institution_choice":"none"}'::jsonb, now(), now()),
  ('10000000-0000-4000-8000-000000000065', 'authenticated', 'authenticated', 'signal-unlisted-school-test@example.invalid', 'not-a-real-password-hash', now(),
    '{"account_type":"student","institution_choice":"not_listed","institution_name":"Unlisted Test School"}'::jsonb, now(), now());

select is((select account_type from public.profiles where id = '10000000-0000-4000-8000-000000000061'), 'student', 'student selection is persisted as an account classification');
select is((select count(*)::int from public.user_roles where user_id = '10000000-0000-4000-8000-000000000061' and role = 'requester'), 1, 'student registration receives only the ordinary requester role');
select is((select institution_choice from public.student_profiles where user_id = '10000000-0000-4000-8000-000000000061'), 'listed', 'listed institution choice is stored separately from verification');
select is((select institution_id from public.student_profiles where user_id = '10000000-0000-4000-8000-000000000061'), '80000000-0000-4000-8000-000000000001'::uuid, 'student institution is resolved against the approved directory');
select is((select student_verification_status from public.student_profiles where user_id = '10000000-0000-4000-8000-000000000061'), 'not_submitted', 'institution selection does not verify student status');
select is((select account_type from public.profiles where id = '10000000-0000-4000-8000-000000000062'), 'regular', 'regular registration is persisted');
select is((select count(*)::int from public.student_profiles where user_id = '10000000-0000-4000-8000-000000000062'), 0, 'regular registration does not create a student verification record');
select is((select account_type from public.profiles where id = '10000000-0000-4000-8000-000000000063'), 'regular', 'unrecognized client account types cannot become privileged classifications');
select is((select institution_choice from public.student_profiles where user_id = '10000000-0000-4000-8000-000000000064'), 'none', 'student can explicitly choose no institution');
select is((select institution_choice from public.student_profiles where user_id = '10000000-0000-4000-8000-000000000065'), 'not_listed', 'unlisted institution is stored as an unverified name');
select is((select institution_id from public.student_profiles where user_id = '10000000-0000-4000-8000-000000000065'), null::uuid, 'unlisted institution is never treated as a directory entry');
select is((select institution_name from public.student_profiles where user_id = '10000000-0000-4000-8000-000000000065'), 'Unlisted Test School', 'student can supply an institution not yet in the directory');

set local role anon;
select is((select count(*)::int from public.institutions where id = '80000000-0000-4000-8000-000000000001'), 1, 'anonymous users can read approved active directory entries');
select is((select count(*)::int from public.institutions where id = '80000000-0000-4000-8000-000000000002'), 0, 'unverified institutions are not published');
select throws_ok(
  $$insert into public.institutions (name, institution_type, ownership) values ('Forged school', 'university', 'private')$$,
  '42501', null, 'anonymous users cannot edit the institution directory');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000061', true);
select is((select count(*)::int from public.student_profiles), 1, 'student can read their own academic profile');
select throws_ok(
  $$update public.student_profiles set student_verification_status = 'approved' where user_id = auth.uid()$$,
  '42501', null, 'student cannot approve their own academic verification');
select is((select count(*)::int from public.student_profiles where user_id = '10000000-0000-4000-8000-000000000062'), 0, 'student cannot read another account academic profile');

select * from finish();
rollback;
