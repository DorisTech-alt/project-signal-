# KYC AND STUDENT VERIFICATION RULES

## Scope
Identity verification and student academic verification, both applicant-side and reviewer-side. Covers document capture, upload, review statuses, correction requests, withdrawal, revocation, and private evidence handling.

## Privacy boundary (non-negotiable)
- Verification evidence is private. Never shown on public profile, social feed, or Discover.
- FLAG_SECURE is always applied on document capture, preview, and evidence viewing screens, regardless of the user's screenshot setting.
- Evidence files are not included in share sheets, notifications, or exported data unless the product's privacy policy explicitly requires it.
- Reviewer evidence access is logged. Applicant sees who reviewed only if the product shows reviewer identity.

## Applicant flow: identity verification
- Step 1: choose document type (national ID, passport, driver's license — only types the backend supports).
- Step 2: capture front, then back. Camera overlay with a frame and one capture button. No decorative animation.
- Step 3: capture selfie or liveness step if required.
- Step 4: review and submit. Show a summary of captured documents with a "Retake" action per document and one "Submit" button.
- Progress indicator: "Step 2 of 4" or a linear bar. Both are acceptable; pick one and keep it consistent across identity and student flows.
- Each step: one title, one line of instruction, one primary action.
- Continue button disabled until the current step is valid.
- Back navigation preserves captured documents. Do not re-capture.

## Applicant flow: student verification
- Step 1: select institution (search field, not a long dropdown if the list is large).
- Step 2: enter student ID or upload student ID document.
- Step 3: upload proof of enrollment if required.
- Step 4: review and submit.
- Same progress pattern as identity verification.

## Review statuses (applicant view)
Use the same status vocabulary the backend exposes. Do not invent new states. Typical states:
- Not started: "Verify your identity" with one action "Start".
- In review: "We're reviewing your documents." with no action, no countdown, no progress bar that implies a time estimate.
- Approved: "Verified" badge, with the date verified.
- Needs correction: "We need a clearer photo." with one action "Update documents". Show the reviewer's note in plain language if the backend provides one.
- Rejected: "We couldn't verify your documents." with a single action "Try again" if reapplying is allowed. Do not reveal internal reason codes.
- Expired (if the product expires verifications): "Your verification expired." with "Verify again" action.
- Withdrawn: "You withdrew this verification." with "Start again" if allowed.

## Correction requests
- When a reviewer requests a correction, the applicant sees exactly which document needs to be redone and a short reason.
- Only the flagged document is recaptured. The rest stays submitted.
- Do not require resubmission of the entire application.

## Withdrawal and revocation
- Applicant can withdraw a pending verification: destructive-style action in the verification screen's overflow menu.
- Confirmation: "Withdraw your verification? You'll need to start again if you change your mind."
- After withdrawal: status becomes Withdrawn, documents are kept per the product's retention policy (backend decision, not UI).
- Revocation (if the product can revoke a previously approved verification): show the reason in plain language. Do not show internal codes.

## Reviewer flow (staff only)
- Reviewer queue: list of pending applications with applicant name, submitted time (relative), and document count.
- Review screen: applicant info, documents with zoom, decision actions (Approve, Request correction, Reject) with a mandatory note field for correction and reject.
- Do not allow approve without viewing all documents. Enforce this in UI.
- Reviewer actions are logged (audit trail requirement).
- Reviewer screens require MFA (see AUTH_ACCOUNT_RULES.md).
- Reviewer cannot see other reviewers' pending queues unless assigned.

## Document capture specifics
- Camera must be available. If not, show "Camera unavailable" and no fallback to file upload unless the backend supports it.
- Flash toggle and camera switch are allowed. No filters, no beautification.
- Capture preview: show the photo, "Retake" and "Use this photo" actions.
- File size and format are backend constraints. Show a validation message in plain language: "This photo is too large. Try again." Not "File exceeds 5MB limit".

## Copy rules
- Never show: "KYC failed", "Verification rejected by reviewer", "Document validation error", "Liveness check failed", "OCR mismatch".
- Use: "We couldn't verify your documents", "We need a clearer photo", "That photo didn't match. Try again."
- Never show status codes, reviewer IDs, or internal document type codes.

## States
- Loading (status fetch): skeleton on the verification status screen.
- Empty (no verification started): "Verify your identity" with one action.
- Offline: inline "You're offline. Documents can't be submitted right now." Capture is disabled while offline.
- Upload failure: inline error under the document with Retry. Do not lose the captured photo.
