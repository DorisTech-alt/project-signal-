# Latest: 0.6.19

The current source/package version is 0.6.19. The 0.6.18 implementation notes immediately below are retained as a historical snapshot; they do not identify the latest version. See the 0.6.19 update notes and current CI results for the latest validation.

Current source includes a shared general community, eight broad service groups, plain-language group rules, moderator review for trade-group access, guarded database joins, and removal of trade access after verification is revoked. The five-minute inactivity lock and Android device unlock remain in place. Staff MFA is still required. See [UPDATE-0.6.18.md](UPDATE-0.6.18.md). Earlier snapshots follow.

# Latest: 0.6.16

Operating guidance is now in searchable, contextual Help. Account uses Profile, Security, Verification and assigned Staff tools sections. See [UPDATE-0.6.16.md](UPDATE-0.6.16.md) for current validation. Prior implementation snapshots follow.

# Latest: 0.6.15

See [UPDATE-0.6.15.md](UPDATE-0.6.15.md) for the current reliability fixes and validation. Administrator access for the designated confirmed account was assigned during the subsequent owner-authorised setup. Earlier notes below about no administrator describe the pre-setup snapshot. This source update does not change live accounts or roles.

# Implementation status — 0.6.14

The app now has a branded animated launch followed by a three-step introduction before signup/login on first use. The introduction can be replayed from the main Help dialog. Existing sessions bypass it. Completed introductions are remembered when storage is available.

Read [UPDATE-0.6.14.md](UPDATE-0.6.14.md) and [docs/QA-0.6.14.md](docs/QA-0.6.14.md) for changes and verification boundaries.

The connected backend was checked on 19 October 2026: all ten packaged migrations, 23 active functions, private storage and RLS on public tables. All seven public feeds return successful empty lists. There are currently no approved public listings to display. No administrator role is assigned yet; an owner must complete administrator setup before human review workflows can operate.

Signup uses name, email and password plus an email confirmation code. New devices need email proof after password login. Recovery remains isolated from the main session. Staff need authenticator MFA. There is no phone OTP and no anonymous login for this Project Signal app.

No live account, role, listing, identity evidence, message, reward or payment was created during this review. Real mailbox delivery, physical Android operation, Firebase delivery, independent document checks, actual payouts, monitored support and signed APK compilation remain owner/device checks. The ZIP contains source and refreshed Android web assets, not a compiled APK.

All commands use Deno. No Node.js runtime or Node.js backend was introduced.
