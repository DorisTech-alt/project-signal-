# Account access — 0.6.12

Signup asks for full name, email and password. Supabase sends a confirmation code. After verification, the app verifies the password in an isolated client, authorises the installation using both proofs and adopts only the authorised password session. Name is profile data, never an authorisation claim.

Login requires email and password. The device-access function validates the exact password JWT with Auth, its fresh password authentication method, the live session, confirmation and account restrictions. An installation proves possession of a random 256-bit secret; no hardware fingerprint is collected. Only a hash is stored on the server. Unknown installations need a separate fresh email-OTP JWT for the same user. The server consumes the proof session once and grants that password session access. A browser trust flag or edited user_metadata cannot satisfy this check.

Trust lasts up to 30 days, with at most 20 remembered installations per account. App data deletion, browser storage clearing, reinstalling, expiry and password changes require another code. Device secrets are per account and installation. Ordinary logins do not extend remembered-device expiry. Passwords and email codes are never saved to device storage; unfinished credentials are discarded on reload. The installation secret is a credential: use trusted devices and protect the browser/WebView against script injection.

Protected app APIs require a live verified session. Every current public RLS table has an additional restrictive policy, preserving its existing ownership rules. Service-only tables and RPCs remain inaccessible to browser roles. Password changes invalidate device trust and session grants through a server-only credential fingerprint. An Auth trigger records the credential epoch so a password JWT from before the change cannot authorise a fresh device grant. Password change signs out; recovery returns to login after saving the new password. Existing sessions from older app versions must log in and verify once.

Recovery verifies the recovery code using an isolated client before displaying password fields. It does not adopt that session or open the account. Password and confirmation must match. Supabase password rules still apply. Recovery and Reauthentication use their respective templates; signup confirmation and new-device OTP need Confirm signup and Magic Link templates containing `{{ .Token }}`.

This is an app-data access gate. It is not native Supabase AAL2 MFA and does not change Supabase Auth's own API permissions. Staff continue to require native authenticator MFA. If policy requires password-plus-email protection for native Auth account changes as well, use an appropriately reviewed server-only Auth architecture or native MFA; do not claim this custom gate supplies AAL2. Public guest feeds remain public. Signed preview/upload URLs already issued retain their short expiry.

## Activate and check

1. Enable email/password signup and Confirm email in Supabase. Configure SMTP, four code templates, Auth rate limits and a 600-second OTP lifetime.
2. Push source to the existing repository. Run `gh workflow run backend.yml -f apply_migration=true` and require the Backend update job to pass. The guarded workflow checks migration history, private grants and restrictive policies before deploying device-access and updated product, KYC and messaging functions.
3. Build/install the APK. Create a dedicated test account, receive its signup code, and verify. Confirm the profile name is saved.
4. Sign out and sign in with email/password on that installation; no additional code should be needed. On another browser/device, verify the password alone cannot read protected rows or APIs. Enter the latest email code and confirm access.
5. Test invalid, expired and consumed codes, blocked accounts, backend unavailability, app reload during a challenge and rapid requests. Email proofs are valid at this gate for at most ten minutes; restarting login is required after the password proof expires.
6. Reset the password by email code. Confirm old remembered devices need verification with the new password, old grants are rejected, and staff tools still demand an authenticator challenge.

Tests use embedded PostgreSQL and browser/Auth fixtures. No live email or hosted device-authorisation result is claimed. The hosted advisor request timed out; deployment and live checks remain required. Future public tables and new server API entry points must preserve the session gate; the deployment check rejects public RLS tables missing its restrictive policy.

References: [Supabase JWT claims](https://supabase.com/docs/guides/auth/jwt-fields), [password auth](https://supabase.com/docs/guides/auth/passwords), [email OTP](https://supabase.com/docs/guides/auth/auth-email-passwordless), [native MFA](https://supabase.com/docs/guides/auth/auth-mfa).
