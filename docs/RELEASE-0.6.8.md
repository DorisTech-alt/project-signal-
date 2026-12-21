# Startup and account review — 0.6.8

Added a branded startup surface that paints before the JavaScript bundle: forest-green background, animated signal bars, a soft orbit and an indeterminate loading track. It releases on session readiness, with a five-second safety fallback after the bundle loads. The app remains inert behind it. Reduced-motion users get a static equivalent. Android 12+ has an animated-vector launch icon; older Android retains the static native icon before the shared startup surface.

Added account-level private contact editing, phone-only support, direct/WhatsApp wording without phone OTP, signed-in password change with independent current-password checking, an email-security-code option and a verification/withdrawal status card. Improved withdrawal input limits and request-button eligibility. Native resources parse as XML; compilation/device appearance are not verified.

The Deno web build and Capacitor sync pass. Local HTTP checks pass (25 assertions), and the expanded embedded PostgreSQL suite passes (65 assertions). The Auth contract in the database suite is stubbed. Browser suites cover Auth/MFA plus startup, contacts, change password, verification and withdrawal UI with mocked backend responses. Android resources are XML-validated, not SDK-compiled.

No hosted schema, function, Auth setting or administrator role changed. Manual adult/destination review and manual finance processing remain the implemented scope. Full document/selfie KYC, bank ownership checks and automated payouts are not integrated. See ACCOUNT-VERIFICATION-WITHDRAWALS.md.

Live SMTP/email delivery, real-account password-change/recovery behavior under the project's Auth policy, identity review, actual transfers, the hosted GitHub APK build and physical-device animation/haptics still require verification. No claim that every setting or business process is production-certified is made.

The settings suite also covers the email reauthentication nonce and 320/390/1440-pixel account layouts. The native/WebView background matches the splash to reduce startup flashes; actual launch timing and OS transitions still need device testing.

Android sync now removes its generated web-assets directory before copying the current build, preventing obsolete bundle hashes from accumulating inside the APK.
