# AUTH AND ACCOUNT RULES

## Scope
Covers sign-up, login, email verification, password recovery, password change, trusted devices, session lock, MFA, sign-out, and session guard behavior.
Applies to AuthAccess.tsx, AccountSecurity.tsx, and SessionGuard.tsx.

## Stack boundary
- Auth screens are React + TypeScript.
- Biometric unlock and device credential use Capacitor / Java bridge.
- Do not implement auth in Java. Do not implement biometric UI in React beyond calling the bridge.

## Sign-up
- Step 1 fields: full name, email address, and password, in that order. Do not collect phone number, account type, or institution metadata on this step.
- Full name is required and is saved as the user's `display_name` metadata during account creation.
- Use email-only sign-up until phone-based authentication is explicitly supported by the backend.
- Password requirements are shown inline as helper text directly under the password field, not as a paragraph above it.
- The application and browser-auth fixtures enforce a minimum of 8 characters and a maximum of 128 characters. The hosted project's Auth password minimum could not be read or changed through the connected Supabase project/database tools in this review; the checked-in `supabase/config.toml` also has no minimum-length setting. Keep the UI at 8 characters for now and verify the hosted setting in Supabase Dashboard → Authentication → Providers → Email → Password Security before release. If the hosted minimum differs, align the dashboard and application together and record the final value here.
- The primary button is labelled "Continue" and remains disabled until full name is non-empty, the email input passes native browser validity, and the password satisfies the configured minimum length.
- Initial Auth sign-up sends only the `display_name` user metadata. Do not send `account_type`, `institution_id`, `institution_name`, or `institution_choice` at this point.
- On successful account creation, require email verification and then verified-device authorization before showing account setup.
- After both checks, collect account type and any optional institution details in the account-setup step. Save them through the authenticated `complete_account_setup` RPC; do not write classification or institution metadata directly from client-controlled user metadata.
- Newly created profiles start with `account_setup_completed = false`; existing profiles retain the migration default `true`. Do not hand a new session to the main app until the setup RPC succeeds. On a later login, check this flag after device verification and resume incomplete setup before adopting the session.
- Show the existing "Need help?" and "Browse first" footer actions, plus a "Sign in" link back to Login.
- If the product supports Google/Apple sign-in, show it as a secondary button below the primary. Do not add providers the backend does not have.
- Never show a "Welcome" hero or a full-screen celebration animation.

## Login
- Fields: email or phone, password.
- Offer "Forgot password?" as a text link below the password field.
- Offer "Use biometrics" only if the user previously enabled it.
- On failed attempt: inline error under the form: "Email or password is incorrect." Do not reveal which field was wrong.
- After 3 failed attempts: keep the same message. Do not add a countdown.
- On success: apply the session guard (see below).

## Email / phone verification
- Hosted Supabase Email OTP length: 8.
- Screen: one line of instruction, eight code boxes, a "Resend code" text action, and a "Verify" primary button.
- Resend code: enabled after the first send. No countdown timer is shown. If the backend enforces a cooldown, the button shows a disabled state and the label becomes "Resend code" again when available. Never show "Resend in 30s" or any countdown number.
- Wrong code: inline error "That code didn't work. Check and try again."
- Expired code: inline error "That code expired. Request a new one." with the resend action highlighted.
- Code input: auto-advance between boxes, paste support, numeric keyboard.
- Do not show the code in a toast or notification.

## Password recovery
- Step 1: enter email or phone.
- Step 2: enter new password + confirm.
- Step 3: confirmation. Do not auto-login after reset unless backend does.
- If the account does not exist: show the same neutral message as success ("If an account exists for this email, we sent a reset link.") Do not reveal whether the account exists.
- After reset: revoke other sessions. Show one line: "Your password was changed. Other devices are signed out."

## Password change (inside Settings)
- Requires current password before new password.
- Same password requirements as sign-up, shown inline.
- On success: one line toast "Password changed." Other sessions are signed out unless the product explicitly keeps them.
- Do not force re-login on the current device.

## Trusted devices and session guard
- SessionGuard runs on app resume after background.
- If the session is valid and the user has been away longer than the product's timeout, require biometric or device credential before exposing sensitive screens (Account, KYC, Settings, Messages).
- If the session is expired on the backend, sign the user out and redirect to Login. Show one line on the login screen: "Your session ended. Sign in again."
- Trusted device list (if the product has one): show device name, last active (relative time), and a "Sign out" action per device.
- "Sign out all devices" is a secondary action at the bottom with a confirmation dialog: "Sign out of all devices? You'll need to sign in again on each one."

## MFA
- If the product supports MFA, MFA setup lives in Settings → Security.
- Enabling MFA: show the QR/secret once, require one verification code, then save. Do not allow skipping the verification code step.
- Disabling MFA: require the current password or a valid code.
- Recovery codes: shown once, with a "Copy" action and a warning that they will not be shown again.
- Never show the MFA secret after the initial setup screen.

## Sign-out
- Sign out is a destructive-style action at the bottom of Settings.
- Confirmation: "Sign out of Project Signal?" with "Sign out" and "Cancel".
- On sign-out: clear local session, clear cached private data, clear notification badge, then redirect to Login.
- Do not leave any private screen cached in memory after sign-out.

## Copy rules
- Never show: "Authentication failed", "Invalid credentials", "401", "Token expired", "Session token", "JWT", "OAuth".
- Use: "Email or password is incorrect", "Your session ended. Sign in again", "Check your connection and try again".
- Button labels: "Sign in", "Create account", "Verify", "Resend code", "Continue". Never "Submit", "OK", "Proceed".

## States
- Loading: button shows an inline spinner, label stays the same. Do not show "Signing in…" text.
- Offline during sign-in: inline "You're offline. Check your connection."
- Offline during sign-up: same message, form data preserved.
- Server error: inline "Couldn't sign you in. Try again in a moment."
