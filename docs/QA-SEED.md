# QA seed — idempotent sample content for visual testing

The QA seed fills every major screen with realistic Nigerian sample content so
the APK and web builds can be visually tested without creating real listings,
posts, applications, purchases or payouts.

- Seed SQL: `supabase/seed/qa_seed.sql` (not a migration; it is never applied
  by the guarded Backend update workflow and never ships inside an APK).
- Apply script: `scripts/qa-seed.mjs` (owner-run, Management API, `--apply`
  guard required).
- Regression test: `scripts/test-qa-seed.mjs` (`deno task test:qa-seed`, also
  part of `deno task test` and CI). It runs all 34 migrations in embedded
  PostgreSQL, applies the seed twice against a fixture QA account and asserts
  idempotency plus per-screen content.

## What is seeded

| Screen | Content |
| --- | --- |
| Messages | One accepted private chat with 4 messages and relative times, one pending message request (Accept / Decline UI), and group chat messages in Student Groups. |
| News | Two published stories: one student-relevant (LASU textbooks) and one regular (Ikeja repair apprenticeship), with byline, source and relative publish times. |
| Services | Four approved listings with distinct Nigerian areas and "From ₦" price notes: barber (Ikeja), phone repair (Allen Avenue), dispatch rider (Surulere), wig seller (Bodija, Ibadan). `service_listings` has no image columns, so the UI renders category icons. |
| Earn | Three published funded tasks (survey, app test, website test) with NGN rewards, requirements and availability text — no countdown timers. One approved QA application with a reward-ledger history row and a verified sample bank payout destination. No payout requests are ever seeded. |
| Communities | The QA account joins Student Groups (open), Food Sellers (work-verified) and Developers (open). Sample posts and group chat messages fill them. The requested groups (News Reporters, Food Sellers, Electricians, Student Groups, Wig Sellers, Developers) already exist through the community taxonomy migrations; covers use the approved frontend icon/visual fallbacks. |
| Needs | Two published privacy-gated need summaries (five distinct signal accounts each) and one approved provider proposal visible in Explore Needs and Provider Proposals. |
| Notifications | Four sample notifications grouped Today/Earlier (verification update, new message, community reply, sponsor update), two unread. |
| Social | Three sample posts, likes, a comment thread with a reply, and two-way follows so Discover, Following, Followers and Like/Comment/Share/Save/Report all have content. The Official Welcome post is untouched. |
| Sponsor Showcase | Three fulfilled contributions: Goke Enterprises (Company, Nigeria — 30 textbooks for LASU students, ₦70,000), Grace Chapel (Church, Lagos — school fees support for UNILAG students, ₦150,000) and Northstar Tech (International, Canada — engineering scholarships, USD 2,000). The showcase currency check allows only NGN/USD/GBP/EUR, so the CAD amount is recorded as USD minor units and labelled as such. |
| Payout | A verified sample Guaranty Trust Bank destination for the QA account so the payout UI lists a destination. The pending → verified transition remains a finance action (`record_account_verification`); nothing fakes a withdrawal. |

## Rules honoured

- **Idempotent.** Every insert uses a fixed `7a000000-…` UUID with
  `on conflict do nothing/update`; repeated runs never duplicate rows or queue
  duplicate pushes. Relative timestamps refresh on re-run so Today/Earlier
  grouping stays fresh. The append-only reward ledger is insert-only.
- **No production damage.** The seed only inserts sample rows; it never
  deletes or modifies real user data, never creates `payout_requests`, and
  never fakes paid purchases or payouts.
- **Sample data only.** People use reserved `projectsignal.invalid` email
  addresses and fictional names; content is labelled "QA sample" where the
  schema allows a note (sponsor entries, ledger notes, stories).
- **Guards respected.** Creators hold `adult_verified_at`, providers hold
  approved artisan/trader verifications and the news author holds an approved
  reporter application, so creation-quota and verification gates accept the
  seed. Every creator stays below the per-day creation quota.
- **Service-role only.** The seed runs through the Management API as a
  privileged role; browser roles keep all existing RLS restrictions.

## How to run

### Locally (embedded PostgreSQL, no hosted project touched)

```sh
deno task test:qa-seed
```

### Against the hosted project

1. Use an existing QA account email (for example the device-verified test
   account). If the email does not exist, the script creates a confirmed
   sample account with a reserved password placeholder — that account cannot
   sign in with a password, so prefer an existing account for
   device-verified sign-in testing.
2. Run with a Supabase Management API token:

```sh
SUPABASE_ACCESS_TOKEN=<management-token> \
SUPABASE_PROJECT_REF=gnzjjlwkzouppyrmxtoq \
deno run --allow-env --allow-net --allow-read scripts/qa-seed.mjs \
  --apply --email <qa-email>
```

3. Optional photos: set `SUPABASE_SERVICE_ROLE_KEY` to also upload generated
   placeholder images to the private `app-photos` bucket
   (`qa-seed/social-sample-post.png`, `qa-seed/news-sample-photo.png`) and bind
   them to the seeded post/story. Operators may replace the objects at the same
   paths with approved Nigerian imagery; without the key the seed stays
   text-only. `--skip-images` disables uploads explicitly.

User-scoped chats and notifications follow the latest `--email` on re-runs;
for the cleanest result always seed with the same QA email.

### Removing the seed

All seeded rows share the `7a000000-0000-4000-8000-` UUID prefix. An operator
can remove sample content with a reviewed delete transaction scoped to that
prefix (chats, posts, notifications, listings, campaigns, sponsor entries,
memberships, follows, ledger rows and audit event). The seed never touches
rows outside the prefix except the QA account's own attachments, which are
re-pointed to the current `--email`.

## Known gaps

- Service listings and community covers have no database image columns; the
  UI uses category icons and the approved frontend visual fallbacks.
- The showcase currency constraint excludes CAD; the Northstar entry is stored
  in USD minor units and labelled accordingly.
- Seeded KYC verifications carry no identity documents (the gates check the
  application status only); real verification flows remain untouched.