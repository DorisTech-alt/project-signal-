# FEED RULES

Applies to Home, Discover, Community, and Profile.

## Post card anatomy
- Header row: avatar, display name, handle, relative time, and overflow menu (…) with Report, Mute, Copy link.
- Body: text (max ~8 lines shown; "See more" expands), optional media.
- Media: single image is full-width with rounded corners; multiple images use a 2x2 grid or horizontal scroll, with a "+3" overlay on the last tile. Never autoplay video; show a thumbnail with a play icon.
- Action row: Like, Reply, Share, and Bookmark (if the product supports it). Icons are outline when inactive, filled + primary tint when active. Counts appear next to the icon only when > 0. Never show "0 likes".
- No card shadow. Separate posts with a 1dp divider or 8dp gap, not both.

## Like
- Tap toggles immediately (optimistic). No loading spinner on the heart.
- Count updates optimistically. On server failure, revert both icon and count and show inline "Couldn't like. Try again." under the post.
- Long-press on Like shows "Liked by [name] and others" if the product supports reaction lists. Do not open a dialog.

## Reply
- Tapping Reply opens a bottom sheet, not a new screen.
- Sheet shows: original post (compact, one line of text + author), reply composer, "Reply" button disabled when empty.
- On send: sheet closes, reply appears under the original post if the thread is open, or increments the reply count if not.
- Reply count is tappable and opens the thread screen.
- Thread screen: original post at top, replies below, composer pinned at bottom. Same composer rules as MESSAGING_RULES.md.

## Share and bookmark
- Tapping Share opens the Android system share sheet through the existing Capacitor Share plugin. Do not build a custom share sheet.
- Include post text, link to the post, and post media if present.
- "Copy link" is a separate overflow item. On copy, show a short toast "Link copied".
- Bookmark, if present: toggle state, no count shown. No animation beyond icon fill change.

## Video and media
- Autoplay is OFF by default. Tapping plays inline.
- Muted by default. Unmute is a visible control, not a hidden gesture.
- A video that cannot load shows a static thumbnail with a play icon and inline "Couldn't load video" on tap.
- Do not autoplay when battery saver is on or system "Remove animations" is enabled.

## Feed states
- Loading: skeleton cards (avatar circle, two text bars, action row), not a full-screen spinner.
- Empty Home: "Nothing here yet." with one action ("Discover" or "Find people").
- Empty Discover: "No posts to show." with a "Refresh" action.
- Error: inline card at the top: "Couldn't load posts. Try again." with Retry. Do not replace the whole feed with an error screen.
- Offline: inline banner at top; cached posts remain visible and scrollable. Like/Reply/Share are disabled with a single inline note on tap: "You're offline."
- End of feed: "You're all caught up." Do not show a spinner at the end.

## Pagination
- Infinite scroll with a sentinel. Load next page when 3 cards from bottom.
- Failed page load: keep loaded posts and show inline "Couldn't load more. Try again." at the bottom. Do not scroll to top.
- Pull-to-refresh is allowed. While refreshing, show the platform refresh indicator only. No text or timer.

## Copy and formatting
- Never show "Loading feed…", "Refreshing in 10s", "Fetching posts", "Post created successfully", or "Liked successfully".
- Never show raw counts above 1 decimal place (12.4k, not 12400).
- Time format: "Just now", "2m", "1h", "Yesterday", "12 Mar", then "12 Mar 2025" after a year.
