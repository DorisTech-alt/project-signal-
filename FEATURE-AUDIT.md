# Project Signal — Feature Audit, Gaps and Handoff

- **Audit date:** 26 December 2026
- **Repository:** `DorisTech-alt/project-signal-`
- **Audit baseline:** `8fbdc40` (`main` before the Android lint fix and this report)
- **Android lint fix commit:** `f5d7eda`
- **Android CI verification:** Run `51938194103` on `f5d7eda` — passed (debug APK lint/build, browser tests, regression checks, artifact upload)
- **Profile avatar / Settings / sponsor & staff cleanup commits:** `89feea4` (private `profile-photos` storage, server-side profile save, migration `20261226020000`) and `8fc7cb5` (grouped Settings & privacy, APK admin/moderator tooling removal, sponsor country tabs, unified Early Access invite copy, Preview label removal)
- **Android CI verification for `8fc7cb5`:** Run `51989265636` attempt 2 — passed (debug APK lint/build `lintDebug testDebugUnitTest assembleDebug`, all browser tests, regression checks, artifact `project-signal-android-272` uploaded). Attempt 1 failed once at the Gradle step on transient infrastructure; the unchanged-source rerun passed. The uploaded debug APK's bundled assets were inspected and contain no sponsor setup tooling, `admin_notice`, or `Preview`/`auth-release` labels.
- **Backend migration applied:** Backend update run `51998721397` on `353e510` — `profile_avatar_storage` (migration 32) applied and recorded with its guarded post-apply checks; all thirty-two migrations are now recorded and all twenty-five Edge Functions (including the updated `product-api`) were redeployed and live-checked.
- **Official welcome post migration applied:** Backend update run `52152964219` on 27 December 2026 — `official_welcome_post` (migration 33) applied and recorded with its guarded post-apply checks; all thirty-three migrations are now recorded and all twenty-five Edge Functions were redeployed and live-checked. The seeded official welcome post is guest-readable on Home and Social through the public-safe `official_welcome_feed` route.
- **App/package version:** `0.6.19` (`versionCode 619`)
- **Product specification used:** `docs/PRODUCT-SPECIFICATION-v1.0.md`

This document records what actually works, what is implemented but needs deployment or operator configuration, what is partial, and what is advertised but not implemented. It is also the resume point for follow-up work.

---

## 1. Audit method and boundaries

What was checked:

- Source and wiring across the app (`src/`), standalone portals (`web/admin`, `web/sponsor`, `web/landing`), Supabase Edge Functions (`supabase/functions/`), migrations (`supabase/migrations/`), Android host (`android/`), and CI workflows.
- Static verification, TypeScript checks, Vite builds for app/admin/sponsor/landing, database/RLS tests, and mocked-browser regression tests.
- Read-only live backend probes against the connected Supabase project (`https://gnzjjlwkzouppyrmxtoq.supabase.co`) for public feeds, access gates, CORS, and the waitlist RPC.
- DNS/HTTP probes for the public domains and the connected Vercel account for deployments.
- GitHub Actions run history and repository configuration names (no secret values were read or printed).

What was **not** possible in this environment:

- No Android SDK/emulator locally; Gradle lint and debug APK compilation were verified in GitHub Actions run `51938194103`, while physical-device behavior remains unverified.
- No dedicated production user or staff credentials, so authenticated live flows (KYC review, moderation, uploads, messaging, payouts, admin actions) were tested only with fixtures/mocked browser tests, not against production data.
- No production writes were made. The waitlist RPC was probed only with deliberately invalid input so it returned a validation error without inserting a row.
- No real email delivery, Firebase push delivery, Google Play purchase, or bank/cash payout was exercised.
- No Deno binary locally; Node was used for compatible TypeScript/build/static/browser commands. `scripts/test-student-verification.mjs` imports `npm:` specifiers and needs Deno (or an equivalent Deno-aware runner) to run.

---

## 2. Executive summary

- **The backend is deployed and live public read paths respond correctly.** Backend run `51913990737` succeeded, applied the pending migrations, and redeployed all 25 Edge Functions. Public feeds return 200; sign-in-gated feeds and authenticated actions correctly reject anonymous callers.
- **Most core product workflows are implemented in source and covered by mocked-browser tests:** auth/onboarding, KYC, student verification, services marketplace, communities/social, reviewed news, earn campaigns, crypto directory, early-access waitlist/invites, privacy/reporting, and the admin/sponsor portal screens.
- **Several launch-critical paths are not usable in production yet:**
  1. Needs → provider proposals → moderation is **not connected end-to-end**. Users can submit a need, but there is no product path to create provider profiles/proposals/public proposals, and no admin UI for need moderation/appeals. Explore/Provider proposal screens cannot be populated through the shipped product.
  2. The **admin portal and sponsor portal are not deployed**, their domains do not resolve, and Edge Function CORS blocks their origins. Operators cannot run review/moderation/finance queues in production.
  3. **Billing/purchases are not wired** (`getPlayBillingAdapter()` returns `null`), and several Plus/Premium and landing-page features are advertised but not implemented.
  4. **Email SMTP/templates and Firebase push are not configured**, and Android release signing/APK/AAB has not been produced.
  5. **Early-access `priority_verification` and `boost_credit` are stored/displayed only**; only `early_supporter` badge and `plus_trial_days` entitlement have functional effects.
