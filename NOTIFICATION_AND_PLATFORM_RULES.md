# Notifications, Privacy, Permissions, Accessibility, and App Lifecycle

These rules apply to Project Signal's Capacitor + React + TypeScript product UI and Java Android host. The architecture boundary in `AGENTS.md` and `ANDROID_TOKENS.md` remains authoritative: product screens are React/TypeScript; Android platform behavior is implemented through supported Capacitor plugins or Java bridges. Do not use Compose or implement native platform behavior directly in React.

## 1. Notifications: two separate layers

Do not mix Android system notifications with the in-app notification center.

### System notifications

System notifications are Android tray, lock-screen, and heads-up notifications. Use the existing Capacitor Local Notifications plugin for local scheduled notifications and the existing Push Notifications plugin for remote push only where the project already supports it. Do not add a Push plugin or new notification dependency without explicit approval.

- Create Android notification channels once during app startup, before sending notifications. Android 8+ requires channels.
- Use one channel per user-facing category:
  - Account: security alerts and sign-ins from new devices.
  - Activity: followers, mentions, likes, and replies.
  - Messages: direct messages.
  - Reminders: scheduled or time-based reminders.
- Channel names are short and human-readable: "Messages", "Activity", "Account", "Reminders". Never expose channel IDs in visible text.
- Importance: Messages HIGH (heads-up allowed); Activity DEFAULT (tray only); Account security HIGH; Reminders DEFAULT.
- Notification title: one short line, about 40 characters maximum.
- Notification body: one sentence, about 120 characters maximum.
- A notification tap opens the exact screen it refers to, not Home by default.
- Pass the deep-link target as notification data. Resolve it in React against real, existing app routes; do not hardcode route strings in Java.
- Never include refresh intervals, internal update state, IDs, raw timestamps, or technical details.
- Group similar notifications, such as multiple new followers, into a single summary where appropriate.
- The system tray and React notification center are separate lists. The React center reads the app's own notification store, never the Android tray.

### Notification permission

- On Android 13+, request the `POST_NOTIFICATIONS` runtime permission only when the user first enables a notification category in Settings → Notifications.
- Never request notification permission at app launch or during onboarding.
- If denied, do not nag or immediately re-prompt. Show one inline row in Settings → Notifications with an "Open system settings" action.
- Push permission and local-notification permission are separate. Never request both in one prompt.
- Channel creation and permission prompts are not the same operation: create channels at startup; request runtime permission only after the user's category opt-in.

### In-app notification center

Implement the notification center in React + TypeScript, backed by the app's own notification store.

- Group items by Today and Earlier.
- Provide filters: All, Mentions, Followers, Messages.
- Unread state uses a bold title and a small dot, not a full-row background fill.
- Tapping an item marks it read and navigates to its exact target route.
- Support dismissing one item by swipe, with an accessible button alternative.
- Provide a "Mark all as read" action.
- Empty state copy: "You're all caught up." No additional action.
- Show unread badge count on the relevant tab/navigation item. Clear it when the user opens the notification center; do not clear it merely on app resume.
- If a target item no longer exists, open its parent screen and show the inline note "That item is no longer available."
- Deep links must resolve consistently when the app is cold-started, warm, or already in the foreground.
- Every notification record must declare a target that maps to a real route. Do not silently route all unknown destinations to Home.

### Notification copy

- Titles and bodies are plain, short, and human.
- Never include error codes, IDs, raw timestamps such as "10s ago", refresh intervals, or technical state.
- Never use developer terms or AI-tone words prohibited by `MICROCOPY_RULES.md`.
- "Sync completed at 12:04:33": do not send; local background updates are silent.
- Example mappings:
  - New follower: title "New follower"; body "jane started following you".
  - Multiple unread messages: title "Messages"; body "3 new messages".
  - New device sign-in: title "New sign-in"; body "Sign-in from a new device. Tap to review."
  - Session ended: title "Session ended"; body "Sign in again to continue."
  - Order update: title "Order updated"; body "Your order is on the way."

### Toasts, banners, and connectivity copy

- Toast/snackbar: one short sentence; auto-dismiss after 3–4 seconds. Never use a toast for an error that requires a decision.
- Inline banners are reserved for states the user must notice, such as offline or an available update. They are dismissible and have at most one action.
- When offline, show one inline banner at the top: "You're offline. Some content may be out of date."
- Keep cached content visible. Do not blank the screen.
- Disable only actions that require a network connection and explain why inline.
- Automatically retry when connectivity returns; do not require a manual tap. Dismiss the offline banner automatically after connection returns.
- Do not show a "Back online" toast unless the user was actively blocked.
- Detect connectivity using the existing Capacitor Network plugin or bridge. Do not add a competing network detector.
- After 5 seconds without a response, an inline "Still loading…" note may appear. After 15 seconds, offer a Retry action. Never show elapsed time or a countdown.
- Failed requests use an inline error card with one Retry button, never a blocking dialog.
- Never display HTTP codes, "fetch failed", "network error", "ERR_INTERNET_DISCONNECTED", or the word "sync" in visible UI.
- Do not leave an indefinite spinner on screen.

