# Microcopy, Visible UI, and Error Handling Rules

These rules apply to **all visible product UI text** in Project Signal: screen titles, labels, buttons, placeholders, helper text, menus, dialogs, notifications, toasts, empty states, loading states, errors, accessibility labels that are user-facing, and system-facing copy authored by the app.

## Product voice

- All visible text must read like a real product, never like documentation, developer output, or AI-generated prose.
- Use calm, plain, short, direct, action-oriented copy.
- Never blame the user.
- Prefer "Couldn't" over "Failed to" and "Try again" over "Retry operation".
- Never use "Error:" as a prefix; the layout already communicates the state.
- Never explain the interface inside the interface.
- Empty states: one short line plus one action. No paragraphs.
- Toasts: one short sentence maximum.
- Button labels describe the action, such as "Save changes", "Delete account", "Continue", and "Retry".
- Never use "Submit", "Confirm", "OK", "Proceed", or "Execute" as primary button labels.

## Banned developer terms in visible UI

Never show these words or phrases in user-facing UI:

- configured, configuration, parameter, initialize, instance, payload
- endpoint, sync, fetching, parsing, token, session token, authenticate
- unauthorized, forbidden, null, undefined, NaN
- status code, error code, HTTP, API, server error, timeout, stack trace, exception, regex, schema, query, mutation, cache, refresh interval, polling, environment, build

Do not expose raw technical details through tooltips, accessibility announcements, debug overlays, or other visible surfaces either.

## Banned AI-tone words in visible UI

Never use:

- seamless, elevate, unlock, empower, effortless, delve, leverage, robust
- streamline, cutting-edge, revolutionary, game-changing, unleash, harness
- transformative, next-level, supercharge, reimagine

## Banned filler

Never use:

- "Please note that"
- "It is important to"
- "Kindly"
- "In order to"
- "Utilize"
- "Ensure that"
- "As an AI"
- "I hope this helps"

## Preferred replacements

| Avoid | Use instead |
|---|---|
| Configuration saved | Settings saved |
| Authentication failed | Couldn't sign you in |
| Invalid input | Check the highlighted field |
| Sync in progress | Show a skeleton; show no text |
| Operation completed | Show the result; show no completion text |
| Utilize | Use |
| Ensure | Make sure |

Use the replacement only when it fits the actual context. Do not mechanically substitute wording in a way that changes meaning.

## No visible timers or developer metrics

- Never display refresh intervals, polling timers, or countdowns for internal activity. Examples to avoid: "Refreshes in 10s", "Next update in 30s", "Auto-refresh: 10s".
- Never display raw sync timestamps. Use relative time where appropriate: "Just now", "2 min ago", "Yesterday", "12 Mar".
- Never display IDs, UUIDs, build numbers, version codes, or environment names in ordinary UI.
- App version information belongs only in Settings → About.
- Loading states use skeletons, shimmer, or a small inline spinner. Never show a timer.
- Refresh uses pull-to-refresh or a refresh icon in the top app bar. Never show a countdown while refreshing.
- If background updating fails silently, do not expose a number. Show a small inline "Couldn't update" message with a Retry action.
- Countdown displays are allowed only for genuine user-facing time limits, such as OTP expiry, auction end, or a session timeout warning. They are never allowed for internal refresh cadence.

## Error handling

Every error message must state **what happened and what to do next**.

- Never show raw error codes, HTTP status numbers, exception names, stack traces, internal field names, database terms, or technical diagnostics.
- Never show "Something went wrong" alone. Pair the message with a clear next action.
- Field-level validation errors appear inline beside the relevant field. Do not use a toast or dialog for validation errors.
- Network errors use an inline card with a Retry button, not a blocking dialog.
- Authentication errors redirect to sign-in with one short explanatory line.
- Server errors use "Couldn't load. Try again." with a Retry button.
- Offline state uses "You're offline. Check your connection." with Retry.
- Permission denial for camera, storage, or biometrics explains in one line why access is needed and offers the system settings action where appropriate.
- Preserve entered user data when practical and safe.

### Approved error copy

| Internal condition or raw message | User-facing copy / behavior |
|---|---|
| Network request failed: ERR_INTERNET_DISCONNECTED | "You're offline. Check your connection." |
| 401 Unauthorized | "Your session ended. Sign in again." |
| 403 Forbidden | "You don't have access to this." |
| 500 Internal Server Error | "Something broke on our side. Try again in a moment." |
| Timeout | "This is taking too long. Try again." |
| Invalid email format (regex mismatch) | "Enter a valid email address." |
| Field 'password' must be >= 8 characters | "Password must be at least 8 characters." |
| Camera permission denied | "Camera access is needed to scan your document." |
| Biometric authentication failed | Show no app-authored text; let the Android system prompt handle retry. |
| Token expired | "Your session ended. Sign in again." |
| Sync error | "Couldn't update. Pull down to try again." |

Use the appropriate next action for the actual screen. For example, an inline message must have a working Retry control when the copy asks the user to try again.

## Tone and interaction

- Keep language calm, plain, and short.
- Never blame the user.
- Do not use "Error:".
- Primary actions must use clear action verbs and describe the actual outcome.
- Do not label an action "Retry" unless it really repeats the failed operation.
- Do not show technical implementation terms in visible copy, including placeholders or helper text.

## Required pre-output review

Before returning or committing any screen implementation, inspect **every visible string** and verify:

1. No banned developer terms appear.
2. No banned AI-tone words or filler appear.
3. No internal refresh timers or countdowns appear.
4. No raw sync timestamps, IDs, UUIDs, build numbers, version codes, or environment names appear outside the permitted About context.
5. No raw error codes, HTTP statuses, exception names, stack traces, or database terms appear.
6. Every error message explains what happened and what to do next.
7. Validation errors are inline beside their fields.
8. Network errors are inline and retryable, not blocking dialogs.
9. Every button label describes a real action and avoids the prohibited primary labels.
10. Timestamps use relative wording where appropriate.

If a string is borderline, rewrite it in plain product language. These rules override generated copy, including placeholder text and sample data.