- **Android `lintDebug` failure fixed and verified in CI:** removed API 27/29-only XML attributes from base `values/styles.xml`, configured system bars at runtime with API guards in `MainActivity.java`, and guarded by `scripts/verify-static.mjs`. GitHub Actions run `51938194103` on commit `f5d7eda` passed `Compile and lint debug APK`, all browser tests, regression checks, and artifact upload.
- **Documentation drift fixed:** `docs/BACKEND-DEPLOYMENT.md` and `supabase/README.md` previously said 29 migrations were applied and that Early Access/sponsor benefactor migrations were pending. Both were updated in this pass (along with the corresponding static-doc assertions) to reflect run `51913990737`, all 31 recorded migrations, and 25 deployed functions.

---

## 3. Status legend

| Status | Meaning |
| --- | --- |
| **WORKS** | Implemented and verified locally; live read-only checks pass where applicable. |
| **NEEDS CONFIG** | Code is implemented, but external deployment/configuration or real-account UAT is still required. |
| **PARTIAL** | Some pieces work, but a required user or operator path is missing or disconnected. |
| **NOT IMPLEMENTED** | Advertised or implied in UI/landing copy, but no functional product implementation exists. |

---

## 4. Feature-by-feature audit

| # | Feature | Status | Short verdict |
| --- | --- | --- | --- |
| 1 | Onboarding, signup, login, recovery, device checks | **NEEDS CONFIG** | Code and mocked browser flows pass; real SMTP/templates and live account UAT are pending. |
| 2 | Account security, session lock, screenshot protection, delete account | **NEEDS CONFIG** | Implemented and covered by fixture/static tests; device-native behavior needs physical-device UAT. |
| 3 | Adult KYC / identity verification | **NEEDS CONFIG** | Applicant flow, private storage, admin MFA review, correction/withdrawal, retention worker implemented; review is manual (no NIMC/liveness/malware/payment provider); admin portal undeployed. |
| 4 | Student verification | **NEEDS CONFIG** | Applicant flow, document upload, admin review and directory search implemented; institution directory unseeded; admin portal undeployed. |
| 5 | Needs, provider proposals and consent-gated contact | **PARTIAL** | Need submission and consent APIs/UI exist, but moderation/appeals UI and provider/proposal creation are missing. |
| 6 | Services marketplace | **WORKS** (content empty) | End-to-end listing, moderation, inquiry/chat, completion, review moderation and reporting implemented; live public feed is 200 but empty. |
| 7 | Professional communities and social feed | **NEEDS CONFIG** | Community, occupation access, moderation, posts, social graph, photos and feed ads implemented; production content mostly empty and operator portal undeployed. |
| 8 | Reviewed news and reporters | **NEEDS CONFIG** | Reporter application/review, submissions, editorial changes/corrections/retractions and photos implemented; live feed 200 but empty; editor portal undeployed. |
| 9 | Earn hub, campaigns and payouts | **NEEDS CONFIG** | Campaign funding/review, applications/evidence/appeals, ledger and payout review implemented; payout execution is external/manual; live campaigns empty. |
| 10 | Crypto Earn | **NEEDS CONFIG** | Curated official campaign directory with staff double-control and risk/expiry fields works; no wallet/custody by design; landing copy contradicts this. |
| 11 | Sponsor Portal | **PARTIAL** | Android showcase + link work; standalone sponsor portal source is complete but not deployed, CORS-blocked, and currently requires Android KYC first. |
| 12 | Admin portal | **NEEDS CONFIG** | Source implements MFA/role-gated queues, review desks, waitlist, sponsors, news, KYC/student; not deployed and CORS-blocked; no need-moderation UI. |
| 13 | Early access / waitlist / invites | **PARTIAL** | Waitlist RPC is live and validated; invite redemption, badge, admin tools and Plus trial days implemented; priority verification and boost credits are display-only. |
| 14 | Plan & Billing | **PARTIAL / NOT IMPLEMENTED** | Plan status UI and placeholder states work; purchases/restore are disabled with no adapter; advertised plan features are mostly unimplemented. |
| 15 | Messaging and notifications | **NEEDS CONFIG** | In-app messaging/inbox implemented and fixture-tested; FCM secret and `google-services.json` not configured, so native push is unavailable. |
| 16 | Privacy, reporting and safety controls | **NEEDS CONFIG** | Report/block, consent, privacy requests, screenshot protection, inactivity lock and RLS/grants checks exist; authenticated live UAT pending. |
| 17 | Landing website | **PARTIAL** | Builds and passes release checks; waitlist backend works; deployment not confirmed in Vercel; some advertised features do not exist. |
| 18 | Android host / APK / release | **PARTIAL / NEEDS CONFIG** | Capacitor host and native plugins exist; debug lint/build passes in CI (`51938194103`, re-verified on `8fc7cb5` via run `51989265636`); bundled APK contains no sponsor setup, staff tooling or Preview labels; no signed APK/AAB and no release signing secrets. |
| 19 | Backend, database and deployment docs | **NEEDS CONFIG** | Deployed and live reads pass; web CORS origins, SMTP, FCM and operator credentials missing; deployment doc updated in this pass. |

