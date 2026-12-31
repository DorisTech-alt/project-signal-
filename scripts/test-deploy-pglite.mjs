import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { readFile, readdir } from 'node:fs/promises';
import { prepareBackend } from './deploy-backend.mjs';
const db = new PGlite({ extensions: { pgcrypto } });
const apply = async sql => { const r = await db.exec(sql); return r.at(-1)?.rows ?? []; };
let writes = 0;
const queryFn = async sql => { if (sql.startsWith('begin;')) writes++; return apply(sql); };
// 1. Stub the Supabase Auth contract exactly like test-database.mjs.
await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
  create schema auth; create table auth.users(id uuid primary key, email text, encrypted_password text default 'x', raw_user_meta_data jsonb default '{}', deleted_at timestamptz,banned_until timestamptz,email_confirmed_at timestamptz,is_anonymous boolean default false);
  create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz,aal text default 'aal1',factor_id uuid);
  create table auth.mfa_factors(id uuid primary key,user_id uuid,status text);
  create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
  grant usage on schema public,auth to anon,authenticated,service_role;
  grant execute on function auth.uid() to anon,authenticated,service_role;
  create schema supabase_migrations;
  create table supabase_migrations.schema_migrations(version text primary key, name text unique, statements text[]);`);
// 2. Apply only the 21 migrations the connected project has recorded, then register them as history.
const recorded = ['20261018221340','20261018221342','20261018221344','20261018221356','20261018222215','20261018223425','20261018233355','20261018233417','20261019032619','20261019090623','20261104040507','20261104040517','20261104052014','20261104064037','20261219090000','20261219120000','20261221010000','20261222010000','20261222135153','20261222174706','20261222174714'];
const files = (await readdir(new URL('../supabase/migrations/', import.meta.url))).filter(f => f.endsWith('.sql')).sort();
assert.equal(recorded.length, 21);
assert.equal(files.length, 36);
for (const file of files) {
  if (!recorded.some(v => file.startsWith(v))) continue;
  const sql = await readFile(new URL('../supabase/migrations/' + file, import.meta.url), 'utf8');
  await db.exec(sql);
  await db.exec(`insert into supabase_migrations.schema_migrations(version,name) values('${file.slice(0,14)}','${file.slice(15).replace(/\.sql$/,'')}')`);
  console.log('recorded:', file);
}
// 2b. Mirror what Supabase itself provides: Storage bucket, Vault and pg_cron metadata.
// The recorded migrations skipped their Supabase-only sections (no storage schema yet);
// the guarded deploy script's status checks query these directly, so stub them now.
await db.exec(`create schema storage;
  create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[], created_at timestamptz default now(), updated_at timestamptz default now());
  insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('app-photos','app-photos',false,2097152,'{image/jpeg,image/png,image/webp}');
  create schema vault;
  create table vault.decrypted_secrets(name text, decrypted_secret text);
  create schema cron;
  create table cron.job(jobname text primary key, active boolean);
  insert into cron.job(jobname,active) values('signal-messaging-maintenance',true);`);

// 3. Run the real guarded deployment path: verifies state, applies pending migrations with history inserts.
const logs = [];
await prepareBackend({ token: 'fixture-token', projectRef: 'gnzjjlwkzouppyrmxtoq', apply: true, queryFn, readFile: path => readFile(new URL('../' + path, import.meta.url), 'utf8'), log: m => logs.push(m) });
console.log('prepareBackend(apply) completed. Logs:');
for (const line of logs) console.log('  -', line);
assert.equal(writes, 15, 'Exactly the fifteen pending migrations must be applied.');
for (const expected of [
  'KYC submissions, document correction RPCs',
  'Notification category kinds',
  'Sponsor profiles, private requests',
  'Nigerian community taxonomy subgroups verified.',
  'Free base accounts, verified reporter group',
  'Expanded profiles, visibility controls',
  'Social saves, hides, mutes, threaded comments',
  'Sponsor Portal benefactor, support type',
  'Sponsor benefactor types verified',
  'Early Access waitlist, invite redemption, server-side privileges',
  'Profile avatar storage, private bucket and server-side avatar binding verified.',
  'Official welcome post, public-safe feed view and service-only grants verified.',
  'Crypto interest requests table, RPCs and restrictive device policy verified.',
  'User search RPC, privacy filters, badges and rate limiting verified.',
  'Project Goke brand copy, official profile, welcome post, shared community and feed views verified.',
]) assert.ok(logs.some(line => line.includes(expected)), `Missing deployment log marker: ${expected}`);
const expectedPending = [
  ['20261222170000', 'kyc_document_correction'],
  ['20261222190000', 'notification_category_channels'],
  ['20261223010000', 'sponsor_portal'],
  ['20261224010000', 'community_taxonomy'],
  ['20261224020000', 'news_reporter_group'],
  ['20261224030000', 'profile_expansion'],
  ['20261224040000', 'social_interactions_and_feed_ads'],
  ['20261224050000', 'sponsor_portal_expansion'],
  ['20261225010000', 'early_access_waitlist'],
  ['20261226010000', 'sponsor_benefactor_types'],
  ['20261226020000', 'profile_avatar_storage'],
  ['20261227010000', 'official_welcome_post'],
  ['20261228010000', 'crypto_interest_requests'],
  ['20261230010000', 'user_search'],
  ['20261231010000', 'project_goke_brand'],
];
const { rows: appliedPending } = await db.query(`select version,name from supabase_migrations.schema_migrations where version in ('20261222170000','20261222190000','20261223010000','20261224010000','20261224020000','20261224030000','20261224040000','20261224050000','20261225010000','20261226010000','20261226020000','20261227010000','20261228010000','20261230010000','20261231010000') order by version`);
assert.deepEqual(appliedPending.map(r => [r.version, r.name]), expectedPending, 'Pending migrations must be recorded in filename version order.');
const { rows: allHistory } = await db.query(`select version,name from supabase_migrations.schema_migrations order by version`);
assert.equal(allHistory.length, 36, 'All 36 packaged migrations must be recorded.');
assert.deepEqual(allHistory.map(r => `${r.version}_${r.name}.sql`), files, 'Recorded migration history must match the packaged migration files.');

// 4. Re-run: everything must be recorded now, zero schema changes.
const second = [];
await prepareBackend({ token: 'fixture-token', projectRef: 'gnzjjlwkzouppyrmxtoq', apply: true, queryFn, readFile: path => readFile(new URL('../' + path, import.meta.url), 'utf8'), log: m => second.push(m) });
assert.equal(writes, 15, 'Idempotent rerun must not write schema or history.');
for (const expected of [
  'KYC document correction migration is already installed',
  'Notification category channels migration is already installed',
  'Sponsor portal migration is already installed',
  'Nigerian community taxonomy is already installed',
  'News reporter group migration is already installed',
  'Profile expansion migration is already installed',
  'Social interactions and feed ad migration is already installed',
  'Sponsor Portal expansion migration is already installed',
  'Sponsor benefactor types migration is already installed',
  'Early access waitlist migration is already installed',
  'Profile avatar storage migration is already installed',
  'Official welcome post migration is already installed',
  'Crypto interest migration is already installed',
  'User search migration is already installed',
  'Project Goke brand migration is already installed',
]) assert.ok(second.some(line => line.includes(expected)), `Missing idempotent skip log marker: ${expected}`);
console.log('Idempotent re-run completed:', second.length, 'log lines, zero additional migration writes.');
const { rows: buckets } = await db.query(`select id from storage.buckets where id='kyc-documents' and not public and file_size_limit=4194304`);
assert.equal(buckets.length, 1, 'KYC document correction must create the private kyc-documents bucket.');
await db.close();
console.log('Deploy-path PGlite reproduction passed.');
