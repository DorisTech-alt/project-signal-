# Project Signal 0.6.14 — launch, onboarding and feature review

## What changed

- Preserved the consistent green/mint Signal logo across web icons, Android launcher and native splash assets. Validated launch animation resource targets and the Android 12+ splash configuration.
- The short animated launch screen now says “Getting things ready”. A first-run, three-step animated introduction explains Services, Communities/News and Opportunities before offering Create an account, Log in or Browse first. Next, Back, direct step selection and Skip are available. Returning signed-in sessions bypass the introduction. Main Help can replay it.
- Onboarding uses CSS and existing vector icons, follows reduced-motion settings, moves keyboard/screen-reader focus between steps and works without browser storage. It does not auto-advance.
- Fixed storage access failures that could break the login/resend form or touch-feedback settings. Resend timers work in memory when persistence is blocked.
- Added Retry to failed Explore summary/proposal loads. Simplified leftover development wording in request and privacy screens.
- Added bounded waits for feed/product requests. Public feeds can retry with the public app key if a saved session is rejected; member-only feeds retain their sign-in requirement.
- Product actions reject malformed success responses rather than reporting an unconfirmed save. Failed forms retain their input.
- Expanded browser coverage for onboarding, need retries, privacy requests, reports, proposal interest, consent, services, community posts, news submissions and campaign actions.
- Expanded hosted HTTP checks to all 22 protected endpoints and their Android preflights. Corrected the dedicated-password test to expect device-verification gating. Password-only login must not be treated as a fully authorised app session.
- Android version is 0.6.14, build 614. Refreshed assets are included. No Node.js runtime/backend was added; all build/test commands use Deno.

## Verification

See [docs/QA-0.6.14.md](docs/QA-0.6.14.md) for the feature matrix, exact test boundaries and remaining live/device requirements. No database schema or hosted function source changes were needed for this update. The live project was inspected, not populated with sample users, listings or transactions.

## Build this update

Use the existing Project Signal repository. Copy the contents of `project-signal-app/` into the repository root while preserving `.git` and private configuration. Commit and push to main/master, or manually run:

```bash
gh workflow run android.yml -f release=false -f live_login=false
gh run list --workflow android.yml --limit 5
```

Watch the new run ID, then download its artifact and install `app-debug.apk`. This source ZIP does not contain a compiled APK. Existing GitHub public configuration overrides must refer to the same connected backend. Your existing signing key is required for a signed upgrade.

For local Deno checks:

```bash
deno install --node-modules-dir=auto --allow-scripts=npm:esbuild
deno task test
deno task android:sync
deno task test:browser:install
deno task test:browser
deno task test:live
```

A native APK build also requires JDK 21 and Android SDK 36; the GitHub Android workflow supplies those. Do not install Node.js or use npm/npx commands. The directory named `node_modules` holds compatible dependencies used by Deno.

The connected backend already has all ten packaged migrations and 23 active functions. There is no new migration in this update. If redeploying packaged functions, leave `apply_migration=false` unless the guarded workflow identifies a missing reviewed migration. Do not manually replay migrations.
