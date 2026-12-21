# Project Signal test readiness report

**Source version:** 0.6.3 development package  
**Assessment date:** 16 October 2026  
**Decision:** Ready for static review and a limited prototype/usability-test preparation; **not yet ready for end-to-end, backend, Android-device, or public-launch acceptance testing**.

## What has actually passed

| Check | Result | Evidence / boundary |
| --- | --- | --- |
| Static source/security guardrails | PASS | `npm run test:static` checks navigation/guardrail markers, secret-key avoidance, configured Edge Function/JWT settings, RLS/idempotency/audit markers, and absence of PWA wiring. Static assertions are not a security audit. |
| TypeScript/TSX syntax transpilation | PASS | 29 TypeScript/TSX files transpiled with TypeScript's transpile API; zero syntax/transpile diagnostics. This does not provide semantic type checking. |
| Website links/assets and release-gating behavior | PASS | `npm run test:website-release` checks local links and assets for all website HTML pages, development-disabled buttons, valid HTTPS release URLs, and rejection of invalid APK size/hash or non-HTTPS URLs. Local HTTP smoke requests returned 200 for the pages, metadata and assets. |
| Package archive integrity | Recheck on delivery | Run `unzip -t` against the final ZIP after downloading. |

## Blocked or not run

- **Full app typecheck / production build:** not run successfully. Dependencies are absent. `npm install` failed because this environment could not resolve `registry.npmjs.org` (`EAI_AGAIN`). A global `tsc` invocation without the project's dependencies produces JSX/module errors, so it is not evidence of a code type failure or pass.
- **Browser visual/interaction QA:** not completed. No successful browser automation session was obtained in this environment. The React app has not been confirmed to render in a real browser in this pass.
- **Supabase staging integration:** not run. No project credentials were supplied; migration has not been applied to PostgreSQL, pgTAP has not run, Edge Functions are not deployed, and live Auth/RLS paths are unverified.
- **Android build/device test:** not run. No generated Android platform project, installed SDK/Gradle/ADB toolchain, compiled APK/AAB, signing or physical-device evidence is present.
- **New product-domain end-to-end paths:** implemented in source but not verified against a real database. Services messaging/reviews, community membership/posts, news editorial decisions, funded campaigns/evidence/appeals/payout ledger and curated campaign links require the migration, Edge Function deployment and account-isolation testing before being described as live.

## Safe test scope now

The code may be used for source review and the Node-only test suites. After dependencies install successfully on a connected development machine, it can be used for a limited prototype usability session using fake, non-sensitive information. Do not use live personal data, real payment/payout information, or assume that a displayed action is connected to production operations.

## Local browser prototype test sequence

From `project-signal-app/` on a machine with Node.js 22+ and working npm registry access:

```bash
npm install
npm test
npm run typecheck
npm run build
npm run dev -- --host 0.0.0.0
```

Open the Vite URL printed in the terminal. Confirm: (1) the staging/prototype banner is visible; (2) Home/Explore/Create/Provider/Trust/Privacy/Account navigation opens; (3) an empty or short need description is rejected; (4) a valid example can be reviewed; (5) the adult/preview acknowledgements are required; (6) with no `.env.local`, submit stays a local prototype interaction and never claims a backend save; (7) account screen says Supabase is not configured; (8) report/privacy screens remain clear that they are prototype/staging-only; (9) mobile width has no clipped or unusable controls; and (10) browser console has no uncaught errors.

## Required before end-to-end sign-off

1. Successful dependency-backed strict typecheck and production build.
2. Browser manual QA or automated browser tests for key routes, forms, validation, keyboard navigation, and mobile layout.
3. A dedicated Supabase staging project; migration execution; pgTAP run with recorded passing output; Edge Function deployment; role/RLS/auth integration tests and negative authorization tests.
4. Capacitor Android platform generation; debug APK install/run on at least one physical Android phone; low-memory, offline/slow-network, back-button, keyboard, safe-area and app-resume checks.
5. Repeatable signed release build and SHA-256 validation before public download buttons are enabled.

**Status wording:** “Source/test scaffolding prepared; limited prototype testing pending successful local build.” Do not call it a verified PWA, complete Android app, production backend, or public release.

## v0.6.3 product-domain acceptance gates

Before staging sign-off, run `supabase db reset` and `supabase test db` against a disposable local Supabase stack. Include cross-user attempts for service inquiry/message access, community membership/post visibility, private news submissions, campaign applications/evidence/appeals, reward ledger and payout requests. Test staff role separation and self-review rejection. Confirm the `adult_verified_at` gate cannot be set by a browser role and that payout destination verification is server-managed. Exercise concurrent applications at the campaign participant cap and repeated payout/review requests.

The current package does not contain a deployed age-verification provider or sponsor payment gateway, and does not include user-side verified payout-destination onboarding. Keep those operations disabled until their approved integrations are completed.
