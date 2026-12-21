# Project Signal 0.6.16 — focused screens and operating guides

Long operating instructions were still visible in several account, messaging, verification and product forms. This update moves that guidance into searchable Help and simplifies the task screens.

## Changes

- Searchable Help holds profile/preferences, passwords/authenticator, identity evidence/privacy, messages/photos, notifications, requests/offers, contact sharing, staff reviews and detailed product guides. Existing signup, login, recovery and safety guides remain available.
- Help opens the relevant screen topic. Account tabs update the Help context. An explicit evidence/privacy guide button sits beside the verification consent checkbox. Help is available in the top bar on small screens as well as navigation.
- Account separates Profile, Security, Verification and Staff tools, showing only one category at a time. Staff tools appear only for assigned staff roles; backend/MFA checks remain unchanged. Tabs support arrow, Home and End keys and proper tab/tabpanel relationships.
- Removed repeated instruction side panels, the privacy-explainer card grid, footer copy and the duplicate Home/Home breadcrumb. Request, review, offer and contact screens use a single main column.
- Reduced long descriptions above forms and within messaging/notifications. Labels, errors, loading states, real status values, submitted-reference details, published offer terms, explicit sharing choices and required consent remain visible when needed.
- Refined Account spacing, mobile header buttons, form/card spacing and responsive tabs while preserving the existing logo, green/mint identity and animated introduction.
- Android version 0.6.16, build 616. Updated web assets are included in Android. No Node.js runtime/backend was added.

## Checks

TypeScript frontend/Edge checks, production web build, Android asset sync, the regression suite (including 140 embedded PostgreSQL assertions) and eleven browser suites passed. The new screen-guide suite checks account categories, keyboard navigation, restricted staff tabs, search/no-results, contextual Help, evidence/privacy notice access beside consent and responsive layouts. Internal screenshots were inspected for Account, the request form and the guide dialog.

Existing feature tests were updated to follow the new Account navigation. Signup/login, profile/contact edits, password/security flows, staff/MFA, verification uploads/review, private/association messaging, product forms and other prior checks remain covered. Browser backend responses are fixtures; these checks do not prove live email, push delivery or physical handset behaviour.

## Build and install

Push this source into your existing Project Signal repository, preserving `.git` and private configuration. Require a successful GitHub Android build and install the new APK to see the changes. No backend migration or function deployment is required for this interface update. Existing live roles and Gmail SMTP configuration are unaffected.

The source ZIP does not contain a compiled APK. Physical-device, real-email and Firebase delivery checks remain separate. The detailed screen review is in `docs/UI-REVIEW-0.6.16.md`.
