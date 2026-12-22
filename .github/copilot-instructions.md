# Project Signal repository instructions

Follow the repository-root `AGENTS.md` as the primary source of project-wide agent instructions. Before UI or Android work, read `CODEBASE_RULES.md`, `ANDROID_TOKENS.md`, `ANDROID_UX_RULES.md`, `TYPOGRAPHY.md`, and `MICROCOPY_RULES.md`, plus the screen-specific requirements.

The verified architecture is Java Android host + Capacitor shell + React/TypeScript product UI + XML native resources + AppCompat DayNight. Implement product screens in React/TypeScript/CSS. Do not use Jetpack Compose, add Material 3 Compose, or implement product-screen layouts in Java/XML. Reuse existing tokens; do not hardcode colors or arbitrary spacing. Report token/resource mismatches.

Apply `MICROCOPY_RULES.md` to every visible string, including labels, buttons, placeholders, helper text, empty/loading/error states, and accessibility-facing copy. Audit all strings for banned developer terms, AI-tone words, filler, internal timers, raw IDs, and technical error details. Every error must state what happened and what to do next.

Inspect current code, use existing patterns, run relevant checks, and report checks not run.