# Feature verification — Project Signal 0.6.14

Review date: 19 October 2026. App version 0.6.14; Android version code 614.

## Result and test boundaries

The Deno regression suite, production web build, Android web-asset sync, nine browser suites and the available hosted read/access checks passed. Browser tests use synthetic accounts and intercepted responses. Database regressions run real application migrations in embedded PostgreSQL with a stubbed Supabase Auth contract. These are distinct from a real signed-in end-to-end test against the hosted project.

No existing user's password, role, account, documents or balance was changed. No real message, email, notification, identity upload, application or payout was sent during this review. No native APK compile or physical-device run was performed: this environment has no Android SDK. Build/install the new APK with the packaged GitHub workflow.

## Step-by-step coverage

| Step / feature | Checks completed | Evidence / boundary |
| --- | --- | --- |
| 1. Logo and native launch | Visually inspected 192px/512px icons, 1024px Android artwork and icon source; same mark and colours. Parsed all 20 Android XML resources; animated-vector targets and animator resources resolve; launcher variants and Android 12+ animation configuration exist. | Asset inspection and XML checks; handset rendering still required. |
| 2. Web launch splash | Animated bars, readiness dismissal, root interaction lock during startup, reduced motion and wording. | Settings browser suite; desktop Chromium fixtures. |
| 3. First-run introduction | Three slides, Next/Back, step buttons, Skip, signup/login/browse handoff, completion persistence, replay/close from Help, focus changes, reduced motion, blocked-storage fallback and widths 320/390/768/1440. | `tests/browser-onboarding.mjs`; screenshots inspected internally. |
| 4. Signup/login/recovery | Name/email/password signup, code confirmation, incorrect password, unknown-device code, invalid code, remembered device, failed verification denial, recovery isolation, password mismatch/update retry, reset-device trust and resend persistence. | Auth browser suite and 18 device-access security assertions. Real mailbox/account integration remains outstanding. |
| 5. Account/security/contact settings | Private contact save/reload, invalid phone rejection, no phone OTP, current-password verification, email security challenge, MFA/staff gates, touch-feedback setting and verification display. | Settings/admin browser suites; native haptics require a phone. |
| 6. Home and public sections | Backend-shaped Home content, section Help, responsive layout, separate primary/secondary failures, Retry, empty/failure distinction and public fallback after a rejected saved session. | Product browser and product-action suites; hosted public feeds also tested separately. |
| 7. Describe a need | Adult/terms guards; validated form; failed submission retains review; retry uses the same request key; success appears only after server confirmation. | Submission browser suite; backend idempotency/ownership covered by SQL regressions. No hosted need was created. |
| 8. Explore, reports and offers | Discovery retry, actual target IDs, report request keys, offer terms, non-binding interest, explicit contact sharing, expiry fields and revocation. | Submission browser suite; SQL privacy and consent checks. |
| 9. Services | Listing form, malformed-save rejection, retained draft, confirmed save, private inquiry and reply; inquiry/review eligibility and moderation rules. | Product-action browser suite plus database assertions; no live listing was created. |
| 10. Communities | Join/post/leave, membership changes, posting guards, bans/mutes, reverse blocks, role boundaries and unpublished/paused content. | Product-action browser and SQL regressions. |
| 11. News | Private submission to editors, pending submission remains absent from published feed, source/review/correction/retraction rules and photo access. | Product-action browser, photo/messaging coverage and SQL regressions. |
| 12. Earn and withdrawals | Apply, evidence, appeal, no duplicate appeal, zero-balance gate, withdrawal maximum, verified destination, budget/funding/reviewer constraints and reservation checks. | Product-action/settings browser suites and SQL regressions. No bank transfer was performed. |
| 13. Crypto campaign links | Official external link, separate window with opener protection; no seed/private-key input; publication/expiry constraints. | Browser and SQL checks. No wallet connection or reward claim was made. |
| 14. Messaging and notifications | Request acceptance, private/association chat, resized image upload and preview, inbox/read state, recipient admin notice, rate-limit draft preservation and layout. | Messaging browser suite. Push-worker and notification-adapter fixtures test retry, revoked/stale tokens and consent. No FCM delivery was attempted. |
| 15. Identity/business verification | Artisan intake, consent, five upload kinds, MIME rejection, completeness gate, submission lock, staff preview, independent approval references and withdrawal. | KYC browser fixtures; 7 image-header checks and SQL policy checks. No real document authenticity was checked. |
| 16. Privacy requests | Correction validation, malformed-response denial, request-key reuse, confirmed receipt/history, deletion distinguished from actual fulfilment. | Submission browser and database tests. No live privacy request was created. |
| 17. Staff tools | MFA-required access, refresh, account restriction/verification form rendering and privilege/independent-review checks. | Admin browser and SQL regressions. No live staff role was assigned. |
| 18. Packaging/build | TypeScript frontend/Edge checks, Vite production build through Deno, fresh Android assets, dependency pins, source/deployment safeguards and development website release gates. | Deno build/regression output. Native lint, unit tests, APK/AAB compile and APK signature verification run in GitHub after you push. |