---

## 5. Detailed findings

### 5.1 Onboarding, authentication, account recovery and device verification — NEEDS CONFIG

**Implemented:**

- Branded launch/splash handoff and three-step first-run introduction with replay from Help.
- Regular/student signup, optional institution entry, email confirmation, password login, unknown-device email code, remembered device (server-remembered), isolated recovery/password-reset flows, password change and resend handling.
- Staff authenticator MFA and `aal2` gate.
- Delete-account Edge Function and in-app account deletion entry.
- Loading/error/offline states and responsive layouts covered by `tests/browser-onboarding.mjs`, `tests/browser-auth.mjs`, `tests/browser-settings.mjs`.

**Gaps / setup required:**

- Supabase Auth custom SMTP and four code templates must be configured (including `{{ .Token }}` placement), with OTP lifetime/rate limits and redirect URLs; see `docs/GMAIL-OTP-SETUP.md` and `docs/AUTH-DEVICE-VERIFICATION.md`.
- Real signup/login/recovery delivery has not been exercised against a live mailbox or production account.
- Supabase GitHub configuration has no `TEST_USER_EMAIL` / `TEST_USER_PASSWORD` secrets for optional live-login checks.

### 5.2 Account security, session lock and privacy controls — NEEDS CONFIG

**Implemented:**

- Five-minute inactivity lock, native unlock plugin, protected-route screenshot masking, dev/CI static guards.
- Screenshot protection toggle, session/security settings, privacy request intake, contact consent, reporting/blocking/muting, data retention cleanup functions.
- `scripts/test-auth-security.mjs` (18 checks), `scripts/test-client-responses.mjs` (16), `scripts/test-database.mjs` (367, including RLS/grants) passed locally.

**Gaps:**

- Native unlock behavior, screenshot protection and background/foreground recovery need physical Android UAT.
- Authenticated production security flows were not tested because no test accounts were available.

### 5.3 Adult KYC / identity verification — NEEDS CONFIG

**Implemented:**

- Applicant intake, consent, five-document upload with MIME checks, completeness gate, submitted lock, correction/resubmission/withdrawal.
- Private document storage with server-side signed upload reservation/completion and signed preview.
- Independent staff review requiring administrator + `aal2` in `web/admin` (`KycReview.tsx`); approval references, review reasons and audit trail.
- Retention cleanup worker path (`kyc-api` maintenance).

**Gaps / setup required:**

- Verification is entirely manual; there is **no NIMC/identity database, liveness detection, automated document authenticity check, malware scanning or payment provider integration**. Operator process must not imply automated verification.
- Admin portal is not deployed, so reviewers cannot currently use the production review UI.
- No live reviewer/operator dry run has been performed with real evidence.
- KYC operations guidance exists in `docs/KYC-OPERATIONS.md`.

### 5.4 Student verification — NEEDS CONFIG

**Implemented:**

- Student verification application, document upload reservation/completion, submit/withdraw, admin queue/document read/review (`StudentVerificationReview.tsx`), student status and institution directory search in app/admin.
- Browser fixture tests cover student auth/onboarding and admin review paths.

**Gaps / setup required:**

- Student institution directory is **not seeded** in production, so institution selection/search cannot work fully for real students.
- Admin portal is undeployed.
- `scripts/test-student-verification.mjs` cannot be run directly under Node 22 because it imports `npm:` specifiers; it requires Deno. This was left unchanged to avoid altering a test for runtime convenience.

### 5.5 Needs, provider proposals and consent-gated contact — PARTIAL

**What works:**

- `NeedCreateFlow` submits a need through `submit-need` (idempotent, adult attestation, privacy-safe categories), and `edit-need` / `close-need` / appeal functions exist server-side.
- Public Explore reads `need_summary_feed` and `public_proposal_feed`; live probes returned 200.
- Contact-consent screens and Edge Functions (`get-contact-consent-status`, `set-contact-consent`, `get-consented-contact`) exist and have fixture/static coverage.
- Provider proposal listing (`get-provider-proposals`) and report actions exist.

**Disconnected / missing:**

- Any submitted need stays pending: **no client or admin screen invokes** `get-moderation-queue`, `review-need`, `get-appeal-queue`, `review-appeal`, `read-audit-log`, or `submit-need-appeal`. There is no operational path to approve/reject needs or handle appeals in the shipped UI.
- **No product path creates `provider_profiles`, `proposals`, or `public_proposals`.** Those tables are read/consumed by Explore/Provider/public feeds but never inserted/updated by an Edge Function or UI. Provider proposal creation/review/onboarding is therefore missing, so the proposal feed cannot be populated through the app.
- The public proposal list will remain empty, making the needs/proposal workflow incomplete relative to `docs/PRODUCT-SPECIFICATION-v1.0.md` and `NEEDS_PROPOSALS_CONTACT_RULES.md`.
- Needs-related browser tests cover submission/display, but not a real end-to-end approve → propose → consent → contact journey.

