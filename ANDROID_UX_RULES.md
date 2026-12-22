# Android UX and Native Host Conformance

Read this together with `ANDROID_TOKENS.md`, `CODEBASE_RULES.md`, and `TYPOGRAPHY.md` before making Android-related UI changes.

## Current architecture takes precedence

Project Signal is a Capacitor Android host for a React + TypeScript product UI. The Android host is Java and XML resources; it is not a Kotlin + Jetpack Compose application. Do not generate Compose screens, Compose navigation, or replacement XML product screens unless a separately approved migration changes this architecture.

The installed skill catalog did not contain the requested `android-ux-design`, `gpt-ui-assets`, `stock-photo-api`, or `ux-settings` skills at the time this document was written. Do not claim to have read or applied unavailable skills. Follow the project documents and inspect current source instead.

## Native host responsibilities

- Keep the WebView as the product-screen surface.
- Use native Java plugins only for platform capabilities that require Android APIs.
- Reuse the existing AppCompat DayNight host theme and Android resource tokens.
- Preserve system back, lifecycle, keyboard, window insets, permissions, and accessibility behavior.
- Do not introduce a second navigation system or web-shaped UI inside native Activities.
- Do not add Compose, Material 3, or a new UI dependency without an approved migration.

## Product UI implementation

- Implement product screens in the existing React + TypeScript + CSS stack.
- Read `TYPOGRAPHY.md` and `CODEBASE_RULES.md`.
- Reuse CSS custom properties and existing components; do not hardcode new colors or arbitrary spacing.
- Every interactive element must have a real destination or state change, visible focus feedback, and an adequate touch target.
- Async screens must provide meaningful loading, empty, error, and offline states.
- Keep navigation and screen structure product-specific; do not copy generic web dashboard layouts into the native host.

## Navigation and profile metrics

- Follow the application's existing React navigation approach for product screens.
- Followers and Following must each open a dedicated list destination and pass the relevant profile/user identifier.
- Never use a Toast or dialog as a substitute for a primary navigation destination.
- Android system Back must return to the previous product destination through Capacitor's existing back integration.

## Settings and destructive actions

Group settings by Account/Profile, Notifications, Appearance, Privacy, and About/Storage. Place Sign out and Delete account at the bottom and visually separate them.

Delete-account confirmation must state that deletion is permanent and irreversible. Require exact email entry before enabling deletion. On successful deletion, revoke sessions/sign out everywhere, clear the local session, and route to the signed-out entry point. Preserve existing backend and security contracts; do not invent deletion APIs.

## Security and biometric unlock

Use AndroidX BiometricPrompt through the existing native Java plugin approach. Permit only system-supported BIOMETRIC_STRONG and/or DEVICE_CREDENTIAL authenticators according to device/API compatibility. Never create a custom PIN pad or store biometric data. Re-authenticate before exposing sensitive content when the existing product security design requires it. Keep the successful unlock transition immediate.

## Motion and touch

- Motion must communicate navigation, feedback, or state changes; remove decorative loops and auto-playing screen takeover.
- Keep micro feedback near-instant, simple transitions short, and ordinary page transitions below 400 ms where practical.
- Use native or web-platform ripple/pressed feedback appropriate to the implemented stack; do not suppress visual feedback.
- Interactive targets should be at least 48dp on native controls, or an equivalent accessible touch target in the WebView.

## Home and Discover

Home and Discover remain distinct product destinations and must both be discoverable in the primary app navigation. Home prioritizes immediate context, recent activity, and quick actions. Discover prioritizes browsing and exploration; do not reuse Home's layout.

Use skeleton loading, concise empty states with one action, and inline retryable errors. Do not use a blocking spinner or full-screen onboarding carousel as the default screen state. Pull-to-refresh and bounded content loading are acceptable.

## KYC and account creation

- KYC shows visible progress and one primary task per step.
- Keep identity-document upload separate from selfie capture unless the chosen SDK explicitly requires a combined step.
- Continue stays disabled until the current step is valid. Back preserves entered data.
- Capture screens use a clear document/camera frame and one capture action. Failures are inline and retryable.
- Account creation initially asks only for email/phone and password. Collect profile details after account creation.
- Password requirements appear as concise inline helper text. Do not invent Google/Apple auth if the project does not already support it.
- Login should preserve autofill and use biometric re-auth only where supported by the existing implementation.

## Icons and imagery

- Do not add custom SVG/VectorDrawable icons without presenting a proposal and receiving explicit user approval first. After approval, export Android VectorDrawable XML, not a raw SVG.
- Prefer existing Lucide assets for product UI and existing Android drawables for host UI.
- Source repeated stock imagery only through approved provider APIs and comply with provider attribution, caching, and hotlink rules. Do not scrape random sites or build a competing stock-image gallery.
