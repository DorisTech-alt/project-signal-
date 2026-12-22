# DISCOVER RULES

## Route decision
The current app has an `explore` route and an `ExploreScreen`, but no `discover` route. **Decision: Option A — Discover replaces Explore.** Preserve existing incoming links and notification targets through an explicit compatibility mapping while renaming the user-facing route and updating navigation. Do not create a parallel Discover and Explore destination.

## Layout
- Top: search field (always visible, not behind an icon) and category chips (News, Communities, People, Videos, Topics — only include categories the product actually has).
- Below: mixed content sections. Each section has a title, a "See all" action, and a horizontal row or short vertical list.
- Sections must not all be the same card type. Mix News compact rows (thumbnail, headline, source, relative time); Communities cards (icon, name, member count, Join); People rows (avatar, name, handle, Follow); Posts using FEED_RULES.md.
- News item tap opens the article in an in-app reader (WebView or native reader), not the system browser.
- News reader shows source, headline, byline, relative time, body, and an "Open in browser" overflow action.
- Never autoplay video in a Discover section.
- Do not show a "Trending" section unless the product actually computes trending content. Do not fake it.

## News states
- Loading: section skeleton rows.
- Empty section: hide the section entirely. Do not show an empty section header with no content.
- Error in one section: show inline "Couldn't load news. Try again." inside that section. Other sections remain.
- Offline: show cached news if available; otherwise inline "News is unavailable offline."

## Follow / Join actions
- Use the same optimistic rules as Community and Feed.
- Follow button states: "Follow" (outline), "Following" (filled muted).
- Tapping Follow does not open the profile. Tapping the row opens it.

## Copy rules
- Never show "Fetching news", "Syncing trends", or "Loading recommendations".
- Never use "recommended for you" language that implies personalization unless the product actually personalizes.
- Section loading, empty, error, and offline states are independent. One failed section must not blank successful sections.
- Member and follower counts use compact number formatting with at most one decimal place.
