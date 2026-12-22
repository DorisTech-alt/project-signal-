# NEEDS, PROPOSALS, AND CONTACT CONSENT RULES

## Scope
Creating a need, reviewing before submission, submission confirmation, exploring results, proposal details, interest selection, and contact consent.

## Create a need
- Step 1: what do you need (title, short description, category).
- Step 2: details (budget range if the product uses it, timeline, location if relevant).
- Step 3: review before submission. Show a summary of everything entered with an "Edit" action per section and one "Publish need" button.
- Auto-save drafts. If the user leaves mid-flow, resume where they stopped.
- Do not require account creation before starting the need if the product allows guests. If it does not, require sign-in first and say so in one line.

## Submission confirmation
- After publishing: one short confirmation screen or toast: "Your need is live." with a "View need" action.
- Do not show a celebratory animation.
- If the need requires review before going live: "Your need is under review." with no countdown and no "usually takes X hours" unless the backend provides a real estimate.

## Explore results (needs / providers)
- List of matching results. Each row: provider or proposal summary, relevant match info, and one action.
- Filters at the top: category, location, budget, rating (only filters the backend supports).
- Sort: "Best match" default if the backend provides a match score, otherwise "Newest".
- Result count in short form ("12 results"), not "12.0 results".
- Tapping a result opens the detail screen. Tapping the action button performs the action without navigating.

## Proposal details
- Header: provider name, avatar, and one-line summary.
- Body: proposal text, price or range, estimated timeline, and any attached files or images.
- Action: "Express interest" or "Contact provider" depending on the product's flow.
- Do not show internal provider IDs or match scores in visible text.

## Interest selection
- When a need has multiple proposals, the need owner can select one or more to contact.
- Selection is explicit: a checkbox or "Select" button per proposal.
- After selection: "Contact selected providers" or similar. This triggers the contact consent step.
- Confirmation: "Contact 2 providers? They'll see your need details and contact information." with "Contact" and "Cancel".

## Contact consent (critical)
- Contact information is shared only after explicit consent on both sides if the product requires it.
- Requester side: before sharing contact info, show exactly what will be shared (name, email or phone, need details) and require a tap on "Share my contact info".
- Provider side: provider receives a contact request and must accept before their contact info is shown to the requester.
- If the product uses email relay or in-app messaging instead of raw contact sharing, use that. Do not expose raw emails or phone numbers in the UI if the backend supports relay.
- Consent is per-need, not global. Do not remember consent across needs.
- Withdrawing consent: the user can stop further contact from the proposal or need screen with a "Stop sharing contact" action.
- Never share contact info through notifications. Notification body says "A provider accepted your contact request" and deep-links to the need.

## Proposal statuses
Use the backend's status vocabulary. Typical states:
- Submitted
- Viewed
- Interested (requester expressed interest)
- Contact requested
- Contact accepted
- Contact declined
- Closed / Need fulfilled
Each status has one short label and no countdown. Do not invent states the backend does not support.

## Copy rules
- Never show: "Proposal submitted successfully", "Contact request pending approval", "Match score 87%", "Lead created".
- Use: "Proposal sent", "Waiting for the provider to accept", "Contact shared", "Provider declined your request".
- Button labels: "Send proposal", "Express interest", "Share contact", "Accept contact", "Decline".

## States
- Loading: skeleton rows on explore and proposal details.
- Empty (no proposals yet): "No proposals yet. Providers will see your need." No action needed unless the product allows inviting providers.
- Empty (no needs): "You haven't posted a need yet." with one action "Post a need".
- Error: inline card with Retry. Do not block the whole screen.
- Offline: inline banner. Drafts still editable. Submissions disabled with inline note "You're offline. Publish when you're back."
