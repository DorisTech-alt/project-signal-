# Project Signal 0.6.19 — start here

This is the reviewed source package. It does not contain a compiled APK. GitHub Actions builds the Android APK and AAB.

## 1. Push to GitHub

For a phone-based setup, follow [TERMUX-GITHUB-GUIDE.md](TERMUX-GITHUB-GUIDE.md). Push the contents of `project-signal-app` as the repository root. The root must contain `deno.json`, `android/`, `supabase/`, `src/` and `.github/workflows/`.

## 2. Configure GitHub Actions

Under **Settings → Secrets and variables → Actions**, configure:

| Type | Name | Value |
|---|---|---|
| Variable | `SUPABASE_PROJECT_REF` | `gnzjjlwkzouppyrmxtoq` |
| Variable | `VITE_SUPABASE_URL` | `https://gnzjjlwkzouppyrmxtoq.supabase.co` |
| Variable | `VITE_SUPABASE_PUBLISHABLE_KEY` | Matching publishable key from this project |
| Secret | `SUPABASE_ACCESS_TOKEN` | Owner-generated Supabase Management API token |

Do not add a service-role/secret key, database password or management token as a `VITE_` variable.

## 3. Deploy the backend before building/testing

The connected backend was checked on 4 November 2026. Its fourteen recorded migrations include the community, category-revocation, owner-workflow and admin-only audit-log changes. The social-experience migration is packaged separately and is pending deployment. The packaged migration filenames have been aligned with their actual remote versions. The admin-only audit correction has been applied and verified.

Run **Actions → Backend update → Run workflow** with `apply_migration=true` only after reviewing the pending social migration. The guarded workflow skips recorded migrations, applies the social migration once, then verifies the connected schema and deploys the checked-in Edge Functions. Require a successful run before using the new app features.

Do not run `supabase db reset --linked` or manually replay production migrations.

## 4. Build and install a test APK

Run **Actions → Android verification and APK → Run workflow** with:
- `release`: `false`
- `live_login`: `false`

Wait for a successful run, then download the `project-signal-android-<run number>` artifact from the workflow's **Artifacts** section. Extract `app-debug.apk` and install it on Android. This is a debug-signed test build, not a store release.

## 5. Signed release

For a signed APK/AAB, create and back up your own keystore. Add GitHub Actions secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD`, then run the Android workflow with `release=true`. Never commit the keystore. Keep the same signing key for future app updates.

## 6. Owner and operational setup

- Create and confirm the intended administrator account, then run `supabase/bootstrap-admin.sql` in the correct Supabase SQL editor as the project owner. Enrol and verify MFA.
- Configure SMTP and the four matching HTML templates in `supabase/templates/` for email-code flows. Real mailbox delivery must be tested separately.
- Test owner listing changes, news resubmission, community access, moderation and admin-only audit-log access.
- Test the installed APK on a physical Android device, including login, email proof, MFA, keyboard, rotation, back navigation, inactivity lock, offline handling and notifications.

Payouts, independent identity checks, privacy fulfilment, push delivery, backup restoration and physical-device behaviour remain operational checks; a passing build does not certify them.
