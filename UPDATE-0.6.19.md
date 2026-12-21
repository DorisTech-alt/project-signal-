# Project Signal 0.6.19 — Provider and editorial workflow completion

## App updates

- Providers can view their own service listings, edit active listings and withdraw them without deleting their history. Any edit returns the listing to pending review before it appears publicly again.
- Authors can revise and resubmit a story only when an editor has requested changes. Resubmission goes back to the editorial queue and does not publish automatically.
- Provider listing and news submission histories now use stable 30-record keyset pagination with a Load older control.
- Existing account notifications already supported a 30-record older-page flow and Android device opt-in; these remain available in this version.
- The inactivity lock page now has a calm animated security badge and ambient background, with animation disabled for users who prefer reduced motion. The inactivity timeout and authentication checks are unchanged.

## Backend and data safety

Migration `20261104052014_owner_workflows_v0_6_19.sql` adds service-role-only database functions for owner listing changes and news resubmission. Both functions lock and verify the target row, check the authenticated owner ID supplied by the validated Edge Function, restrict allowed status transitions, and write audit events. The Edge Function independently validates fields and requires the account's existing adult-verification state.

Migration `20261104052014_owner_workflows_v0_6_19.sql` was applied successfully to the configured active Supabase project. The migration history and service-role-only function permissions were verified afterward. Apply the migration separately to any other environments. The matching Edge Function source must still be deployed for the owner controls to work end to end; this source package does not deploy Edge Functions.

## Validation status

Frontend type-check and production web build passed. The owner workflow migration passed all 156 embedded database checks; the hosted functions were confirmed security-definer and unavailable to `authenticated` directly. Run browser tests and the Android workflow before release. A successful source build is not an APK. APK compilation, signature verification and physical-device checks have not been performed in this workspace. Android version code: 619. App version: 0.6.19.


## Browser regression hardening (November 4, 2026)

- Safe account and product routes now restore from URL hashes on refresh; transient draft/review/confirmation screens still return to Home because their state is not persisted.
- Successful Supabase `SIGNED_IN` events no longer force a redirect from Account to Home. The user remains on the screen where sign-in was requested.
- Browser tests that exercise login, account settings, KYC, messaging, session locking, authenticated product actions, reliability, screen guides, or submissions now navigate explicitly to `/#account`. Public Home and onboarding tests remain on `/`.
- Static verification now guards the safe deep-link behavior, test entry routes, and removal of superseded migration filenames.
- Remove superseded migration files from an existing clone before testing/pushing: `20261024100000_professional_communities.sql`, `20261104000000_community_category_revoke.sql`, `20261104020000_admin_only_audit_log.sql`, and `20261105000000_owner_workflows.sql`. The timestamped 2026-11-04 migrations in this release are the canonical files for the connected project.
