# Project Signal RLS and backend security review — v0.6.3

## What is implemented in source

- The new `product-api` uses `verify_jwt = true`, revalidates the caller JWT in the handler, and applies an `APP_ALLOWED_ORIGINS` allowlist instead of wildcard CORS. Set the exact production origin before deployment. Existing legacy Edge Functions still use the shared wildcard CORS helper and need equivalent origin hardening before public launch.

### Access model
- New product tables have RLS enabled in `20261018221344_product_domains.sql`.
- `anon` and `authenticated` are explicitly revoked from new base tables; browser reads are granted only where required and writes go through the authenticated `product-api` Edge Function and service-only RPCs.
- New staff roles (`editor`, `community_moderator`, `campaign_reviewer`, `finance_reviewer`, `support`) are allowed by the role constraint but are not self-assignable. The existing user-role table has no direct browser grants.
- Privileged SQL functions use `SECURITY DEFINER` with an empty `search_path`, schema-qualified references and explicit execute grants to `service_role` only.
- Staff review functions check roles in the database as well as in the Edge Function. Self-review is rejected for news, campaign evidence, campaign applications, appeals, payouts and service reviews.

### Public-safe views
- `service_listing_feed`: approved listing fields only, with blocked-account filtering.
- `service_review_feed`: published review fields only.
- `community_directory`: published community metadata/rules only.
- `community_post_feed`: published posts only, visible to active members, filtered by block relationships.
- `news_feed`: published/corrected stories and visible retraction notices; retracted story body is blanked.
- `funded_campaign_feed`: only published, fully funded, non-expired campaigns.
- `crypto_campaign_feed`: only staff-published, non-expired official HTTPS links with review/risk metadata.

These views intentionally use allowlisted fields and fixed predicates. Supabase documents that ordinary views may execute with the view owner's privileges and bypass underlying RLS; therefore view predicates and grants must be tested as carefully as base-table RLS. No base table should be granted directly just to make a view work.

### High-risk state transitions
- Campaign applications reserve a slot under a row lock and require an active, fully funded campaign.
- Evidence approval creates the reward ledger credit in the same transaction as the review decision.
- Appeals are limited to one per application and a seven-day review window.
- Payout requests require an independently verified destination reference, adult verification, a minimum amount and enough net ledger balance after pending requests. Finance approval and payment recording are role-gated and audited; the payment reference is unique.
- Age verification is server-recorded in `profiles.adult_verified_at`. No self-service checkbox can set it. There is no external verification vendor integrated yet, so Earn applications and payouts must remain locked until that approved process exists.
- Crypto Earn is a curated link directory only. It does not create wallets, store private keys, hold crypto, or issue token withdrawals.

## Test coverage added

`supabase/tests/product_domains_test.sql` checks direct browser writes are denied, base tables have RLS, safe views are readable where intended, private tables are not readable directly, and privileged RPCs are not executable by `authenticated`.

`npm test` passes the Node-only static checks and website release tests. TypeScript files pass syntax transpilation. These are not substitutes for executing PostgreSQL/pgTAP tests.

## Not yet verified / remaining before launch

1. Run both migration files on a disposable local Supabase database and run `supabase test db`; inspect actual policies, grants, views and function signatures.
2. Test with real `anon`, two normal users, provider, moderator, editor, campaign reviewer, finance reviewer and admin accounts, including cross-user ID attempts, role escalation, duplicate/replay requests, blocked-user interactions, concurrent campaign applications, ledger balance races and payout retries.
3. Run Supabase Security Advisors and inspect every view/function privilege.
4. Some content submissions and their audit inserts are currently separate service-role requests rather than a single transaction. Convert these to atomic RPCs before public launch so a failed audit insert cannot leave a successful write reported as failed.
5. Implement an approved age-verification integration and a verified payout-destination onboarding process; do not manually mark production users verified without a reviewed process.
6. Add a sponsor payment/reconciliation integration or formal manual operating runbook; no automatic sponsor payment is implemented.
7. Complete support staffing, incident response, backup/restore, data export/deletion fulfillment, rate-limit telemetry and privacy/legal/vendor review.

## Deployment decision

**Not production certified.** The new schema and Edge Function source are a substantial implementation milestone, but no hosted database migration, pgTAP suite, deployed Edge Function, APK, or physical-device test was executed during this run. Do not launch with real user data until the outstanding checks pass.
