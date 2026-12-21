# Engineering review — Project Signal 0.6.4

Reviewed 18 October 2026. This document describes source changes and local evidence. It does not certify a production deployment.

## Verified defects and corrections

| Finding | Correction |
| --- | --- |
| The shared HTTP module exported no `jsonResponse`, although all functions imported it. Several handlers passed `Request` as the status argument. | Added a typed JSON response helper and repaired all response call sites. Added backend semantic checking. |
| Native Android origin was omitted, and old authoring-environment hosts were trusted by default. | Explicit native HTTPS configuration; shared native origin defaults; environment-controlled web allowlist; origin checks in POST handlers. |
| JSON body size was checked only after reading the entire body. | Stop and cancel the stream at 16,000 bytes, before allocating the complete payload. |
| Rejoining a community unconditionally overwrote muted/banned/removed memberships. | Transactional membership RPC preserves restricted states; only staff can restore them. |
| Post creation used separate membership checks, a count and an insert. | Transactional RPC uses community and user locks to enforce membership and the hourly posting cap. |
| Direct post-table reads lacked community publication and reciprocal block checks. | RLS uses restricted publication and block predicates; both block directions are enforced. |
| No member or post enforcement workflow was exposed. | Staff queue includes recent posts/members; hide, restore, remove, mute, ban and restore-membership controls require role checks and recorded reasons. |
| Reward balance summed a limited client-side history and ignored payout reservations. | Server SQL aggregates the full ledger and subtracts requested/under-review/approved payouts. UI selects verified destinations rather than asking users to type references. |
| Finance could not reject a payout after its destination was disabled. | Rejection releases the reservation without requiring a currently verified destination. Approval/payment still require verification. |
| Reward records could be updated or deleted by privileged application paths; debit signs were unconstrained. | Append-only ledger trigger and sign constraints. Adjustments remain explicit entries. |
| Campaign budget could be lower than the total promised rewards; hidden/future campaigns could be addressed directly. | Budget constraint covers all slots; application trigger rejects sponsor self-participation and blocked participants; future campaigns stay out of the feed. |
| Product sections reused state across navigation/account changes. | Account/section keyed boundaries, cleared sign-out drafts and credentials, and remounted private screens. |
| Sample proposals, local consent demonstrations and training actions appeared in the product. | Replaced with factual empty states; unavailable submissions cannot display a false success. |
| Retracted stories were labelled published. | Explicit withdrawal label and reason. |
| Native Android source was absent. | Generated Capacitor Android project, branded vector resources, version 0.6.4 / code 604, backup disabled and cleartext disabled. |

## Local evidence

- Dependency installation completed with the lockfile; frontend semantic compilation and production bundling passed.
- All 19 Edge Function sources passed the local TypeScript semantic check against the pinned Supabase SDK. Deno deployment was not performed.
- Four application migrations applied unchanged to embedded PostgreSQL with pgcrypto enabled. Thirty-six regression assertions cover community restrictions, RLS, reciprocal blocks, roles, posting quota, ledger integrity, campaign access and payout lifecycle.
- Nineteen HTTP regression assertions cover JSON responses, native/configured origins, method enforcement, invalid and oversized streamed input, and diagnostic redaction.
- Existing website release checks pass and downloads remain disabled.
- Browser execution was blocked: no Chromium runtime was installed, and the browser download returned an invalid archive. Visual layout and interactive browser checks are not claimed.
- Native Android generation and Capacitor synchronisation completed. Android SDK compilation, release signing and physical-device testing remain outstanding.

The database harness stubs `auth.users` and `auth.uid()`; it is not a substitute for hosted Auth/PostgREST integration or concurrent-session tests. The existing pgTAP suites remain included but were not executed in a Supabase instance.

## Remaining implementation and operational work

1. Apply migrations and deploy functions to staging; validate real Auth, email confirmation/recovery, session expiry, PostgREST policies and every staff role across separate accounts.
2. Test simultaneous joins/posts, campaign slot reservations and payout requests in independent database sessions. The local harness runs serially.
3. Connect approved adult-verification and payout-destination onboarding processes. Current locked actions intentionally remain unavailable without independently populated records.
4. Implement provider-owned listing editing/withdrawal, news resubmission after requested changes, notifications/preferences, and complete report/privacy fulfilment consoles.
5. Add cursor pagination for long histories and per-conversation message retrieval. Current lists have bounded limits; full financial balances are independent of those limits.
6. Connect sponsor payment collection, finance reconciliation and support procedures. No automatic transfer or crypto custody is implemented.
7. Verify Android build/signing, device back navigation, accessibility, keyboard behaviour and lifecycle handling. No installable APK is delivered.
8. Configure production operator/contact details, publish the final privacy notice, and complete backup/restore and incident exercises before public launch.

## Deployment order

Back up any existing database and assess the new constraints against existing records. The forward migration intentionally fails rather than silently changing invalid ledger, budget or review-reference data. Resolve invalid records through the operator's audited procedure first. Apply `20261018221356_operational_hardening.sql` after the three earlier migrations, then deploy the updated functions and client together. Do not replace existing tables or seed staff/verification records from the browser.