## Automated suites

- `deno task test`: static checks; website release tests (3 pages, 22 references); 25 HTTP assertions; 18 device-access assertions; all 10 migrations and 140 embedded PostgreSQL assertions; Edge typecheck; 7 KYC header checks; 26 push-worker checks; guarded deployment tests; notification adapter tests.
- `deno task android:sync`: frontend typecheck, production web bundle and Capacitor Android asset sync.
- `deno task test:browser`: onboarding, auth, admin, settings, KYC, messaging, product display, submissions and product actions (nine suites).
- `deno task test:live`: seven public feeds, two member-only feed denials, unknown feed, disallowed origin, 22 signed-out endpoint denials and 22 Android-origin preflights. Both HTTP 200 and 204 are accepted for successful preflights.

The current review ran the browser scripts under Deno with an installed Chromium executable and the environment's Playwright module. Hosted HTTP checks used the environment's required network proxy. No Node.js runtime was invoked. The packaged GitHub workflow installs its own pinned Playwright/browser runtime.

## Hosted backend findings

- The connected project was active/healthy, with all ten packaged migrations and all 23 functions active.
- All seven public feeds returned HTTP 200 and arrays. Each currently has zero published items. This is successful access to an empty catalogue, not a loading failure.
- Signed-out community posts and funded campaigns were denied with HTTP 403. Invalid feed selection returned HTTP 400; unapproved origin returned HTTP 403.
- All 22 protected endpoints rejected signed-out POST requests with HTTP 401 and accepted the Android origin's preflight with the correct CORS origin.
- Ten read-only permission assertions passed: RLS on public tables, no public buckets, and browser restrictions on service listings, community posts, reward credits, payout creation, role assignment, identity evidence and trusted-device records.
- The security advisor reported one warning: leaked-password protection is disabled. Enable it if supported by the project plan: [Supabase password security](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection). The three informational “RLS enabled, no policy” findings concern service-only `app_private` maintenance/rate-limit tables; granting browser access would weaken their intended boundary.
- There are currently zero assigned administrator roles. Complete the existing owner-controlled administrator setup, then enrol an authenticator before using review tools. Do not approve your own identity or invent approval data to unlock features.

## Remaining real-account / device checks

1. Push the update, require a successful native GitHub build and install the 0.6.14 APK. Check launcher cropping/themed icon, Android splash, introduction, clean install and upgrade, keyboard, system Back, rotation, large text, reduced motion, haptics and offline/resume behaviour.
2. Verify signup/confirmation, password login, new-device code, recovery and security-code mail using an actual dedicated test account/mailbox. No dedicated test credentials were available here. The live script's optional password checks were explicitly skipped. Configure the supplied email templates and monitored SMTP before relying on code delivery.
3. Complete administrator/MFA setup, independent identity/adult/business verification and a real two-account requester/provider flow. Publish reviewed test content deliberately; the live feeds currently have no approved items.
4. Configure optional Firebase, rebuild with the matching Android configuration, and verify permission grant/denial, recipient delivery, tap-to-open, background delivery, sign-out and token cleanup on actual devices. Inbox tests do not prove FCM delivery.
5. Reconcile campaign funding and payment destinations independently. Test actual payout handling with the operator's bank/payment process; app approval alone does not transfer funds.
6. Confirm monitored support/privacy contacts, privacy-request fulfilment, retention cleanup, monitoring and backup restoration before public launch. The source does not automate or certify those operator processes.

A build/test pass supports these specific checks; it is not a claim that every external service and handset is production-certified.
