# Messaging and notifications — 0.6.10

Added recipient-approved private conversations, member-only association chats, resized chat/news photo uploads and an in-app notification inbox. Admin-to-user composition requires admin access plus MFA. Automatic private status notices cover news, verification, services and withdrawals. Existing community membership, muting and blocking rules control the new chats.

Added dedicated message, request, photo and notification buckets, atomic database quotas, duplicate-message protection, bounded pages, visible-only chat refresh, photo loading on demand and error cooldowns that preserve the draft. KYC uploads now also consume dedicated image buckets. See MESSAGING-NOTIFICATIONS.md for exact limits and retention.

Fixed an existing news editor-approval INSERT column/value mismatch that prevented publication and preserved the source URL. Regression coverage now exercises approval and its notification rather than checking only submission.

Optional Android push includes the pinned Capacitor plugin, permission/channel/icon handling, per-session device registration, opt-out/sign-out cleanup and a server-only FCM worker with temporary-failure retries. Missing Firebase configuration is reported clearly; generic push text contains no chat/evidence contents. Provider acceptance is not proof a handset displayed it. No live Firebase configuration or delivery was performed.

## Verification

- Production web build and Capacitor Android sync pass under Deno. Current native assets contain only the latest bundle; Android XML parses. No Android SDK compile is claimed.
- Static and website checks pass. HTTP: 25 assertions. Embedded PostgreSQL: 127 assertions across all nine migrations. Raster-header checks: seven. Push-worker fixtures: 26 assertions covering signed OAuth, generic payloads, revoked sessions, retries and stale tokens.
- Backend-deployment fixtures verify pending/partial-state guards, transactional migration/history, repeat-run skipping and browser-grant checks. Device-adapter fixtures verify provider gating, no automatic permission prompt on resume, explicit opt-in, opt-out and late-token rejection.
- Five browser fixture suites pass: authentication, staff MFA, settings, KYC and messaging. They cover private request acceptance, association chat, resizing/upload, signed photo preview, admin inbox/read state, admin composition, rate-limit draft preservation and 320/390/1440 layouts, alongside the existing account/password/contact flows.
- All test identities, files, emails, notifications and provider responses are synthetic. They do not establish hosted integration or load/concurrency performance.

## Hosted status and owner setup

The last confirmed backend was 0.6.9, with eight migrations and 21 functions. The messaging migration request returned an expired-request error, and subsequent checks timed out. The current hosted state is unconfirmed; no new function deployment was confirmed. This source has nine migrations and 22 function sources. The new manually triggered Backend update workflow checks actual state, applies the reviewed migration only if absent and consistent, then deploys the three changed functions. Read BACKEND-DEPLOYMENT.md.

Complete source, Android configuration, website, migrations, functions, tests and workflows are packaged together. TERMUX-GITHUB-GUIDE.md gives phone-terminal instructions for GitHub authentication, repository creation, owner configuration, backend update and APK download/install. The package contains no precompiled APK or private credentials.

Remaining external checks: a successful GitHub native compile/signature check; configured Gmail delivery and real-account signup/recovery; Firebase credentials and real-device push; physical-device navigation/accessibility/rotation/haptics; authorised independent NIN/state/trade verification; bank transfers/reconciliation; final operator privacy notice, rights fulfilment and monitoring. Do not label these services active solely because fixture tests passed.

## Hosted SDK setup correction

After the first hosted run reported `Failed to find package 'tools'`, the Android setup action was updated from v3 to v4. Workflow YAML and shell syntax pass; the corrected hosted run must still be executed. See CI-SDK-SETUP-FIX.md for the one-line Termux patch and push instructions. This changes the build workflow only.
