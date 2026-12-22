# MESSAGING RULES

## Message list screen
- One row per conversation: avatar, name, last message preview (one line, truncated with ellipsis), time (relative: "Just now", "2m", "Yesterday"), unread count badge (number, not dot, when count > 1).
- Unread conversations: bold name + bold preview. Read: normal weight.
- Sort by most recent activity. Do not re-sort while the user is scrolling.
- Tap a conversation opens the thread. Swipe reveals "Mute" and "Delete".
- Search at top: searches by name and message text.
- Empty state: "No messages yet." with one action: "Start a conversation".
- Loading: skeleton rows, not a spinner.

## Thread screen
- Top bar: back arrow, avatar, name, and one overflow menu (View profile, Mute, Block, Report).
- Messages grouped by day with a short date header ("Today", "Yesterday", "12 Mar").
- Own messages: right-aligned, primary-tinted bubble. Other: left-aligned, surface bubble.
- Bubble max width ~75% of screen. Long messages wrap; never scroll horizontally inside a bubble.
- Consecutive messages from the same sender: no repeated avatar, tighter vertical gap.
- Timestamps: show on the first message of a group only. Relative within 24h, absolute date after.
- Read receipts: if the product supports them, show "Seen" under the last own message only. Do not show "Delivered" and "Seen" separately.
- Typing indicator: three dots inside a small bubble at the bottom. Do not show "User is typing…" as text.
- Composer pinned to the bottom, above the keyboard: text field (auto-grows up to 4 lines), attach icon, send button (disabled when empty).
- Sending state: message appears immediately in the thread with reduced opacity. On success, full opacity. On failure, small inline "Not sent" with a Retry tap on the bubble. Never show "Sending…" text. Never block the composer.
- Scroll behavior: open at the latest message. New messages scroll into view only if the user is already at the bottom. If scrolled up, show a small "New message" pill, not an auto-jump.
- Image attachment: thumbnail in the bubble, tap opens full-screen viewer with swipe-to-dismiss. Do not autoplay video in the thread.
- Failed send: keep the text in the composer, keep the bubble with a retry icon. Do not clear the field.

## Copy rules
- Never show "Message sent", "Delivered", or "Fetching messages".
- Never show "Connection lost. Retrying…" with a countdown.
- Offline: inline banner "You're offline. Messages will send when you reconnect." Sent bubbles show a clock icon, not text.

## Capacitor messaging integration
- Use a Capacitor push plugin for incoming message notifications only if push is already in the project. Otherwise use in-app polling through the existing network layer.
- Do not open a websocket per thread. One connection per app session.
- Tapping a message notification opens that exact thread.
- Notification channel "Messages" at HIGH importance, as already defined.
- Do not mirror the full message text in the notification body. Use "New message from jane" + first ~60 characters.

## Message requests and association chats
- Incoming requests from non-followers land in a separate "Requests" tab, not in the main inbox.
- Request row: requester avatar, name, one-line preview, and two actions: "Accept" and "Decline".
- Accepting moves the conversation into the main inbox.
- Declining removes the request. Do not notify the requester.
- Blocking a requester is available in the request row's overflow menu.
- Badge count includes requests only if the product counts them. Do not inflate the count.
- Association chats are group conversations where some members can read but cannot post (per backend permissions).
- Read-only members see the message list normally, but the composer is replaced with an inline note: "You can read this chat but can't post."
- Do not hide the composer entirely. A visible disabled state is clearer than an empty space.
- Moderation actions (mute, remove) appear only for members with the backend-provided permission. Do not show them for read-only members.

## States
- Loading: skeleton rows in inbox and skeleton bubbles in a thread.
- Empty thread: "Say hi." No illustration or onboarding card.
- Offline: preserve visible cached messages and draft text; disable network-dependent actions and use the offline banner above.
- Failed sends remain visible with a retry action. Keep the unsent text available in the composer.
