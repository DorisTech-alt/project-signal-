import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import {
  HttpError,
  requireStudentReviewerAccess,
} from '../supabase/functions/_shared/http.ts';

for (const role of ['admin', 'support']) {
  assert.doesNotThrow(() => requireStudentReviewerAccess([role], 'aal2'));
  assert.throws(
    () => requireStudentReviewerAccess([role], 'aal1'),
    error => error instanceof HttpError && error.status === 403,
    `${role} must complete MFA before reviewing student records`,
  );
}

for (const role of [
  'moderator',
  'editor',
  'community_moderator',
  'campaign_reviewer',
  'finance_reviewer',
  'provider',
  'requester',
]) {
  assert.throws(
    () => requireStudentReviewerAccess([role], 'aal2'),
    error => error instanceof HttpError && error.status === 403,
    `${role} must not access student verification records`,
  );
}

assert.throws(
  () => requireStudentReviewerAccess([], 'aal2'),
  error => error instanceof HttpError && error.status === 403,
);

const db = new PGlite();
await db.exec(`
  create schema app_private;
  create function app_private.has_verified_session() returns boolean language sql stable as $$ select true $$;
  create role anon;
  create role authenticated;
  create role service_role;
  create schema auth;
  create table auth.users(id uuid primary key, raw_user_meta_data jsonb not null default '{}'::jsonb);
  create table public.profiles(id uuid primary key, display_name text, adult_verified_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
  create table public.user_roles(user_id uuid not null, role text not null, primary key(user_id,role));
  create table public.audit_events(id uuid primary key default gen_random_uuid(), actor_user_id uuid, action text, target_type text, target_id uuid, metadata jsonb not null default '{}'::jsonb);
  create table public.kyc_object_cleanup(object_path text primary key, not_before timestamptz not null);
  create function public.touch_updated_at() returns trigger language plpgsql as $$ begin new.updated_at=now(); return new; end $$;
  create function public.service_user_has_role(p_user_id uuid,p_role text) returns boolean language sql stable as $$ select exists(select 1 from public.user_roles where user_id=p_user_id and role=p_role) $$;
  create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
`);

await db.exec(await readFile(new URL('../supabase/migrations/20261221010000_student_registration_directory.sql', import.meta.url), 'utf8'));
await db.exec(await readFile(new URL('../supabase/migrations/20261222010000_student_academic_verification.sql', import.meta.url), 'utf8'));

const studentId = '10000000-0000-4000-8000-000000000061';
await db.exec(`insert into public.profiles(id,account_type) values('${studentId}','student'); insert into public.student_profiles(user_id,institution_choice) values('${studentId}','none');`);

await db.query(`select public.start_student_verification($1,$2::date,$3,$4,$5,$6)::text id`, [studentId,'2000-01-01','Computer Science','undergraduate',null,false]);
await assert.rejects(
  db.query(`select public.start_student_verification($1,$2::date,$3,$4,$5,$6)::text id`, [studentId,'2012-01-01','Computer Science','undergraduate',null,false]),
  /guardian_consent_required/,
);
await db.query(`select public.start_student_verification($1,$2::date,$3,$4,$5,$6)::text id`, [studentId,'2012-01-01','Computer Science','undergraduate',null,true]);

const { rows } = await db.query(`select s.status,s.guardian_consent_at is not null as guardian_consent,p.account_type,p.adult_verified_at,v.student_verification_status from public.student_verifications s join public.profiles p on p.id=s.user_id join public.student_profiles v on v.user_id=s.user_id where s.user_id=$1`, [studentId]);
assert.equal(rows.length,1);
assert.equal(rows[0].status,'draft');
assert.equal(rows[0].guardian_consent,true);
assert.equal(rows[0].account_type,'student');
assert.equal(rows[0].adult_verified_at,null);
assert.equal(rows[0].student_verification_status,'not_submitted');

console.log('Student verification migration smoke passed: under-18 consent required, draft status isolated, and academic verification does not grant adult KYC.');
await db.close();
