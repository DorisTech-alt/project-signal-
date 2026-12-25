# Project Signal — Agent Rules (DO NOT VIOLATE)

## Stack (DO NOT CHANGE)
- Android host: Java + Capacitor
- Product UI: React + TypeScript
- Theme: AppCompat DayNight (NOT Material 3 Compose)
- Typeface: Manrope. Inter is strictly prohibited.
- Do NOT migrate to Jetpack Compose. Do NOT introduce new CSS frameworks.

## Authoritative Files (READ BEFORE EDITING)
- ANDROID_TOKENS.md
- ANDROID_UX_RULES.md
- AUTH_ACCOUNT_RULES.md
- KYC_STUDENT_VERIFICATION_RULES.md
- NEEDS_PROPOSALS_CONTACT_RULES.md
- SERVICES_MARKETPLACE_RULES.md
- DESIGN-SYSTEM.md is HISTORICAL. TYPOGRAPHY.md is authoritative.

## Strict Output Discipline
- NEVER hardcode colors or spacing.
- NEVER use raw .svg in res/drawable.
- NEVER show developer terms, error codes, or AI-tone words in UI.
- EVERY screen must handle loading, empty, error, offline.
- EVERY interactive element must have a real destination.
- NEVER weaken tests or remove assertions to make CI pass.
- NEVER change product code just to satisfy a stale test.
- If a fix is test-only, change ONLY the test file and say so.
