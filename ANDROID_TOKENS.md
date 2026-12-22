# Android Tokens and Native UI Boundary

Status: authoritative implementation guardrail for the current Android package. This file records verified project state; it does not authorize a native UI migration.

## Stack detection (verified)

- Android packaging: Capacitor Android 8.5.3.
- Native host language: Java (not Kotlin).
- Main host: `android/app/src/main/java/ng/projectsignal/app/MainActivity.java`.
- UI architecture: the product UI is the existing React 18 + TypeScript + Vite web application rendered inside the Capacitor WebView. It is not a Jetpack Compose app.
- Native resources: XML resources exist under `android/app/src/main/res`, including `layout/activity_main.xml` and `values/styles.xml`.
- No Compose dependency, Compose source, `Theme.kt`, `themes.xml`, or `typography.xml` was found in the inspected paths.
- Existing native theme: AppCompat / DayNight NoActionBar styles in `android/app/src/main/res/values/styles.xml`.
- Existing native color resource file: `android/app/src/main/res/values/signal_colors.xml`. Inspect it and its consumers before changing native system-bar or splash colors.

## Material 3 roles — not currently defined

The current native host does not use Material 3 and has no Material 3 color scheme or typography theme. Therefore these roles are **unconfigured**, not invitations to invent values:

| Material 3 role | Current authoritative value |
|---|---|
| primary | Not defined in a Material 3 scheme |
| onPrimary | Not defined in a Material 3 scheme |
| surface | Not defined in a Material 3 scheme |
| onSurface | Not defined in a Material 3 scheme |
| error | Not defined in a Material 3 scheme |
| outline | Not defined in a Material 3 scheme |

Do not create Compose code, Material 3 tokens, or new native color literals under the current architecture. For product screens, continue using the existing web design tokens in `src/styles.css` and the React/CSS stack documented in `CODEBASE_RULES.md`. For native host work, reuse existing Android resources and theme attributes only.

## Typography roles — not currently defined natively

There is no native Material 3 typography theme. Do not assign invented font sizes or weights to Material 3 roles. Product UI typography follows `TYPOGRAPHY.md` in the WebView. Native host resources should retain platform/theme defaults unless an approved native theme migration defines typography tokens.

## Shape and spacing

No native shape or spacing token system is currently defined. Do not invent dp values or introduce a parallel token set. Product UI shape and spacing remain governed by the existing CSS variables and patterns in `src/styles.css`. Native host layout changes must reuse existing resource dimensions/styles if present and must not rebuild product screens in XML.

## Navigation model

- Product navigation belongs to the React application and its existing navigation patterns inside the WebView.
- The Android host owns system integration and the WebView container, not a duplicate bottom bar, rail, or drawer.
- Preserve Android system back behavior through the existing Capacitor navigation integration.
- Use native navigation destinations only for a deliberate native feature implemented in the existing Java host; do not add a Compose NavController.

## Edge-to-edge, system bars, and responsive devices

- Preserve the existing Capacitor/system-bar setup; inspect manifest, MainActivity, and plugin configuration before changing it.
- Do not add edge-to-edge flags or status/navigation bar colors without checking current target SDK behavior and existing resources.
- Do not assume phone dimensions for native host changes. Preserve Android window insets and allow the WebView to resize across tablets and foldables.
- Keep native changes limited to platform capabilities such as biometric prompt, permissions, notifications, and system integrations.

## Change gate

A future native Compose or XML UI migration requires an explicit architecture decision, dependency review, and a separate approved Material 3 token definition. Until then, UI generation must target React + TypeScript + CSS, not Kotlin/Compose or XML screen layouts.
