# Project Signal 0.6.18 — Communities and trade-group access

## What changed

- Added a shared **General Service Community** for people using Project Signal.
- Added eight groups for home repairs, learning, events, transport, food, technology and phone repairs, personal care, and other local services.
- Wrote group rules in plain language, covering respect, scams, advertising, private information, customer data and reporting problems.
- Trade groups require an approved Artisan / service provider or Trader / market seller verification. A moderator must also check that the verified work fits the requested group before access is granted.
- The server, not just the buttons, checks access. A pending request does not let someone join by calling the join action directly.
- Group requests are kept in a server-only table. Moderators see the verified occupation and group, not the applicant's private identity documents.
- Members get an in-app notification when a moderator approves or declines their request. If an approved trade verification is withdrawn, trade-group membership is removed and the action is logged.
- Kept the app's trusted-device policy on the new private table and extended the backend workflow to detect partial deployments and verify the new access rules.

## How someone joins

1. Sign in and complete the app's independent account verification.
2. Join the General Service Community.
3. For a trade group, complete Identity & Business Verification and select Artisan / service provider or Trader / market seller.
4. After that verification is approved, request access to the group that fits the work.
5. A community moderator checks the verified occupation and records a decision with a reason. Approval adds the member to the group; a declined request can be submitted again after the issue is addressed.

## Validation status

Static verification passed, and TypeScript syntax transpilation passed for the modified TS/TSX files. The browser test now covers the pending-request screen. The complete browser suite, embedded PostgreSQL regression suite, full application build and Android build were **not run locally**: the dependency install could not reach the package registry, and Deno is not installed in this workspace. GitHub Actions must complete those checks before this version is treated as release-ready.

The source package does not mean the migration has been applied to the hosted Supabase project or that a new APK has been built. Use **Actions → Backend update → Run workflow**, enable `apply_migration`, and require a successful result before building/testing the APK. This feature seeds the broad service groups already used by Project Signal; splitting these into smaller occupation-specific groups (such as separate plumber, electrician, barber and mechanic groups) can be a follow-up stage after the first release is verified.

Android version code: 618. App version: 0.6.18.