### 5.6 Services marketplace — WORKS (production content empty)

**Implemented and verified:**

- Create/edit/withdraw owned service listings, admin listing moderation, inquiries, service messaging, inquiry status updates, completion, review submission/moderation, and reporting.
- Loading/empty/error/offline states and mobile layouts covered by product/submission/action browser tests.
- Live public probes: `service_listing_feed` and `service_review_feed` return 200.

**Gaps:**

- Live listings/reviews are currently empty; no real marketplace content has been seeded/published.
- Operators need the deployed admin portal to moderate listings/reviews.

### 5.7 Professional communities and social feed — NEEDS CONFIG

**Implemented:**

- Nigerian community taxonomy and category chips, community creation/publishing, join/leave, occupation verification requests/review, member/post moderation.
- Social posts, photos (private upload reservation/completion/viewer), likes, comments/replies, follows, saves, hides, blocks, mutes, profile business listings, reporting, and labelled feed ads with tier-based placement.
- Admin product review desk for communities/posts/occupation/members/social content.
- Browser tests cover social business profile, interactions, photos, feed ads, moderation and offline/error/empty states.
- Live checks: `community_directory` returned data; anonymous `community_post_feed` returns 403 as expected; signed-in feed would be needed for full verification.

**Gaps:**

- Live community/post content is mostly empty (no seeded production content).
- Admin portal is not deployed, so community moderation is not operable in production yet.
- `public-feed` only exposes public/approved content; private photo access uses signed media flow and was fixture-tested only.

### 5.8 Reviewed news and reporters — NEEDS CONFIG

**Implemented:**

- Reporter application/status/review, story submission and resubmission, editorial review (approve/request changes/reject), article revision/corrections/retractions, news photos, reporting.
- Student and regular news feed support; live `news_feed` returns 200.
- Browser test `tests/browser-news-reporter.mjs` covers reporter/editorial flows with fixtures.

**Gaps:**

- Live news feed is empty; no real published articles.
- Editorial review UI lives in `web/admin`, which is undeployed and CORS-blocked.
- Need real editor/reporter accounts to verify the live workflow.

### 5.9 Earn hub, campaigns and payouts — NEEDS CONFIG

**Implemented:**

- Campaign creation, funding confirmation, campaign review, adult age gate, campaign applications, evidence submission/review, appeals and appeal review.
- Cash/reward balance and ledger, payout destination (with secret-entry route protection), payout request and finance review in admin.
- Browser tests cover earn/product/action flows with fixtures.
- Live `funded_campaign_feed` requires sign-in (403 anonymous, expected gate).

**Gaps:**

- **Payout execution is manual/external.** No payment processor or bank-transfer provider is integrated; finance must execute and record reconciliation outside the app.
- Live campaigns are empty; no real funded campaign has been run.
- Finance review UI is in the undeployed admin portal.
- Need operator procedures for campaign approval, evidence review and payout reconciliation.

### 5.10 Crypto Earn — NEEDS CONFIG

**Implemented:**

- Curated directory only: staff draft/publish with double-control (`create_crypto_campaign`, `set_crypto_campaign_status`), risk notes, official URL/domain, reviewed/expiry timestamps, report links.
- Live `crypto_campaign_feed` returns 200 (empty).
- No wallet, custody, or user crypto promotion feed exists; this matches the product specification’s non-goals.

**Gap / mismatch:**

- Landing copy claims “non-custodial with flexible third-party variable APY”, “you keep control of your wallet”, and “learn-to-earn crypto safety lessons”. The app does **not** provide a wallet, custody, APY product, or lesson system, so this copy must be corrected or the feature must be built to match the specification.

### 5.11 Sponsor Portal — PARTIAL

**Implemented:**

- Android sponsor screen shows verified impact showcase and a “Become a sponsor” link (`src/components/SponsorPortalScreen.tsx`).
- Standalone sponsor web portal (`web/sponsor`) implements adult-KYC-gated sponsor profile, contribution request submission, status/history, and showcase; admin review panel (`SponsorReviewPanel.tsx`) exists.
- Live `sponsor_showcase_feed` returns 200 (empty); sponsor migration/benefactor types deployed in run `51913990737`.
- Browser mock test `tests/browser-sponsor.mjs` passes.

**Gaps / setup required:**

- Web sponsor portal is **not deployed**; `sponsor.projectsignal.app` does not resolve, the connected Vercel account has no Project Signal project, and Edge Function CORS rejects the sponsor origin.
- `VITE_SPONSOR_SITE_URL` is unset, so the Android fallback points to the unresolved `https://sponsor.projectsignal.app/`.
- Web sponsors are told to complete adult KYC in the Android app (`Open Settings → Verification in the Project Signal app`). That is a cross-platform blocker for web-only sponsors and should be reconsidered or clearly documented.
- No live sponsor contribution has been submitted/reviewed.

### 5.12 Admin portal — NEEDS CONFIG

**Implemented (source):**

