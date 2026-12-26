# Backend deployment — Project Signal 0.6.19

All thirty-two packaged migrations, including Early Access waitlist, sponsor benefactor types and profile avatar storage, have been applied and recorded in the connected Supabase project. No migration is currently pending.

The repository contains thirty-two migration files. Backend update run `51913990737` on 26 December 2026 applied the previously pending `early-access-waitlist` (`20261225010000_early_access_waitlist.sql`) and `sponsor_benefactor_types` (`20261226010000_sponsor_benefactor_types.sql`) migrations and recorded all thirty-one packaged migrations in the connected Supabase project. Backend update run `51998721397` on 26 December 2026 then applied `profile_avatar_storage` (`20261226020000_profile_avatar_storage.sql`), verified its private bucket, RPC and grant state, and redeployed all twenty-five Edge Functions from the same tree. The connected project has twenty-five active Edge Functions, all redeployed from this source tree. The local migration filenames for `professional_communities`, `community_category_revoke`, `owner_workflows_v0_6_19` and `admin_only_audit_log` match the remote versions recorded during deployment preparation. This avoids Supabase CLI treating already-applied changes as pending migrations.

## Verified backend state

- The remote migration history includes all thirty-one packaged and deployed migrations: foundation, messaging, device verification, community, category-revocation, owner-workflow, admin-audit, social, student-registration, student-academic-verification, KYC document correction, notification category channels, sponsor portal, community taxonomy, news reporter group, profile expansion, social interactions and feed ads, sponsor portal expansion, Early Access waitlist, and sponsor benefactor types. Backend update run `51998721397` applied the `profile_avatar_storage` migration, which adds the private `profile-photos` bucket, the `avatar_url` column and the server-only `save_profile_avatar` RPC; the guarded post-apply checks confirmed the bucket, column, RPC and browser-access restrictions.
- Backend update run `51782312906` applied the eight earlier pending migrations; run `51913990737` applied the remaining Early Access waitlist and sponsor benefactor type migrations and verified schema state and server-only grants for every guarded migration. Waitlist, grant, badge, privilege and sponsor profile/request tables remain service-role only; the public waitlist RPC and authenticated invite redemption grants are verified.
- The service-role-only owner RPCs exist: `manage_owned_service_listing` and `resubmit_news_submission`.
- The packaged admin-only audit migration was applied after inspection found that the deployed audit reader still allowed moderators. The updated function now checks the `admin` role; `PUBLIC`, `anon` and `authenticated` cannot execute it.
- The remote project has 25 active Edge Functions configured in `supabase/config.toml`. Backend update run `51913990737` deployed all twenty-five from this source tree, including the updated `product-api` with sponsor benefactor type support and administrator waitlist/early-access grant actions.
- The same run passed the live public feed, protected endpoint, Android preflight, invalid feed and disallowed-origin checks. Real-account password checks were skipped because no dedicated test credentials are configured, so mailbox and physical-device verification still require operational testing.

## Run the guarded workflow

1. Push the project root to GitHub.
2. In GitHub **Settings → Secrets and variables → Actions**, confirm variable `SUPABASE_PROJECT_REF` is `gnzjjlwkzouppyrmxtoq` and secret `SUPABASE_ACCESS_TOKEN` is an owner-generated Supabase Management API token. Keep the token secret; never put it in `VITE_` variables or source.
3. Open **Actions → Backend update → Run workflow**. Review each pending migration, then set `apply_migration` to `true` when ready. The guarded workflow skips every migration already recorded and applies any future pending migrations in filename version order. All thirty-two packaged migrations are recorded; none are pending. The student directory migration creates no institution entries; load reviewed official NUC/NBTE data separately through a controlled backend process before expecting registry suggestions.
4. Wait for the workflow to finish successfully. It runs regression checks, validates migration/schema state, deploys all twenty-five Edge Functions configured in `supabase/config.toml`, then runs live feed checks.
5. After backend success, run **Android verification and APK** with `release=false` and `live_login=false`.

The workflow is scoped to this existing project. Do not use it to provision a new Supabase project. Do not run `supabase db reset --linked`, manually replay the foundation migrations, or use `migration repair` without first proving the schema is already correct.

## Post-deployment checks

Test owner listing edits and withdrawals using an adult-verified ordinary account; edits must return to pending moderation. Test author resubmission only after an editor requests changes. Test the global audit log with an MFA-authenticated admin and verify that a moderator cannot read it. Also test community membership/revocation, social post/like/comment/follow actions and notification destinations, messaging, device verification and account recovery.

Real mailbox delivery, push delivery, independent identity checks, payouts, privacy fulfilment, backups, reviewed institution data, and physical-device behaviour still require operational verification.
