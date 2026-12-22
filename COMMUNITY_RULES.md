# COMMUNITY RULES

## Community list (Discover → Communities)
- Card per community: icon/avatar, name, one-line description, member count ("12.4k members"), and a Join / Joined button.
- Member count uses short form: 1.2k, 12.4k, 1.1M. Never raw "12400".
- Join button states: "Join" (outline) when not a member; "Joined" (filled, muted) when a member; "Requested" (outline, muted) when the community requires approval.
- "Joining…" is never shown as text; the button shows a small spinner inside.
- Tapping Join: optimistic state change. If the server fails, revert and show inline "Couldn't join. Try again." Do not use a toast for failures.
- Tapping a card opens the community screen. Tapping Join does not open it.

## Community screen
- Header: banner image (if present), icon, name, member count, Join/Joined button, and one short description line.
- Tabs below header: Posts, About, Members. Use the project's existing tab component.
- Posts tab: same feed rules as the main feed (see FEED_RULES.md), scoped to this community.
- About tab: rules text, created date, category. No paragraphs longer than 3 lines; collapse long rules behind "Read more".
- Members tab: list of members with avatar + name + role badge (Admin, Moderator) where applicable.
- Private communities: show a lock icon next to the name. The Join button becomes "Request to join". After requesting, the button reads "Requested" and is disabled.

## Joining states
- Approval required: show "Requested" and one line under it: "An admin will review your request." No countdown, no pending spinner.
- Rejected: inline note on the community screen: "Your request wasn't approved." Do not show a dialog. Do not show a re-request button immediately; allow after 24h or remove it.
- Banned: "You can't join this community." Do not reveal the reason beyond what the product defines.

## Leaving a community
- "Leave" is a secondary action in the overflow menu, not a primary button.
- Confirmation: one sentence "Leave [name]? You'll stop seeing its posts." Two buttons: "Leave" (destructive) and "Cancel".
- After leaving: return to the previous screen, not the community screen.

## Copy rules
- Never show "Successfully joined", "Join operation completed", or "Membership status updated".
- Say "Joined [name]" only as a one-line confirmation toast if the product uses toasts; otherwise no confirmation at all.
- Never show member IDs or raw counts above 1 decimal place.

## Backend alignment
The backend supports these membership states: active, muted, left, removed, banned. Occupation-verified communities have separate request states: pending, approved, rejected.
- Do not invent new membership states. Map active → "Joined"; muted → "Muted" with an "Unmute" action; left → "Join" (re-joinable); removed → "Removed" (with an explanation from the backend if provided); banned → "You can't join this community."
- Occupation verification requests use pending/approved/rejected vocabulary directly. Do not add a fourth state.