- Standalone `web/admin` with email/password + staff MFA (`aal2`) and role checks.
- `KycReview`, `StudentVerificationReview`, `ReviewDesk` (services/reviews, communities, posts/occupation/members, news, campaigns, applications, payouts, crypto links), `SponsorReviewPanel`, `NewsReporterReviewPanel`, `EarlyAccessAdminPanel`, `AdminConsole` (reports, privacy requests, audit, account access/roles/suspension, independent verification, waitlist/grants/CSV).
- Mocked browser test `tests/browser-admin.mjs` passes; build/typecheck pass.

**Gaps / setup required:**

- **Not deployed**: `admin.projectsignal.app` does not resolve; no Project Signal project in connected Vercel account; Edge Function CORS blocks the origin.
- No UI invokes need moderation/appeals (`get-moderation-queue`, `review-need`, `get-appeal-queue`, `review-appeal`) even though those functions exist.
- Staff roles/accounts need setup and real UAT before operators rely on it.

### 5.13 Early access, waitlist and invites — PARTIAL

**Implemented:**

- Public waitlist storage and duplicate-safe RPC `join_waitlist`; landing form calls it directly via Supabase REST (not subject to Edge Function CORS).
- Live validation check: invalid probe with correct RPC signature returned HTTP 400 `{"code":"22023","message":"waitlist_consent_required"}`, proving the function is live and validates without writing production rows.
- Invite redemption/auto-apply, Early Supporter badge, admin waitlist/grant tools and CSV export.
- `plus_trial_days` writes `ad_reduction_entitlements` (gives a real Plus-tier ad-reduction effect through billing status/feed ads).
- Browser tests `tests/browser-early-access.mjs` and `tests/browser-landing.mjs` pass with fixtures.

**Gaps:**

- `priority_verification` is stored/displayed only: no queue prioritization was found.
- `boost_credit` is stored/displayed only: no boost consumption/feature was found.
- Admin waitlist/grants UI is in the undeployed admin portal.
- Landing release links remain disabled while `website/release.json` is `status: development` with null version/release/APK/checksum/support fields.

### 5.14 Plan & Billing — PARTIAL / NOT IMPLEMENTED

**What works:**

- Plan & Billing screen loads status from `product-api` `get_billing_status`, handles loading/error/offline/cached-last-plan states, shows plan tiers, and links to Google Play subscription management.
- Billing mock test and build pass.

**What does not work / is missing:**

- `getPlayBillingAdapter()` in `src/lib/playBilling.ts` intentionally returns `null`: no Google Play Billing plugin, product IDs, price retrieval, purchase flow, restore flow, or server-side purchase verification is wired. Prices show “pending” and purchase/restore controls are disabled.
- Advertised plan features are not implemented/enforced in the audited code: post boosts, saved searches, “Early After School and Career alerts”, recruiter/candidate search, verified business badge, labelled featured placement, basic analytics, priority DM requests/support, higher needs/proposal limits, provider tools and unlimited listings. Only feed-ad placement respects tier (and Plus trial from early access); `get_billing_status` reads `ad_reduction_entitlements`.
- The landing advertises “Start free. Upgrade only if you need more.” while upgrades cannot be purchased.

### 5.15 Messaging and notifications — NEEDS CONFIG

**Implemented:**

- Recipient-approved private chat requests, private/association messages, cooldowns/rate limits, read state, blocking, media reservation/upload/viewing, in-app notification inbox/read state/admin notices, push device register/disable endpoints and device settings UI.
- Browser tests `browser-messaging.mjs` and `browser-social-interactions.mjs` cover flows with fixtures; device-notification and push-worker tests pass locally (`test-device-notifications.mjs`, `test-push-worker.mjs`).

**Gaps / setup required:**

- Live `messaging-api` `push_status` reports `configured: false` because `FCM_SERVICE_ACCOUNT` is not set in Supabase Function secrets.
- `google-services.json` / GitHub secret `FIREBASE_GOOGLE_SERVICES_JSON_BASE64` is not configured, so the Android build does not apply the Firebase plugin and native push cannot register.
- Real device push delivery and background notification behavior are unverified.

### 5.16 Landing website — PARTIAL

**Implemented:**

- Standalone Vite landing page (`web/landing`) with tokenized styles, Manrope, responsive design, legal pages, release metadata gates and waitlist form.
- Local build and `scripts/test-website-release.mjs` (3 HTML pages, 22 local references) pass; `browser-landing.mjs` passes with fixtures.
- Waitlist backend live validation check passed as described above.

**Gaps / mismatches:**

- No Project Signal project exists in the connected Vercel account and no deployment is confirmed. `projectsignal.app` returns Cloudflare challenge 403 (`cf-mitigated: challenge`), `www.projectsignal.app` timed out, and `sponsor/admin.projectsignal.app` do not resolve. A Cloudflare challenge is not proof the deployment is broken, but live page content could not be verified.
- `website/release.json` is still `status: development` with null release fields, so download/Play/changelog release links remain disabled.
- Copy advertises features that are not implemented or contradict the product specification:
  - **Career & Link-Up / After School opportunities** and “Recruiters and company owners select candidates” — no career/link-up/recruiter/candidate-search feature was found.
  - **Learn-to-earn lessons** — no lesson system exists.
  - **Non-custodial wallet / flexible third-party variable APY / keep control of your wallet** — no wallet/custody/APY product; this conflicts with the specification’s crypto non-goals.
  - **Sponsor Portal** — web portal is not deployed and its domain does not resolve.
  - **Plan & Billing upgrades** — billing is a pending placeholder (see 5.14).