## 2. Screenshot and Recents privacy

Android screenshot/recording restrictions and Recents preview privacy are controlled by the Android Activity window, not React.

- Set or clear `FLAG_SECURE` in Java `MainActivity` (or an existing native bridge/plugin). React renders the setting and calls the bridge; it must not manipulate the window flag directly.
- Expose bridge methods `isScreenshotAllowed()` and `setScreenshotAllowed(boolean)` if the current bridge design supports them.
- Persist the setting through the existing storage plugin so it survives restarts. Do not store it only in React component state.
- Apply changes immediately without an app restart.
- On app start, Java reads the persisted preference and applies the appropriate window flag.
- On app background, if the user enabled screenshot protection, keep the Recents preview protected.
- Default policy for a product containing KYC documents, financial data, or private messages is protected (screenshots not allowed); the user may opt out for general app use.
- Sensitive screens always remain protected regardless of the user's general preference:
  - KYC document capture and preview.
  - OTP / verification-code entry.
  - Password entry.
  - Payment or card entry.
  - Any screen explicitly marked sensitive by the product.
- The user preference must never override protection on sensitive screens.
- Protected captures should fail silently from the user's perspective. Do not show a toast for each attempt.
- Protected Recents previews must not expose screen content.
- Settings location: Settings → Privacy. User-facing toggle label: "Allow screenshots". Helper text: "When off, screenshots and screen recording are blocked, and app previews are hidden in the app switcher."
- Turning screenshot permission on needs no confirmation. Turning it off may show one short confirmation: "Block screenshots? You won't be able to capture this app."
- Never expose "FLAG_SECURE", "window flag", or "security flag" in visible UI. Describe only the user-facing effect.
- Check existing Java bridge, storage integration, lifecycle behavior, and native tests before implementing. Do not assume a bridge exists merely because this document specifies its desired contract.

## 3. Camera, media, location, and contacts permissions

### General rules

- Never request permissions at app launch or during onboarding.
- Request a permission only when the user reaches the feature that needs it.
- Before the system prompt, show one short in-app explanation describing the benefit.
- If granted, continue to the requested feature.
- If denied once, show an inline row with a Retry action. Do not immediately prompt again.
- If permanently denied (including "don't ask again"), show an inline row with an "Open settings" action that opens the app's system settings page.
- Never loop a system permission dialog. Never request the same permission more than twice without a new user action.
- Settings → Privacy has one row per permission, showing the honest current state ("Allowed" / "Not allowed") and one appropriate action ("Manage in system settings" or "Request again").

### Camera

- Request only for KYC document capture, profile photos, or scan features.
- Explanation: "Camera access is needed to scan your document."
- If the camera is unavailable at OS/device level, show "Camera unavailable" and a Close action.

### Storage and media

- On Android 13+, use the Android Photo Picker when the feature only needs user-selected images.
- Do not request `READ_EXTERNAL_STORAGE` on Android 13+ for user-selected images.
- Explanation: "Allow access to save and attach files."

### Location

- Request only when a feature actually uses location.
- Offer "While using the app" and "Only this time".
- Never request background location unless the product explicitly needs it and explains why.
- Explanation: "Location is used to show nearby content."

### Contacts

- Request only when importing or inviting contacts.
- Explanation: "Contacts access is used to find people you know."

## 4. Accessibility

- Every interactive element has an accessible name/content description.
- Icon-only controls have explicit labels, such as "Back", "Close", or "Menu".
- Informative images have meaningful alt text. Decorative images have empty alt text so assistive technology skips them.
- Minimum interactive target is 48dp on native controls or an equivalent accessible target in the WebView. Add padding around small icons rather than enlarging the icon artwork.
- Never rely on color alone to convey state. Pair color with text, icon, shape, or another non-color signal.
- Body text contrast is at least 4.5:1; large text contrast is at least 3:1.
- Focus order follows the visual and reading order.
- Keyboard and switch access can reach every action.
- Do not disable text scaling. Support system font size up to 200%.
- Announce loading state to screen readers with a concise accessible status such as "Loading content".
- Respect the system "Remove animations" setting; use instant transitions when animations are disabled.
- Associate field validation messages with the field they describe, not distant page-level text.
- Test screen reader names, focus order, text scaling, contrast, keyboard access, and touch targets for each changed screen.

