# Account screens — 0.6.11

The app now opens with a focused account screen after startup. Log in and Sign up use one form with a clear email → code sequence. Signup enables new-account creation explicitly and never asks for a password. Login uses shouldCreateUser=false. Optional password login remains available through Use password instead.

Recovery is now email → verify code in an isolated session → choose/confirm a password → adopt the session after success. Password mismatch and failed updates leave the main app signed out. Cancelling recovery revokes its temporary session. Password-only members retain the existing current-password and email reauthentication checks after login.

Removed the separate confirmation/recovery panel, password signup form, repeated security sidebar and signed-out interaction settings. Long explanations are in one accessible Help dialog, available from the header or Need help. Forms have short labels, a password visibility control, input focus for codes, a shared resend timer and reduced-motion-aware transitions. The timer persists across mode changes and reload without storing an email or code. Supabase's server limits and SMTP setup remain necessary.

Guests can choose Browse first. Existing sessions restore into Account overview. The account's contact editing, KYC, staff MFA, private/association chats, notifications, withdrawal checks and native haptic preferences are retained.

The production web build, Edge type checks, static/website checks, 25 HTTP assertions, 127 database assertions, seven raster-header checks and 26 push-worker assertions pass under Deno. Deployment guard and device adapter fixtures pass. Five browser suites pass, including the rewritten account flow, optional password login, rejected/accepted OTPs, recovery failure/success, resend cooldown across navigation/reload, Help focus/close behavior, guest browsing and 320/390/768/1440 layouts. Synthetic UI captures were inspected internally; no real emails or hosted users were created.

Android versionName is 0.6.11 and versionCode is 611. The SDK setup v4 fix remains included. This change requires an updated app build; it does not change backend migrations, functions or SMTP credentials. Native compilation, Gmail delivery and physical-device behavior still require the user's configured GitHub/services/device checks. Hosted messaging deployment remains unconfirmed in this environment; see BACKEND-DEPLOYMENT.md for the earlier upgrade.

Use UPDATE-FROM-0.6.10.md to update the existing Termux repository while preserving Git history, secrets and signing files. TERMUX-GITHUB-GUIDE.md covers fresh setup.

The generated Android asset cleanup now resolves its target relative to the script and uses explicit read/write permissions. A final sync verified one current app bundle, with obsolete bundle hashes removed.
