# SERVICES MARKETPLACE RULES

## Scope
Service discovery, listing details, provider profiles, listing creation/editing/withdrawal, inquiries, customer reviews, and provider replies. Applies to ProductWorkspace.tsx and related service screens.

## Service discovery
- Grid or list of service listings. One card per listing: cover image (or placeholder), title (max 2 lines), price or "From [price]", provider name, rating if the product shows ratings.
- Filters: category, price range, location, rating, availability (only filters the backend supports).
- Sort: "Recommended" only if the backend computes it, otherwise "Newest" or "Price: low to high".
- Do not show fake "Sponsored" labels or fake popularity counts.
- Card tap opens listing details. Any button on the card performs its action without navigating.

## Listing details
- Header: cover image (or image carousel if multiple; max 5 images, with a dot indicator, no autoplay).
- Title, price, provider summary (name, avatar, rating, response time if the backend provides it).
- Description: expandable if longer than ~6 lines, with "Read more".
- Availability, location, delivery or service radius if applicable.
- Primary action: "Contact provider" or "Request service" depending on the flow. Secondary: "Save" (bookmark).
- Reviews section at the bottom: average rating, review count in short form, list of reviews with author, rating, relative time, and text. "See all reviews" if more than 3.
- Do not show provider's raw contact info on the listing unless the product explicitly allows it. Use the inquiry flow instead.

## Provider profile
- Header: avatar, name, one-line bio, rating summary, response rate if the backend provides it.
- Tabs: Services, Reviews, About.
- Services tab: same listing card as discovery, filtered to this provider.
- About tab: bio, joined date, service categories. No paragraphs longer than 3 lines; collapse behind "Read more".
- Primary action: "Message provider" (opens inquiry flow).
- Do not show provider's private contact info unless consent flow in NEEDS_PROPOSALS_CONTACT_RULES.md applies.

## Listing creation and editing (provider side)
- Step 1: category and title.
- Step 2: description, price, and pricing model (fixed, range, hourly — only models the backend supports).
- Step 3: media upload (cover image required, additional images optional).
- Step 4: availability, location, and terms.
- Step 5: review and publish.
- Drafts auto-save.
- Required fields marked inline, not with a legend at the top.
- Validation errors appear inline next to the field. Never in a toast.
- Publish confirmation: "Your service is live." with "View service".
- Editing an existing listing: same steps, pre-filled. Saving changes re-runs validation on every step, not just the changed one.

## Listing withdrawal
- Withdraw is a secondary action in the listing's overflow menu.
- Confirmation: "Withdraw this service? It will no longer be visible to customers." with "Withdraw" (destructive) and "Cancel".
- After withdrawal: listing moves to "Withdrawn" state in the provider's workspace. A "Republish" action is available there.
- Do not delete reviews when a listing is withdrawn. They stay attached to the provider's profile.

## Inquiry flow
- Tapping "Contact provider" or "Request service" opens an inquiry sheet (bottom sheet on mobile), not a new full screen.
- Sheet contents: listing summary (one line + thumbnail), message composer, and "Send inquiry" primary action.
- Do not require the user to fill a long form. One message field is enough for the first inquiry.
- On send: sheet closes, confirmation toast "Inquiry sent" (one line), and the inquiry appears in the user's Inquiries tab and provider's Incoming tab.
- If the product requires requester contact consent before sending, integrate with NEEDS_PROPOSALS_CONTACT_RULES.md consent step.

## Inquiries inbox (both sides)
- List: one row per inquiry with other party's name + avatar, one-line preview of the last message, relative time, and unread badge.
- Unread: bold name + bold preview. Read: normal weight.
- Tap opens the inquiry thread. Same thread rules as MESSAGING_RULES.md, with one difference: the thread header shows the listing title as a subtitle.
- Empty (requester): "No inquiries yet." with no action.
- Empty (provider): "No inquiries yet. Make sure your services are live."
- Do not show "You have 0 inquiries" or any zero-count text.

## Reviews and replies
- Only customers who completed a service can leave a review if the product enforces that. Do not show a review button to ineligible users.
- Review submission: rating (1–5, mandatory) + text (optional or required per product rules) + submit.
- Review display: author avatar, name, rating stars, relative time, review text. Provider reply appears indented below the review with "Provider replied" label.
- Provider reply: one reply per review. "Reply" action on provider's own review view. Reply text field + "Post reply".
- Editing or deleting a review: allowed within a window if the product supports it. Do not allow editing after the provider has replied unless the product explicitly allows it.
- Do not show review IDs or moderation flags in visible text.

## Copy rules
- Never show: "Listing created successfully", "Inquiry submitted successfully", "Review posted successfully", "Service published to marketplace", "Provider response rate 98.3%".
- Use: "Service published", "Inquiry sent", "Review posted", "Response rate 98%" (one decimal max, or whole number).
- Button labels: "Publish service", "Save draft", "Send inquiry", "Post reply", "Withdraw service".

## States
- Loading: skeleton cards on discovery, skeleton rows on inquiries.
- Empty (discovery, no results): "No services match your filters." with a "Clear filters" action.
- Empty (provider workspace): "You haven't listed a service yet." with "Create service".
- Error: inline retry card. Do not replace the entire screen.
- Offline: inline banner. Discovery shows cached results. Inquiry and publishing actions disabled with inline note.
