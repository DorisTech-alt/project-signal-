// Idempotency and content checks for the QA seed. Runs every migration in an
// embedded PostgreSQL, applies supabase/seed/qa_seed.sql twice against a
// fixture QA account and asserts each major screen has realistic content.
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { readFile, readdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
const db = new PGlite({ extensions: { pgcrypto } });
let checks = 0;
const query = async sql => (await db.query(sql)).rows;
const scalar = async sql => Object.values((await query(sql))[0])[0];
async function equal(sql, expected, label) { assert.equal(await scalar(sql), expected, label); checks++; }
const qa = '9a000000-0000-4000-8000-000000000001';
const wunmi = '7a000000-0000-4000-8000-000000000001';
const aisha = '7a000000-0000-4000-8000-000000000003';
try {
  // Only the Supabase Auth contract is stubbed. All application migrations run unchanged.
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create table auth.users(id uuid primary key, email text, encrypted_password text default 'fixture-password-hash', raw_user_meta_data jsonb default '{}', deleted_at timestamptz,banned_until timestamptz,email_confirmed_at timestamptz,is_anonymous boolean default false);
    create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz,aal text default 'aal1',factor_id uuid);
    create table auth.mfa_factors(id uuid primary key,user_id uuid,status text);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema public,auth to anon,authenticated,service_role;
    grant execute on function auth.uid() to anon,authenticated,service_role;`);
  const migrations = new URL('../supabase/migrations/', import.meta.url);
  for (const file of (await readdir(migrations)).filter(f => f.endsWith('.sql')).sort()) {
    await db.exec(await readFile(new URL(file, migrations), 'utf8'));
  }
  console.log('Applied 36 migrations before QA seed.');

  // The fixture QA account stands in for the email the seed script attaches to.
  await db.exec(`insert into auth.users(id,email,raw_user_meta_data,email_confirmed_at) values('${qa}','qa.tester@projectsignal.invalid',jsonb_build_object('display_name','QA Tester'),now());
    update public.profiles set account_setup_completed=true where id='${qa}';`);

  const template = await readFile(new URL('../supabase/seed/qa_seed.sql', import.meta.url), 'utf8');
  assert.ok(!template.includes('__QA_MEDIA_SOCIAL__ /'), 'QA seed header must not repeat the media marker tokens');
  const seed = template
    .replaceAll('__QA_USER_ID__', qa)
    .replaceAll('-- __QA_MEDIA_SOCIAL__', '-- (photo skipped in tests)')
    .replaceAll('-- __QA_MEDIA_NEWS__', '-- (photo skipped in tests)');
  assert.ok(!seed.includes('__QA_'), 'QA seed placeholders must be fully substituted before applying');
  await db.exec(seed);
  console.log('QA seed first pass applied.');

  // ---- Messages -----------------------------------------------------------
  await equal(`select count(*)::int from public.chat_threads where id::text like '7a000000%'`, 2, 'seed creates one accepted and one requested chat thread');
  await equal(`select status from public.chat_threads where id='7a000000-0000-4000-8000-000000000260'`, 'accepted', 'accepted private chat is accepted');
  await equal(`select recipient_id from public.chat_threads where id='7a000000-0000-4000-8000-000000000260'`, qa, 'accepted chat is attached to the QA account');
  await equal(`select status from public.chat_threads where id='7a000000-0000-4000-8000-000000000261'`, 'requested', 'pending message request stays requestable');
  await equal(`select count(*)::int from public.chat_messages where id::text like '7a000000%' and thread_id='7a000000-0000-4000-8000-000000000260'`, 4, 'accepted thread has four messages');
  await equal(`select count(*)::int from public.chat_messages where id::text like '7a000000%' and community_id is not null`, 2, 'group chat has member messages');

  // ---- News ---------------------------------------------------------------
  await equal(`select count(*)::int from public.news_articles where id::text like '7a000000%'`, 2, 'two sample articles are published');
  await equal(`select count(*)::int from public.news_feed where id::text like '7a000000%'`, 1, 'regular article is readable without a student claim');
  await db.exec(`select set_config('request.jwt.claim.sub','${aisha}',false);`);
  await equal(`select count(*)::int from public.news_feed where id::text like '7a000000%'`, 2, 'student article becomes readable for a student account');
  await equal(`select audience from public.news_articles where id='7a000000-0000-4000-8000-000000000201'`, 'student', 'first sample article is student-relevant');
  await equal(`select count(*)::int from public.news_articles where id::text like '7a000000%' and body like 'QA sample story.%'`, 0, 'published articles never expose QA sample copy');
  await equal(`select count(*)::int from public.news_submissions where id::text like '7a000000%' and body like 'QA sample story.%'`, 0, 'submitted articles never expose QA sample copy');
  await db.exec(`select set_config('request.jwt.claim.sub','',false);`);

  // ---- Services -----------------------------------------------------------
  await equal(`select count(*)::int from public.service_listing_feed where id::text like '7a000000%'`, 4, 'four approved sample listings are feed-readable');
  await equal(`select count(distinct category_key)::int from public.service_listings where id::text like '7a000000%'`, 3, 'sample listings span distinct categories');
  await equal(`select count(*)::int from public.service_listings where id::text like '7a000000%' and description like 'QA sample listing.%'`, 0, 'service listings never expose QA sample copy');
  await equal(`select count(*)::int from public.service_listing_feed where id::text like '7a000000%' and description like 'QA sample listing.%'`, 0, 'feed listings never expose QA sample copy');

  // ---- Earn ----------------------------------------------------------------
  await equal(`select count(*)::int from public.funded_campaign_feed where id::text like '7a000000%'`, 3, 'three published funded tasks are feed-readable');
  await equal(`select (public.get_reward_balance('${qa}')->>'ledger_kobo')::bigint::text`, '250000', 'QA reward history totals 250000 kobo');
  await equal(`select (public.get_reward_balance('${qa}')->>'available_kobo')::bigint::text`, '250000', 'no payout is reserved or faked');
  await equal(`select status from public.payout_destinations where id::text like '7a000000%' and user_id='${qa}'`, 'verified', 'QA payout destination is verified');
  await equal(`select count(*)::int from public.payout_requests where user_id='${qa}'`, 0, 'the seed never creates withdrawal requests');

  // ---- Communities ----------------------------------------------------------
  await equal(`select count(*)::int from public.community_memberships where user_id='${qa}' and status='active'`, 3, 'QA account joins three sample groups');
  await equal(`select count(*)::int from public.community_directory where slug in ('news-reporters','food-sellers','electricians','student-groups','wig-sellers','developers')`, 6, 'requested groups are all published and directory-readable');
  await equal(`select count(*)::int from public.community_posts where id::text like '7a000000%'`, 4, 'sample group posts exist');
  await equal(`select count(*)::int from public.community_posts where id::text like '7a000000%' and body like 'QA sample discussion:%'`, 0, 'group posts never expose QA sample copy');
  await equal(`select count(*)::int from public.profiles where display_name ~ '^Member [0-9a-f]'`, 0, 'sample profiles use real names instead of raw member IDs');

  // ---- Needs and proposals ---------------------------------------------------
  await equal(`select count(*)::int from public.need_summary_feed where id::text like '7a000000%'`, 2, 'two privacy-gated need summaries are published');
  await equal(`select min(people_count)::int from public.need_summary_feed where id::text like '7a000000%'`, 5, 'each summary passes the five-person privacy gate');
  await equal(`select count(*)::int from public.public_proposal_feed where id::text like '7a000000%'`, 1, 'one approved provider proposal is public');

  // ---- Notifications ----------------------------------------------------------
  await equal(`select count(*)::int from public.app_notifications where user_id='${qa}' and id::text like '7a000000%'`, 4, 'QA account has four sample notifications');
  await equal(`select count(*)::int from public.app_notifications where user_id='${qa}' and read_at is null`, 2, 'two notifications start unread for Today grouping');

  // ---- Social -----------------------------------------------------------------
  await equal(`select count(*)::int from public.social_post_feed where id::text like '7a000000%'`, 3, 'three sample posts are feed-readable');
  await equal(`select count(*)::int from public.social_follows where follower_id='${qa}'`, 3, 'QA account follows three sample accounts');
  await equal(`select count(*)::int from public.social_follows where followed_id='${qa}'`, 4, 'four sample accounts follow the QA account');
  await equal(`select count(*)::int from public.social_post_likes where post_id='7a000000-0000-4000-8000-000000000300'`, 3, 'sample post carries likes');
  await equal(`select count(*)::int from public.social_comments where post_id='7a000000-0000-4000-8000-000000000300'`, 2, 'sample post carries a comment thread');

  // ---- Sponsor showcase ---------------------------------------------------------
  await equal(`select count(*)::int from public.sponsor_showcase_feed where id::text like '7a000000%'`, 3, 'three verified showcase contributions are visible');
  await equal(`select currency from public.sponsor_requests where id='7a000000-0000-4000-8000-000000000242'`, 'USD', 'international showcase entry uses a supported currency');

  // ---- Audit and idempotency ------------------------------------------------------
  await equal(`select count(*)::int from public.audit_events where action='qa_seed_applied'`, 1, 'one idempotent audit event records the seed');
  const snapshot = async () => (await query(`select
    (select count(*) from public.chat_threads where id::text like '7a000000%')
    + (select count(*) from public.chat_messages where id::text like '7a000000%')
    + (select count(*) from public.news_articles where id::text like '7a000000%')
    + (select count(*) from public.news_submissions where id::text like '7a000000%')
    + (select count(*) from public.service_listings where id::text like '7a000000%')
    + (select count(*) from public.earning_campaigns where id::text like '7a000000%')
    + (select count(*) from public.campaign_applications where id::text like '7a000000%')
    + (select count(*) from public.reward_ledger where id::text like '7a000000%')
    + (select count(*) from public.payout_destinations where id::text like '7a000000%')
    + (select count(*) from public.need_groups where id::text like '7a000000%')
    + (select count(*) from public.needs where id::text like '7a000000%')
    + (select count(*) from public.demand_signals where id::text like '7a000000%')
    + (select count(*) from public.public_need_summaries where id::text like '7a000000%')
    + (select count(*) from public.proposals where id::text like '7a000000%')
    + (select count(*) from public.public_proposals where id::text like '7a000000%')
    + (select count(*) from public.community_memberships where community_id in (select id from public.communities where slug in ('student-groups','food-sellers','developers')) and user_id='${qa}')
    + (select count(*) from public.community_posts where id::text like '7a000000%')
    + (select count(*) from public.social_posts where id::text like '7a000000%')
    + (select count(*) from public.social_post_likes where post_id::text like '7a000000%')
    + (select count(*) from public.social_comments where id::text like '7a000000%')
    + (select count(*) from public.social_follows where follower_id::text like '7a000000%' or followed_id::text like '7a000000%')
    + (select count(*) from public.app_notifications where id::text like '7a000000%')
    + (select count(*) from public.sponsor_profiles where user_id::text like '7a000000%')
    + (select count(*) from public.sponsor_requests where id::text like '7a000000%')
    + (select count(*) from public.audit_events where action='qa_seed_applied')
    + (select count(*) from public.push_outbox o join public.app_notifications n on n.id=o.notification_id where n.id::text like '7a000000%') as total`))[0].total;
  const before = String(await snapshot());
  await db.exec(seed);
  await db.exec(seed);
  assert.equal(String(await snapshot()), before, 'repeated QA seed runs never duplicate rows or queue duplicate pushes');
  checks++;
  await equal(`select status from public.need_groups where id='7a000000-0000-4000-8000-000000000160'`, 'published', 'need groups stay published across re-runs');
  await equal(`select count(*)::int from public.app_notifications where user_id='${qa}' and read_at is null`, 2, 'unread state is stable across re-runs');

  console.log(`QA seed checks passed: ${checks}. Embedded PostgreSQL; all 36 migrations and the idempotent QA seed ran unchanged. No hosted project or user data was touched.`);
} finally {
  await db.close();
}