- These claims should be removed/softened until the corresponding features exist, to satisfy the product rule that the website must not imply unimplemented functionality.

### 5.17 Android host, debug build and release artifact — PARTIAL / NEEDS CONFIG

**Implemented:**

- Java + Capacitor Android host (no Compose migration), AppCompat DayNight, Manrope, native plugins (`SignalUnlockPlugin`, `ScreenshotPlugin`, `SignalFeedbackPlugin`, `NotificationSettingsPlugin`), notification channels, launch/splash background, synced web assets, isolated app assets from review-only portal styles.
- Static checks verify no Inter, no raw SVG drawable, no hardcoded token violations in audited surfaces, etc.

**Android lint fix in this audit:**

- CI run `51914665339` failed at `lintDebug` with 6 errors because `android:windowLightNavigationBar` (API 27) and `android:enforceNavigationBarContrast` (API 29) were present in the base `android/app/src/main/res/values/styles.xml` while `minSdkVersion` is 24.
- Fix:
  - Removed both attributes from all three styles in `values/styles.xml`.
  - In `MainActivity.onCreate`, set status/navigation bar colors to `signal_background`, set `setNavigationBarContrastEnforced(false)` only when `Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q`, and set light status/navigation bar appearance to `false` via `WindowCompat.getInsetsController(...)`.
  - Added a regression guard in `scripts/verify-static.mjs` rejecting reintroduction of the API-gated XML attributes and requiring the guarded runtime setup.
- **Verified in CI:** GitHub Actions run `51938194103` on commit `f5d7eda` completed successfully in 4m50s. `Compile and lint debug APK`, web asset/portal builds, launch/asset isolation, regression checks, all browser test steps, checksum generation and artifact upload passed. The signed release step was skipped because the run used `release=false` (and signing secrets are not configured); the live-account step was skipped because no dedicated test credentials are configured.

**Release gaps:**

- No signed release APK/AAB or checksum has been produced.
- Required release secrets are absent from GitHub: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.
- No physical-device UAT for launch/splash, auth, KYC camera uploads, location, share, notification, biometric/unlock, or screenshot protection.
- `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` and `VITE_SPONSOR_SITE_URL` GitHub variables are not set; the app falls back to checked-in public backend config, and the sponsor link falls back to the unresolved sponsor domain.

### 5.18 Backend, database and live deployment — NEEDS CONFIG

**Verified live (26 December 2026):**

- Backend update run `51913990737` succeeded (`apply_migration=true`), applying the pending migrations (31 migration files in tree) and deploying all 25 Edge Functions.
- Public `public-feed` views returning 200: `need_summary_feed`, `public_proposal_feed`, `service_listing_feed`, `service_review_feed`, `news_feed`, `crypto_campaign_feed`, `sponsor_showcase_feed`.
- `community_directory` returned 27 items (the other public feeds returned 0 items — the live database is not yet seeded with public listings/news/campaigns).
- Anonymous `funded_campaign_feed` and `community_post_feed` return 403 (expected sign-in gate).
- Unauthenticated `product-api` `get_account_access` returns 401.
- Waitlist RPC invalid-input probe returns 400 `waitlist_consent_required`.

**Configuration gaps:**

- **CORS:** Edge Function preflight allows `https://localhost` (204 with ACAO), but rejects `https://sponsor.projectsignal.app`, `https://admin.projectsignal.app`, `https://projectsignal.app` and arbitrary origins with 403/no ACAO. The deployed web origins must be added to Supabase `APP_ALLOWED_ORIGINS`. Landing waitlist uses direct REST RPC and is not affected by this.
- **SMTP/Auth:** custom SMTP, code templates, redirect URLs and rate limits are not configured/verified live.
- **Push:** `FCM_SERVICE_ACCOUNT` Function secret and Firebase Android config are missing.
- **GitHub config present:** only variable `SUPABASE_PROJECT_REF`; secrets `SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_REF`. None of the app-build, Firebase, release-signing or live-login secrets/variables are set.
- **Docs updated:** `docs/BACKEND-DEPLOYMENT.md` and `supabase/README.md` previously stated 29 migrations applied and Early Access/sponsor benefactor migrations pending. Both (and the corresponding `scripts/verify-static.mjs` document assertions) were corrected in this pass to reflect run `51913990737`, all 31 recorded migrations and all 25 deployed functions. Release evidence should continue to be updated after future runs.

---

## 6. Local verification results

