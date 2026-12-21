# Project Signal 0.6.15 — messaging, notifications and private previews

## Fixes

- Notifications distinguish a failed load from an empty inbox, offer Retry, ignore delayed responses superseded by newer refreshes, and retain confirmed read status. Storage errors no longer crash the notification screen. Staff notification controls refresh after a security/MFA event.
- Private chat loading is independent of community/membership loading. A failed association feed no longer hides a successful private inbox. Failed or unconfirmed reads are not presented as empty conversations. Account changes remount messaging and inbox screens to discard the previous account's view.
- Chat photos clear their signed URLs when the media ID changes, the app is hidden or the preview expires. A delayed response cannot reopen a dismissed/hidden preview. Failed image display returns to a retryable state.
- A failed or malformed identity review queue is distinguished from an empty queue and can be refreshed. Identity-document previews also invalidate pending requests when the app is hidden, the reviewer refreshes, a decision is made or the component unmounts. Hidden previews cannot reopen from delayed replies.
- Messaging and verification calls now have a 20-second request timeout and reject malformed success responses. A message with an unconfirmed response keeps its draft and client request key for retry. Administrator report decisions also require a response envelope before reporting success.
- Push setup cancels obsolete enable attempts. An in-flight token-registration acknowledgement cannot restore the enabled preference after Disable or sign-out. If registration finishes after disable, a follow-up server-side disable is attempted. Native unregister and notification cleanup still run if browser storage is unavailable.
- Android version 0.6.15, version code 615. Animated launch/onboarding and all prior features are retained. Build/test execution remains Deno; no Node.js app runtime/backend was added.

## Validation

Passed the production web build and Android asset sync; the packaged regression suite, including all ten migrations and 140 embedded PostgreSQL assertions; 16 new client-response assertions; extended notification-adapter race checks; and ten browser suites.

The new reliability browser suite checks failed inbox/Retry, delayed refresh responses, partial association-feed failure, changed photo IDs, hiding the app during a pending photo request, malformed message responses, draft retention and stable retry keys. The KYC browser suite now also tests hiding the app during a pending private-document request. Existing onboarding, authentication, staff/MFA, settings, messaging/upload/inbox, public products, submissions and product-action suites passed.

Browser, notification-provider and Auth responses are fixtures. Embedded SQL tests exercise real application migrations with a stubbed Auth contract. No real email, message, document, push notification, reward or payout was sent by these checks. No schema/hosted function change is needed for this update; live administrator setup completed separately is preserved. See [docs/QA-0.6.14.md](docs/QA-0.6.14.md) for the previous hosted access review and the remaining operational checks.

## Install

Copy `project-signal-app/` contents into your existing Project Signal repository root, preserving `.git` and private configuration. Commit and push. The Android workflow builds on main/master, or run:

```bash
gh workflow run android.yml -f release=false -f live_login=false
gh run list --workflow android.yml --limit 5
```

Require a successful native build, download its artifact and install the new `app-debug.apk`. A source ZIP does not update an installed app and does not contain a compiled APK. Native APK compilation, phone behaviour, real mailbox delivery, authenticator enrolment, Firebase delivery, independent document verification and actual bank payouts still require your real-account/device setup. No password or email/authenticator code needs to be sent in chat.

Local checks use:

```bash
deno install --node-modules-dir=auto --allow-scripts=npm:esbuild
deno task test
deno task android:sync
deno task test:browser:install
deno task test:browser
```
