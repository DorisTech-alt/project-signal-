# Project Signal v0.5.1 — Security Review Notes

This is a developer review checklist, not a penetration test or certification.

## Changes made in v0.5.1

- Public need summaries compute the unique-person count at read time. The Explore screen is now wired to query only `need_summary_feed`, and it deliberately keeps an honest empty state when the backend is unset, unreachable or returns no published summaries. The feed requires at least five distinct accounts, a published group, a passed contextual re-identification check and a published privacy-reviewed summary.
- Public proposals are only visible while the underlying proposal/provider are approved, the linked public summary remains published and privacy-reviewed, the group is still eligible, and terms are current and not withdrawn.
- Proposal-interest recording, granting contact consent and retrieving consented contact are checked against the same live public safety gate. This closes the stale cached-count path where a summary could otherwise continue to appear after the group shrank below five.
- Added idempotent `submit-report`, moderator-only `get-report-queue`, and moderator-only `review-report` Edge Functions and service-only database RPCs. Reporting validates that the target remains available in a public-safe view. Report creation opens a moderation case and audit event; safety reports receive urgent triage, and privacy/harassment reports receive high triage.
- Report volume is capped at ten per reporter per hour by the database-side staging guard. This is a provisional control, not an abuse-validated production threshold.
- Removed the requester UUID from provider-contact access audit metadata; the consent id and approved scope remain for an auditable event trail.
- Contact sharing requires a distinct, intentionally configured contact email rather than silently falling back to the account-login email. Changing or creating the stored contact method revokes active consents and leaves a consent-history event. Provider access rechecks the configured email and, where approved, phone before returning anything.
- Fixed the need-review response so an appeal deadline is returned only for rejection decisions; approval decisions return a null deadline, matching the stored review record. Added null-safe decision/target checks to service-side validation.
- Connected an authenticated report form to live published need summaries and proposals. It reports the actual safe-feed identifier, uses a retry-stable idempotency key, provides fixed report reasons and limits details, and states that only a human review can decide what happens.
- Connected the Explore page to `public_proposal_feed` and non-binding proposal-interest recording through the authenticated `set-proposal-interest` Edge Function. The UI shows current published terms and currency-aware amounts. A real published proposal can proceed to a live consent UI after terms-review interest is stored.
- Added authenticated privacy-rights request intake for access/correction/deletion. Submission is idempotent, audited by a database trigger, rate-limited provisionally to five per account in 24 hours, and cannot be inserted directly by browser roles. Request fulfilment is not automated; deletion requests do not instantly delete accounts.
- Added a server-filtered provider proposal list RPC and Edge Function. It returns only the signed-in owner’s eligible published proposals, logs the list access and removes proposals as soon as linked demand becomes unsafe. Provider contact retrieval is wired to the existing server-only access RPC, which rechecks the current gate and logs each successful access; the frontend omits requester IDs and clears displayed values after one minute. Access is one contact per request, not a bulk list.
- Added pgTAP assertions for live feed/provider list suppression, contact-method-triggered consent revocation, consent-status access, contact access audits and browser-role denial of privileged RPCs.

## Important boundaries

- The database migration and pgTAP suite (45 assertions) have **not** been executed against PostgreSQL in this environment. The new SQL should be treated as unverified until `supabase db reset` and `supabase test db` pass in a disposable local environment.
- Dependency-backed `tsc -b` and Vite production build were not verified because npm dependencies were unavailable in the authoring environment. Syntax transpilation and static assertions are narrower checks.
- The Supabase project is not connected or deployed. No actual user records or secrets were added. Placeholder entries copied literally from `.env.example` are treated as unconfigured, not as a working backend.
- Report forms cover published need summaries and proposals; provider/pilot target forms are not connected. The live proposal feed, interest recording, requester consent/settings, provider-side audited contact view and privacy-request intake are wired but unverified against an actual Supabase deployment.
- Provider onboarding/verification, proposal creation/versioning, safe grouping/summary review, notification delivery, privacy-request fulfilment, data export/deletion workflows, backup restoration and live incident exercises still need implementation/testing.
- The `provider_profile_id` field is an opaque identifier in the public proposal feed to allow provider-level report targeting; do not expose private owner/contact identity through this field.
- Cross-origin policy, rate limits, storage, retention schedule, project region, subprocessors, support ownership and moderator staffing still require deployment-specific decisions.

## Release gate

Do not deploy or use real participants until the founder has a Phase 1 research decision, identified legal/operator party and pilot community, community permissions, a named moderator and backup, monitored support/privacy contact, counsel/privacy review, and a reviewed data region/vendor configuration. Passing static checks alone is not launch approval.


## v0.6.2 follow-up hardening (source changes; database execution still required)

- Added `20261018221342_default_privilege_hardening.sql` to remove default browser grants on future public-schema tables/sequences and default `PUBLIC` function execution. Future RPCs must receive explicit grants.
- Added `rls_hardening_test.sql` for role-table privileges, audit/moderation table isolation and RLS enabled on every current public base table.
- These additions do not replace applying migrations and running the full pgTAP suite on a disposable PostgreSQL/Supabase instance. PostgreSQL default privileges apply to objects created by the migration owner; confirm the migration role in staging.
- CORS currently allows `*`; authenticated endpoints still validate JWTs and role checks in service-only RPCs, but origin allowlisting remains a deployment hardening task before production.


## v0.6.3 product-domain review

- Added `RLS-REVIEW-v0.6.3.md` with table/grant/view boundaries, privileged RPCs, adult verification, manual finance gates and outstanding staging tests.
- Product-domain direct browser writes are revoked. Public feeds are fixed-column views for approved services/reviews, published communities, member-only community posts, published/corrected/retracted news, fully funded campaigns and reviewed official crypto links.
- New workflows enforce service participant checks, membership checks, campaign cap locking, evidence review before ledger credit, a single time-limited appeal, independent editorial/service/campaign/payout review, adult verification and verified payout destination references.
- `npm test` and TypeScript syntax transpilation pass; PostgreSQL/pgTAP, semantic TypeScript build, deployed Edge Function and Android tests remain unverified.
- Security reference: https://supabase.com/docs/guides/database/postgres/row-level-security — grants and RLS must both be correct, and views must be reviewed because default views may bypass RLS.
- Security reference: https://supabase.com/docs/guides/functions/auth — `verify_jwt` is only one layer; the handler must also authenticate/authorize the caller.
- Security reference: https://supabase.com/docs/guides/functions/secrets — secret/service-role keys stay server-side and must never be bundled into the frontend or APK.