## 5. App lifecycle and sensitive state

- On app background, apply screenshot protection when the user's preference requires it.
- On app resume, if the user has been away longer than the product's session timeout, require the existing biometric/device-credential re-authentication flow before exposing sensitive screens.
- Do not invent a new authentication UI or store biometric data.
- Preserve form input across background/resume. Do not discard typed data.
- Returning from a permission settings page must not restart the app or lose the user's place.
- Notification deep links must work on cold start, warm start, and foreground delivery, resolving to the same target screen.
- Inspect existing lifecycle and navigation handlers before changing them. Avoid duplicate listeners and race conditions.

## 6. First-run and onboarding

- Onboarding is at most three short screens.
- Each screen has one idea, one illustration or icon, and one short line. No paragraphs.
- Final onboarding primary action is "Get started".
- After onboarding, route to Create Account or Sign In. Do not show Home before an account exists.
- Do not request notification, location, or camera permission during onboarding. Request each only when the relevant feature is used.
- Do not show a welcome hero animation. Do not delay the first useful action with decorative motion.

## 7. Screen implementation and verification checklist

Before shipping a screen or platform integration:

1. Confirm the current Java + Capacitor + React/TypeScript + XML architecture and inspect the relevant plugin, bridge, route, storage, and resource code.
2. Read `ANDROID_TOKENS.md`, `ANDROID_UX_RULES.md`, `MICROCOPY_RULES.md`, this file, and the screen-specific requirements.
3. Keep system notification delivery separate from the in-app notification store.
4. Verify every notification target is a real route and cold/warm/foreground deep links work.
5. Verify notification permission is requested only after the user's category opt-in.
6. Verify sensitive screens cannot be made screenshot-accessible by the general setting.
7. Verify denied permissions have a non-looping recovery path through system settings.
8. Audit every visible string against `MICROCOPY_RULES.md` and the notification copy rules.
9. Test offline cached-content behavior, automatic recovery, retry, and slow-network states.
10. Test screen reader, keyboard/switch navigation, contrast, touch targets, and 200% text scaling.
11. Verify lifecycle handling preserves forms and does not expose sensitive screens before required re-authentication.
12. Run relevant tests/builds and report checks not run. Never claim an unverified bridge, plugin, permission, or native behavior is implemented.

## Precedence

Follow the repository rule precedence in `AGENTS.md`. For this document's covered areas, use the user's specified order: `ANDROID_TOKENS.md`; screen-specific layout/behavior; `MICROCOPY_RULES.md`; notification rules; screenshot/Recents privacy; permission rules; accessibility; connectivity; motion restraint; and the Capacitor stack over any Compose-oriented sample. If a higher-priority rule conflicts with a lower-priority one, the higher-priority rule wins. If two rules at the same level conflict, report the conflict rather than silently inventing a resolution.


## 8. Notification center screen acceptance details

The following details are mandatory for the current Notification Center screen and supplement the broader rules above:

- The filter row contains exactly **All**, **Mentions**, **Followers**, and **Messages**.
- Notifications are grouped under **Today** and **Earlier**.
- An unread item has a bold title and a visible unread dot. Do not use a full-row fill as the only unread indicator.
- Include a **Mark all as read** action.
- Dismissing an item supports a left-swipe gesture and an accessible **Dismiss notification** control.
- Tapping an item marks it read and opens the exact destination encoded by its verified target data. Never infer the target from title/body copy or route every item to Home.
- Show a skeleton during initial loading.
- On a recoverable load failure, show an inline message and a **Retry** action that repeats the load request.
- When offline, show: **“You're offline. Some content may be out of date.”**
- Empty state: **“You're all caught up.”**
- Signed-out state may show: **“Sign in to view your notifications.”** with a **Sign in** action.
- Loading accessibility announcement: **“Loading notifications”**.
- Retryable load failure copy: **“Couldn't load notifications. Try again.”**
- Keep the notification screen inside the existing React route. Do not add a native notification-center Activity or a second navigation system.
- Do not claim dismissal is persistent unless the existing backend contract supports and confirms it. Local-only dismissal is not equivalent to persisted dismissal.
- Before implementation, verify the actual `AppNotice` fields, notification kind values, read action, and route resolver in source. If exact target routing or persisted dismissal is unsupported, record the gap and request approval for the smallest backend contract change rather than guessing.


## Known gaps

- **Push notification destination routing (planned for v1.1):** Tapping a push notification opens the Notifications screen, not the specific destination screen. The push payload carries the target, but the handler currently dispatches a generic `signal:open-notifications` event. Deep-linking the push payload to a specific screen is planned for v1.1.
