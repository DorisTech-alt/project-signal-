# Project Signal 0.6.17

## Administrator

The confirmed account `wunmiade69@gmail.com` has the `admin` role, verified by a read-only live query on 20 October 2026. No new privilege assignment was necessary. No authenticator factor is enrolled yet: the administrator must open Account → Security → Set up authenticator and verify a code before using Staff tools. Staff tools still require authenticator MFA. Device unlock does not bypass MFA or backend role checks.

## Five-minute inactivity lock

- Signed-in screens close after five minutes without activity, including time spent in the background. Returning or tapping after the deadline cannot reset an expired timer.
- A previously signed-in account locks again when the app reloads or restarts.
- Android's system prompt can unlock with a fingerprint, supported face unlock, or device PIN/pattern/password. Set these up in Android settings first. The app does not receive face images or fingerprint data.
- Cancellation, unavailable device authentication, and failed matches keep private screens closed. A valid device match is followed by a server account check.
- Choose **Sign in again** to end this device's session and use normal login. Web users use this fallback. Explicit **Sign out** also ends the session; biometrics cannot recreate it.
- This is an application privacy lock over an existing session, not server session revocation at five minutes. It does not replace initial password/email proof, server authorization, or staff MFA. Existing Supabase session persistence remains in use; no biometric credential vault is claimed.
- The Android window is protected against screenshots and recent-app previews.
- Existing guides now explain the lock in Account → Security Help.

## Validation and device checklist

TypeScript build, Android web-asset sync, all 12 browser suites and the regression checks passed using Deno. Device-prompt browser cases use a simulated native bridge; no real biometric match or email was sent by these tests.

An Android SDK is not available in this workspace, so native compilation and real-device biometric testing remain required using the GitHub APK workflow. On your phone test: initial login; five minutes idle; fingerprint/face success; cancellation; incorrect match; PIN fallback; background longer than five minutes; restart; expired/revoked session; explicit sign out; staff authenticator enforcement. Some Android face systems are not accepted as biometric authenticators; the device PIN remains available.

No Node.js runtime or server added. Version code: 617.
