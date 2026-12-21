# Release review — 0.6.6

## Changes

- GitHub workflow builds debug APKs after checks and signs release APK/AAB files when signing secrets are supplied. It checks the generated APK signature and includes checksums. Signing credentials are scoped to release steps and the temporary keystore is removed afterward.
- Native Android feedback uses `View.performHapticFeedback` with no system-preference override. Tap feedback is throttled; successful product writes and login use confirmation feedback. Android API 24–29 fall back to keyboard-tap feedback. A local preference switch can disable it.
- Short screen transitions, control press feedback, keyboard focus outlines, mobile touch targets and reduced-motion support are shared across screens. Business statuses and staff roles use readable labels. Selected duplicated account copy and implementation terminology were removed.
- Added email confirmation/recovery forms, resend cooldown, supplied email-code templates and isolated password recovery. Recovery does not transfer the session to the visible app until the password change succeeds.
- Fixed mixed-project configuration fallback. Application scripts now delegate to Deno, and the deterministic Edge TypeScript check uses the bundled compiler.
- Prepared an administrator bootstrap for the supplied email. No role was granted because the account does not exist.

## Evidence and limits

| Check | Result |
| --- | --- |
| Deno production build and Capacitor sync | Pass |
| HTTP regressions | 25 assertions pass |
| Embedded PostgreSQL regressions | 58 assertions pass across all six migrations; Auth contract stubbed |
| Frontend and Edge TypeScript checks | Pass |
| Auth browser regression under Deno | Pass with mocked Auth/API responses: invalid/valid login, cleared passwords, reload persistence, logout, signup, confirmation, recovery failure/success, resend cooldown, ordinary-user staff hiding, haptic preference and reduced motion |
| Additional browser checks | Native HTTPS origin, mobile navigation/back, draft review, 320/390/1440 widths and mocked staff MFA flow pass |
| Live HTTP via network-enabled Python client | Public news 200, invalid feed 400, private anonymous feed 403, unauthenticated product API 401, unapproved origin 403 |
| Supabase security advisor | No errors/warnings; informational server-only tables without browser policies remain intentional |
| Supplied administrator email | No registered account found; no administrator assigned |
| Native APK compile | Blocked before compilation: Gradle download network unavailable; Android SDK and JDK 21 absent locally |
| GitHub hosted workflow | YAML parsed; shell steps reviewed; first hosted run required |
| Physical haptics and Android UX | Unverified; test on phone |
| Real login, email delivery/recovery | Unverified; requires a confirmed account and SMTP/email-template setup |
| Deno live HTTP command | Blocked by this runtime's direct-network restriction; endpoint cases verified separately via Python |
| Fresh Deno dependency install | Registry access restricted locally; authoring tests used the existing dependency tree |

No database schema or Edge Function changes were required for this release. Existing rate limits, session checks, role checks, MFA requirements and audit records are retained. Previous backend evidence is in DEPLOYMENT-0.6.5.md; the remaining business/operational launch requirements there still apply.

The packaged browser tests are `tests/browser-auth.mjs` and `tests/browser-admin.mjs`. Run `deno task test:browser:install` once, build the web bundle, then run `deno task test:browser`. Backend requests in that suite are fixtures. Use `deno task test:live` separately for a real dedicated account. Browser screenshots are internal review material and are not part of the deliverable.

References: [Android haptic feedback](https://developer.android.com/reference/android/view/HapticFeedbackConstants), [Capacitor native plugins](https://capacitorjs.com/docs/plugins/android), [Supabase email templates](https://supabase.com/docs/guides/auth/auth-email-templates), [Supabase MFA](https://supabase.com/docs/guides/auth/auth-mfa).