| Check | Result |
| --- | --- |
| TypeScript: root `tsc -b`, landing, edge, `web/admin`, `web/sponsor` | Passed |
| `scripts/verify-static.mjs` (including new Android lint guard) | Passed |
| `scripts/test-website-release.mjs` | Passed (3 HTML pages, 22 local references) |
| `scripts/test-auth-security.mjs` | Passed (18) |
| `scripts/test-client-responses.mjs` | Passed (16) |
| `scripts/test-database.mjs` | Passed (367) |
| `scripts/test-early-access.mjs` | Passed (195) |
| `scripts/test-http.mjs` | Passed (25) |
| `scripts/test-kyc.mjs` | Passed (7) |
| `scripts/test-landing.mjs` | Passed (55) |
| `scripts/test-push-worker.mjs` | Passed (32) |
| `scripts/test-backend-deployment.mjs` | Passed |
| `scripts/test-device-notifications.mjs` | Passed |
| `scripts/test-social-notification-routing.mjs` | Passed |
| `scripts/test-sponsor-portal.mjs` | Passed |
| `scripts/test-deploy-pglite.mjs` | Passed |
| Browser suite (`tests/browser-*.mjs`, Chromium/Playwright, fixtures) | Passed (22/22 scripts; 10 + 12 batches after a server restart; fixtures only) |
| Builds: app, `web/admin`, `web/sponsor`, landing | Passed |
| Android Gradle `lintDebug` / `assembleDebug` | Passed in GitHub Actions run `51938194103` on `f5d7eda` (debug APK built and artifact uploaded) |
| Android workflow end-to-end (builds, isolation, 21 browser steps, regression checks) | Passed in run `51938194103`; release signing and live-account steps skipped by input/credentials |

**Browser suite coverage note:** browser tests use mocked/fixture backend responses and explicitly avoid creating real accounts/content. They verify UI flows and states, not production data or live credentials.

---

## 7. External configuration required before launch

| Area | What is needed | Why / effect |
| --- | --- | --- |
| Supabase Auth | Configure custom SMTP, four code templates with `{{ .Token }}`, OTP lifetime/rate limits, Site URL and redirect allow-list | Required for real signup/login/new-device/recovery emails. |
| Supabase Function secrets | `FCM_SERVICE_ACCOUNT` (push) | Native push registration/delivery. `push_status` remains false without it. |
| Supabase Function secrets | `APP_ALLOWED_ORIGINS` including the final HTTPS origins of admin, sponsor and landing (if any Edge Function calls are made) | Without it, web portal Edge Function invocations are blocked by CORS. |
| GitHub Actions variables | `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SPONSOR_SITE_URL` | Explicit app/portal configuration; sponsor link must point to the deployed portal URL. |
| GitHub Actions secrets | `FIREBASE_GOOGLE_SERVICES_JSON_BASE64` | Adds Firebase config and Google services plugin to Android builds. |
| GitHub Actions secrets | `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` | Required by release workflow and Gradle guard for signed APK/AAB. |
| GitHub Actions secrets (optional) | `TEST_USER_EMAIL`, `TEST_USER_PASSWORD` | Enables optional live-login workflow check against a dedicated test account. |
| Web hosting | Deploy `web/admin`, `web/sponsor`, and `web/landing` as separate Vite projects (root directories set to those folders, output `dist`) with HTTPS domains and DNS | Admin/site/sponsor domains currently unresolved or undeployed; no matching Vercel project exists. |
| DNS | Configure `projectsignal.app`, `www.projectsignal.app`, `admin.projectsignal.app`, `sponsor.projectsignal.app` to the chosen hosting | Currently `sponsor/admin` unresolved, apex behind Cloudflare challenge, `www` timed out. |
| Database/operator data | Seed student institution directory; assign named staff/operator roles with MFA setup; approve real test accounts | Needed for institution search and review/moderation/finance queues. |
| Google Play Billing | Add Play Billing plugin/product IDs, server-side purchase verification and entitlement enforcement, or remove paid-plan purchase claims | Billing is currently a pending placeholder and cannot sell plans. |
| Payouts | Define and staff manual/external payout execution and reconciliation procedure | No payment/bank-transfer provider is integrated. |
| Website release metadata | Update `website/release.json` only after signed APK is built, verified and hashed; include version/date/min Android/APK URL/bytes/SHA-256/Play URL/support email | Release links stay disabled while metadata is `development`/null. |

---

## 8. Advertised-but-missing or inconsistent functionality

These items must either be implemented or removed from UI/landing claims before public release:

1. **Provider proposal creation/moderation** — Explore/Provider proposal experience cannot be populated because no product path creates provider profiles/proposals/public proposals; need moderation queue and appeals UI are absent.
2. **Career & Link-Up / After School opportunities** — landing claims collaborators, post-what-you-build, and recruiter/company candidate selection; no career/link-up/recruiter feature exists.
3. **Learn-to-earn lessons** — landing claims learn-to-earn crypto/student lessons; no lesson system exists.
4. **Non-custodial wallet / flexible third-party APY** — landing claims wallet control and variable APY; app has no wallet/custody/APY and the specification lists wallet/custody as a non-goal.
5. **Sponsor Portal public link** — Android links to a sponsor domain that does not resolve; web sponsor portal is undeployed and CORS-blocked.
6. **Plus/Premium plan features** — post boosts, saved searches, career alerts, recruiter/candidate search, verified business badge, featured placement, analytics, priority DM/support, higher limits and unlimited listings are advertised but not found/enforced; purchases are disabled.
7. **Early-access priority verification and boost credits** — shown/stored but not connected to queue priority or boost consumption.
8. **Native push notifications** — UI/code exists, but Firebase configuration is absent, so device push is not functional until configured.
9. **Paid plan purchase/restore** — UI present, adapter intentionally returns `null`; buttons are disabled and prices show pending.

