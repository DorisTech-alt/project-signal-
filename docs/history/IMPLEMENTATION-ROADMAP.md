# Implementation Roadmap and Gap Register

**Current package:** Project Signal 0.6.3 development source  
**Date:** 16 October 2026

## Summary

The v0.6.3 source implements a first pass of the five new product domains, but no PostgreSQL migration, Edge Function deployment, or end-to-end environment has been verified. Treat the new workflows as implementation-ready for staging tests, not as production-live.

The prior v0.5.1 source is a community-needs/proposal prototype with meaningful security design work, but it is not the expanded Project Signal product. The working plan is to preserve usable security patterns while replacing/expanding the product workflows and distribution. No hosted backend, production APK, production website domain, Google Play listing or full product build is verified yet.

## Workstreams

| ID | Workstream | Current state | Acceptance evidence | Priority |
| --- | --- | --- | --- | --- |
| A1 | Product information architecture | Spec written; app UI still reflects legacy prototype | App navigation matches Home/Services/Communities/News/Earn/Profile | P0 |
| A2 | Android package tooling | Capacitor 8 configured; platform project and package not compiled in this environment | Android project syncs, debug APK installs on physical device, release APK/AAB signed | P0 |
| A3 | Separate landing/download website | Static website scaffold is being delivered with downloads disabled | Deployed HTTPS site, verified app details, APK checksum and store link tests | P0 |
| B1 | Auth/profile/roles | Supabase Auth prototype present; production project not connected | Integration tests; role grants only server-side; account settings/delete path | P0 |
| B2 | Services marketplace | Source workflow added in v0.6.3: reviewed listings, private inquiry threads, participant-only messages, block/report and completed-interaction reviews. Backend deployment and provider verification remain outstanding. | Migration/pgTAP pass; account-isolation tests; end-to-end inquiry, status, review moderation and abuse-rate tests | P1 |
| B3 | Professional communities | Source workflow added: published directory, rule display, membership, member-only posts, report/block and staff draft review. Full post-moderation and mute tooling remain incomplete. | Membership and block-policy integration tests; staff queue and report resolution tested | P1 |
| B4 | Reviewed news | Private submissions, source links, editor queue, publish/correct/retract and revision history added. Followed-channel notifications are not implemented. | Editorial permissions, correction/retraction visibility, report flow and audit tests | P1 |
| B5 | Surveys/testing Earn | Campaign drafts, funding confirmation, reviewer approval, application caps, evidence review, appeal and ledger/payout workflows added. Sponsor payment, age-verification provider and payout-destination onboarding remain manual/unconnected. | PostgreSQL concurrency tests, verified-age gate tests, finance reconciliation and payout retry tests | P1 |
| B6 | Curated Crypto Earn | Staff-curated HTTPS directory, second-person publication, risk notes, expiry, pause/retire and reporting added. No wallet/custody. Human source checks and deployed staff roles remain required. | Staff separation-of-duties, URL validation, expiry and public-feed tests | P1 |
| C1 | Moderation/operations consoles | Some legacy moderation/reporting functions exist; role split and current workflow coverage incomplete | Separate editor/moderator/support/finance permissions; audit logs and backup operator | P0 |
| C2 | Privacy/storage | Privacy request intake exists; fulfilment incomplete; uploads not configured | Export/delete fulfilment runbooks/tests, retention, private storage and scanning decision | P0 |
| C3 | Notifications | Not implemented | Consented push/in-app/email notices with preferences, retries and failure monitoring | P2 |
| C4 | Observability and recovery | Incomplete | Crash/error metrics, alerts, backup restore and incident drill records | P0 |
| C5 | Launch governance | Operator, region/vendor review, legal/privacy review, support channel and staffing unresolved | Signed decision log and responsible named owners | P0 |

## Reusable parts from v0.5.1

- Supabase client guardrail rejecting placeholders and preventing privileged secret configuration in the browser.
- Existing RLS migration/test plan as a security reference, subject to migration execution and re-review.
- Idempotent server-mediated submission patterns.
- Public allowlisted feed pattern and separation of raw private submissions from approved public records.
- Report/appeal/audit workflows that can inform news and provider moderation.
- Explicit proposal-specific contact consent and audited contact retrieval patterns.
- Privacy-rights request intake as a starting point only; it is not fulfilment.
- Figma-import SVGs and some reusable visual language.

## What must change rather than be relabeled

- Remove PWA service-worker/manifest distribution; package Android through a native runtime.
- Replace the old single community-needs/proposal framing with the agreed multi-area app.
- Create independent role and state machines for provider verification, news editorial review, professional communities, testing campaigns and cash rewards.
- Add separate website and verified release metadata; do not point a download button to an unbuilt APK.
- Add real notification delivery, storage, export/delete fulfilment, finance ledger and operator controls before their associated functions are advertised as live.

## Suggested build order

1. **Release foundation:** establish repository/build; generate Capacitor Android project; configure app id/icon/splash/accessibility; create the separate website; add release metadata and signing procedure; keep all production download buttons disabled.
2. **Identity and policy:** staging Supabase, auth/profile, role grants, RLS/function tests, account recovery, privacy rights and audit logging.
3. **Services marketplace MVP:** provider onboarding, service cards/search, provider-owned profile editing, contact/message safety, report/block and validated-review rules.
4. **Operations platform:** moderator/editor queues, role separation, reasons, appeals, audit history, staff workload limits and pause controls.
5. **News MVP:** submission, private media handling, review, publication, follows, reports, correction/retraction.
6. **Earn MVP:** sponsor screening, funds-before-recruitment gate, test campaign lifecycle, evidence review, cash ledger and manual payout reconciliation.
7. **Crypto Earn directory:** staff-curated campaigns only; no wallet or custody; review and expiry tracking.
8. **Hardening and launch:** accessibility/low-data/device tests, migration and integration suite, signing, checksum verification, website domain/deployment, privacy/legal/vendor review, support staffing, backup restore and Play Store submission.

## Definition of done for each feature

A feature is not done merely because a card or button is visible. It must have: user journey; status/error states; backend schema; server-side authorization; RLS; test evidence; moderator/support procedure when relevant; privacy/data retention purpose; accessibility and low-bandwidth behavior; analytics limited to what is useful; operational owner; release notes.
