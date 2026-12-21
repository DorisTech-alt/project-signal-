# Project Signal 0.6.12

Signup collects full name, email and password, then verifies an email code. Login uses email/password; an unrecognised installation also requires an email code. Recovery verifies an email code before displaying password fields, then returns to login after a successful update. Guidance is in Help rather than long account-screen paragraphs.

The new device-access Edge Function verifies exact JWTs, live sessions and fresh password/OTP authentication methods independently. Private server records track device trust, consumed email proofs and authorised password sessions. Trust is invalidated by password changes; password proofs predating the current credential version are rejected. Restrictive RLS policies and existing API authentication require an authorised session for protected app data. Native staff MFA remains separate. See AUTH-DEVICE-VERIFICATION.md for scope and limits.

The owner-run Backend update workflow handles the messaging upgrade and the new device migration without replaying installed SQL. Deploy it before testing login. Existing older sessions must sign in and verify once. SMTP and code templates still need to be configured in Supabase.

## Verification

- Deno web build and Capacitor Android sync passed; explicit output cleanup prevents older bundles from being copied into the APK.
- Static/site, 25 HTTP, 18 device-access, 140 database, seven KYC image-header, 26 push-worker, backend deployment guard and native notification adapter checks passed. PostgreSQL migrations run in embedded PostgreSQL; Auth/session contracts and external providers use fixtures.
- Browser auth checks passed for signup fields, email confirmation, invalid codes, password login, new-device proof, remembered devices, backend failure denial, recovery mismatch/retry/success, no premature main session, resend persistence, Help, reduced motion, haptic preference and widths 320/390/768/1440.
- Staff MFA, settings/password/contact/withdrawal, KYC and messaging browser suites use fixtures. All five suites passed. Startup-dependent tests wait for the splash to release the app before interacting.
- Signup was visually inspected at phone width. Native compilation, physical-device haptics, hosted new-device authorisation, Gmail delivery and Firebase push delivery remain unverified. The hosted Supabase advisor request timed out.

Version: 0.6.12; Android versionCode: 612. Source contains ten migrations and 23 Edge Functions. The ZIP contains source and synced assets, not a compiled APK. Follow UPDATE-FROM-0.6.10.md for the existing Termux checkout and repository.
