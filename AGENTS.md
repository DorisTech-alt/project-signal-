# Project Signal — Agent Instructions

These instructions apply to every agent and coding assistant working in this repository. Read and follow them before planning, generating, editing, or reviewing code. Do not rely on conversation history or assumptions about the project.

## Required reading

Before any UI or Android-related work, read:

1. `CODEBASE_RULES.md`
2. `ANDROID_TOKENS.md`
3. `ANDROID_UX_RULES.md`
4. `TYPOGRAPHY.md`
5. `MICROCOPY_RULES.md`
6. `NOTIFICATION_AND_PLATFORM_RULES.md`
7. `AUTH_ACCOUNT_RULES.md`
8. `KYC_STUDENT_VERIFICATION_RULES.md`
9. `NEEDS_PROPOSALS_CONTACT_RULES.md`
10. `SERVICES_MARKETPLACE_RULES.md`
11. `MESSAGING_RULES.md`
12. `COMMUNITY_RULES.md`
13. `FEED_RULES.md`
14. `DISCOVER_RULES.md`

Also read the screen-specific requirements and inspect the current implementation of the screen being changed. Relevant rule files include `AUTH_ACCOUNT_RULES.md`, `KYC_STUDENT_VERIFICATION_RULES.md`, `NEEDS_PROPOSALS_CONTACT_RULES.md`, `SERVICES_MARKETPLACE_RULES.md`, `MESSAGING_RULES.md`, `COMMUNITY_RULES.md`, `FEED_RULES.md`, and `DISCOVER_RULES.md`. If a relevant skill or reference file is not present or accessible, say so; never claim to have read it or invent its contents.

## Authoritative architecture

The current verified stack is:

- Android host: Java
- Android UI shell: Capacitor
- Product UI: React + TypeScript, rendered in the Capacitor WebView
- Native resources: Android XML
- Native theme: AppCompat DayNight; **not** Material 3 Compose

Rules:

- Implement product screens in the existing React + TypeScript + CSS stack.
- Do not implement product-screen layouts in Java or XML.
- Do not generate Jetpack Compose, Compose navigation, or install Material 3 Compose.
- Do not migrate the project architecture unless the user explicitly approves a separate migration.
- Native platform capabilities (system bars, system Back, biometrics, camera, permissions, notifications, and other Android APIs) belong in existing Capacitor plugins or the Java bridge. Product UI may call supported bridge methods; it must not reimplement native platform UI in React.
- Reuse existing CSS tokens and Android XML resources. Do not hardcode colors or arbitrary spacing.
- If CSS tokens and Android resources conflict, report the mismatch. Do not guess which value should win.
- Do not add a new CSS framework, component library, or dependency without explicit approval and a documented reason.
- Re-inspect manifests, dependencies, source, and tokens before implementation; this file records the verified baseline, not a substitute for checking current code.

## Rule precedence

Apply the product owner's precedence order:

1. `ANDROID_TOKENS.md` for colors and typography.
2. Screen-specific rules (Home, Discover, KYC, Create Account, Profile, Lock, and the relevant feature rules).
3. `FEED_RULES.md` for all post cards on Home, Discover, Community, and Profile.
4. `MESSAGING_RULES.md`.
5. `COMMUNITY_RULES.md`.
6. `MICROCOPY_RULES.md` and error-humanization rules for all visible text.
7. `NOTIFICATION_AND_PLATFORM_RULES.md`.
8. Screenshot / Recents privacy rules.
9. Permission rules.
10. Accessibility rules.
11. Connectivity rules.
12. Motion restraint rules in `ANDROID_UX_RULES.md`.
13. The actual Capacitor stack takes precedence over Compose-oriented samples.

Read all applicable files and do not invent backend states, actions, permissions, or product capabilities. Where financial/payout rules remain under review in PR #3, do not generate or implement those flows from draft requirements until that PR is approved and merged. If two rules conflict, the higher-priority rule wins. If two rules at the same level conflict, report the conflict rather than silently inventing a resolution.

## Product quality requirements

- Use existing components and navigation patterns; inspect the relevant code first.
- Every interactive control must perform a real action or state change.
- Use accessible touch targets, keyboard support, visible focus, and semantic elements.
- Async screens must handle loading, empty, error, and offline states where applicable.
- Keep Android system notifications separate from the React notification center; use existing Capacitor plugins and validated real-route deep links.
- Request runtime permissions only in response to the relevant user action, never at app launch or during onboarding.
- Enforce screenshot privacy and sensitive-screen protection in the Java host through the existing bridge/storage design; never attempt window-flag changes from React.
- Follow `NOTIFICATION_AND_PLATFORM_RULES.md` for accessibility, connectivity, lifecycle, and first-run behavior.
- Loading uses skeletons, shimmer, or a small inline spinner; never a visible internal timer.
- Errors must use human-readable copy and a working next action.
- Preserve entered data when practical and safe.
- Keep screen layouts specific to their purpose. Do not create generic dashboard-like layouts as a shortcut.
- Do not add custom SVG or VectorDrawable icons without first presenting the proposal and receiving explicit user approval. After approval, follow the project export requirements.
- Follow the image-source, attribution, caching, and hotlink rules in `ANDROID_UX_RULES.md`; do not scrape arbitrary image sites.

## Before finishing

- Run the relevant typecheck, tests, and build tasks available in the repository.
- Review the complete diff for scope and regressions.
- Perform the visible-text audit in `MICROCOPY_RULES.md` for every screen or UI change.
- Report checks that were not run and any unresolved token/resource mismatch.
- Do not claim that an implementation, test, build, or deployment succeeded unless its result was observed.

These instructions are repository guidance. Some third-party agents may require an additional tool-specific rules file or explicit repository-instruction setting to load them automatically; do not claim universal automatic loading across every agent product.