# Backend deployment — Project Signal 0.6.19

The repository contains twenty-nine migration files: twenty-one were recorded in the connected Supabase project during the last inspection, and eight are pending (KYC document correction, notification category channels, the sponsor portal, the Nigerian community taxonomy, the news reporter group, the profile expansion, the social interactions and feed ads, and the sponsor portal expansion). The connected project had twenty-five active Edge Functions. The local migration filenames for `professional_communities`, `community_category_revoke`, `owner_workflows_v0_6_19` and `admin_only_audit_log` match the remote versions recorded during that inspection. This avoids Supabase CLI treating already-applied changes as pending migrations.

## Verified backend state

- The remote migration history includes community, category-revocation, owner-workflow, admin-audit, social, student-registration and student-academic-verification migrations. The KYC document-correction, notification-category, sponsor-portal, community-taxonomy, news-reporter-group, profile-expansion, social-interactions-and-feed-ads and sponsor-portal-expansion migrations are new and pending.
- The service-role-only owner RPCs exist: `manage_owned_service_listing` and `resubmit_news_submission`.
- The packaged admin-only audit migration was applied after inspection found that the deployed audit reader still allowed moderators. The updated function now checks the `admin` role; `PUBLIC`, `anon` and `authenticated` cannot execute it.
- The remote project has 25 active Edge Functions. The deployed `product-api` was older than the source in this ZIP and did not yet include owner listing edit/withdraw, news resubmission or Sponsor Portal actions. The Backend update workflow deploys all twenty-five Edge Functions configured in `supabase/config.toml` so the deployed backend matches this source tree.

## Run the guarded workflow

1. Push the project root to GitHub.
2. In GitHub **Settings → Secrets and variables → Actions**, confirm variable `SUPABASE_PROJECT_REF` is `gnzjjlwkzouppyrmxtoq` and secret `SUPABASE_ACCESS_TOKEN` is an owner-generated Supabase Management API token. Keep the token secret; never put it in `VITE_` variables or source.
3. Open **Actions → Backend update → Run workflow**. Review each pending migration, then set `apply_migration` to `true` when ready. The guarded workflow skips every migration already recorded and applies pending migrations in order: KYC document correction, notification category channels, then the sponsor portal, Nigerian community taxonomy, news reporter group, profile expansion, social interactions and feed ads, and sponsor portal expansion. The student directory migration creates no institution entries; load reviewed official NUC/NBTE data separately through a controlled backend process before expecting registry suggestions.
4. Wait for the workflow to finish successfully. It runs regression checks, validates migration/schema state, deploys all twenty-five Edge Functions configured in `supabase/config.toml`, then runs live feed checks.
5. After backend success, run **Android verification and APK** with `release=false` and `live_login=false`.

The workflow is scoped to this existing project. Do not use it to provision a new Supabase project. Do not run `supabase db reset --linked`, manually replay the foundation migrations, or use `migration repair` without first proving the schema is already correct.

## Post-deployment checks

Test owner listing edits and withdrawals using an adult-verified ordinary account; edits must return to pending moderation. Test author resubmission only after an editor requests changes. Test the global audit log with an MFA-authenticated admin and verify that a moderator cannot read it. Also test community membership/revocation, social post/like/comment/follow actions and notification destinations, messaging, device verification and account recovery.

Real mailbox delivery, push delivery, independent identity checks, payouts, privacy fulfilment, backups, reviewed institution data, and physical-device behaviour still require operational verification.