---

## 9. Prioritized remaining work

### P0 — Launch blockers

1. **Deploy web properties and configure authentication/CORS:** deploy landing/admin/sponsor targets (or decide hosting), set DNS/HTTPS, add valid Supabase Auth redirect URLs and `APP_ALLOWED_ORIGINS`, then smoke-test login and one Edge Function call from each portal with real accounts.
2. **Connect needs → provider proposals:** add provider profile/proposal creation/edit/submission UI + Edge Functions, admin need/appeal moderation UI, and integrate with `public_proposal_feed`; cover with an end-to-end browser test and live UAT.
3. **Configure external services and prove them live:** SMTP + code templates and real signup/login/recovery; FCM secret + Firebase config and real Android push; named operator roles/MFA and live KYC/news/campaign/sponsor review dry runs.
4. **Resolve billing and feature-claim mismatch:** either implement Play Billing + entitlement enforcement or remove/disable paid-plan purchase and unimplemented feature claims from app and landing; align landing copy with actual scope (career, lessons, wallet/APY, sponsor portal, pricing).
5. **Produce a signed Android release:** configure signing secrets, run release workflow, verify APK/AAB signature, test clean install/upgrade/physical-device flows, compute checksum, then publish `website/release.json`.
6. **Finish finance/payout operating procedure:** document manual/external payout execution and reconciliation, and run a real end-to-end funded campaign test in staging/production under controlled conditions.

### P1 — Important

7. **Seed student institution directory** and run student verification live dry run.
8. **Implement or relabel early-access perks** (`priority_verification`, `boost_credit`) so displayed benefits correspond to actual behavior.
9. **Resolve cross-platform sponsor KYC dependency** (currently web sponsor portal requires Android app KYC); decide whether to support web KYC or clearly gate/message it.
10. **Keep deployment/release evidence current:** `docs/BACKEND-DEPLOYMENT.md` was updated in this pass; update release evidence and release notes after the next backend/Android releases.
11. **Android CI confirmed green** in run `51938194103` (`lintDebug`/`assembleDebug`, browser and static jobs); preserve these checks on future changes.

### P2 — Follow-up quality work

12. Add/refresh automated tests for any newly built needs/proposals/moderation and billing flows; never weaken existing assertions.
13. Re-run all browser suites with real-account staging smoke checks (not just fixtures) for auth, KYC upload, messaging, reviews/moderation, campaign/payout, sponsor, and admin MFA.
14. Review observability/crash reporting, backup/restore, moderation coverage, support mailbox and privacy/legal operator metadata per the specification’s acceptance criteria.

---

## 10. How to resume

Use the repository root as the working directory.

```bash
# TypeScript checks
node node_modules/typescript/bin/tsc -b --pretty false
node node_modules/typescript/bin/tsc -p tsconfig.edge.json
node node_modules/typescript/bin/tsc -p tsconfig.landing.json --pretty false
node node_modules/typescript/bin/tsc -p web/admin
node node_modules/typescript/bin/tsc -p web/sponsor

# Static, release and backend regression checks
node scripts/verify-static.mjs
node scripts/test-website-release.mjs
node scripts/test-database.mjs
node scripts/test-backend-deployment.mjs
node scripts/test-auth-security.mjs
node scripts/test-client-responses.mjs
node scripts/test-early-access.mjs
node scripts/test-http.mjs
node scripts/test-kyc.mjs
node scripts/test-landing.mjs
node scripts/test-push-worker.mjs

# Build all web targets from repo root
node scripts/clean-build-assets.mjs
node node_modules/vite/bin/vite.js build
node node_modules/vite/bin/vite.js build web/admin
node node_modules/vite/bin/vite.js build web/sponsor
node node_modules/vite/bin/vite.js build --config vite.landing.config.ts

# Browser regression suite (fixture/mocked backend)
export BROWSER_EXECUTABLE=/usr/bin/chromium
export PLAYWRIGHT_MODULE=playwright
for t in tests/browser-*.mjs; do node "$t" || break; done
```

With Deno installed, the equivalent project tasks are in `deno.json` (`deno task test`, `deno task test:browser`, `deno task build:portals`, `deno task build:landing`, `deno task android:debug`).

**Connected services reviewed:** Supabase project `gnzjjlwkzouppyrmxtoq`; GitHub Actions workflow `Android verification and APK` and `Backend update`; Vercel account team `team_VRLV8rSfsFJn07JyiO5CZpgG` (no Project Signal project present at audit time).

**Reference documents:** `docs/PRODUCT-SPECIFICATION-v1.0.md`, `docs/AUTH-DEVICE-VERIFICATION.md`, `docs/GMAIL-OTP-SETUP.md`, `docs/KYC-OPERATIONS.md`, `docs/MESSAGING-NOTIFICATIONS.md`, `docs/ANDROID-RELEASE.md`, the updated `docs/BACKEND-DEPLOYMENT.md`, and `supabase/README.md`.
