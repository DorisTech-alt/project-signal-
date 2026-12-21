# Messaging, photos and notifications — 0.6.10

Private chat uses a recipient-approved request. Requesters cannot accept themselves. Up to five new requests are allowed per day; a declined or closed pair cannot be repeatedly recreated. The recipient's account ID is shared directly; no searchable email/phone directory is exposed. Participants can close conversations or block members. Blocking either direction prevents further access and messages. Staff roles alone do not grant private-chat access.

Association chat follows the existing approved professional community and membership rules. Active members can post; muted members can read; banned, removed or departed members cannot access its chat. An engineer association can be created as a community draft by staff and published by an independent reviewer. The application does not falsely claim an association's official endorsement or verify professional licences automatically.

## Limits

| Activity | Limit |
| --- | --- |
| General authenticated API | Token bucket: 120 requests/minute |
| General writes | Token bucket: 30 requests/minute |
| Private/association messages combined | 12/minute and 120/hour, plus database checks |
| New private chat requests | 5/day |
| Chat/news photo reservations | 10/hour and 30/day; unfinished reservations count |
| Prepared chat/news photo | One JPEG/PNG/WebP, up to 2 MB |
| Source photo in the normal UI | Up to 8 MB; resized to a 1,600-pixel longest edge |
| News submissions | 5 per rolling day, enforced in a locked database transaction |
| Community feed posts | Existing 10/hour limit remains |
| Service inquiry replies | Tightened 12/minute API bucket; existing 40/hour database limit |
| Administrator notifications | 10/hour; one recipient per submission |
| Message/inbox pages | 30 records per page |

Token buckets refill gradually, rather than resetting at a clock-hour boundary. The independent database message/news/photo counts protect their rolling windows. KYC upload preparation and completion now also consume dedicated image rate buckets; its existing 4 MB file limit and per-application version cap remain.

Repeated sends with the same client key return the original message. Reusing a key for different content fails. The UI prevents concurrent sends/uploads, retains drafts on errors, and respects rate-limit cooldowns. Message refresh runs every 30 seconds only while the conversation is visible, online and on its latest page. Photos load on demand through short-lived signed links. Older pages replace the rendered page instead of growing an unlimited message list.

## Photos and retention

Chat and news photos use `app-photos`, separate from KYC evidence. Browser table/bucket writes are not granted; the server reserves an opaque upload path. Completion checks size and raster headers, and the database checks ownership, destination and one-message binding. These are not a malware scanner or a complete server-side image decoder. Do not describe them as such.

Unattached photos enter cleanup after one day; attached photos after 90 days. Cleanup waits out two-hour upload tokens, uses bounded batches and retries failures. Account/thread deletion preserves orphan paths in a durable cleanup queue. Message text and review/audit records remain subject to the operator's full retention process. Recipients can save copies; this is not end-to-end encryption.

News images stay private before editorial approval. Staff image review requires MFA. Signed-in readers can load a photo only while the related article is published/corrected and access is not blocked. Retraction removes reader access; approved publication preserves the source link. The previous news approval column/value mismatch is fixed and covered by regression checks.

## Notifications

The new inbox supports administrator-to-user updates, private chat alerts and automatic status notices for news, verification, service listings and withdrawals. Users see and mark only their own notices. Administrator composition requires the admin role and MFA. Notices expire after 90 days through scheduled maintenance. Association messages do not fan out a push to every member; members read them in their group chat. The inbox refreshes when opened or manually refreshed; it is not a continuously connected background web push service.

See BACKEND-DEPLOYMENT.md for activation and optional Firebase setup. Android minimum SDK is 24 (Android 7.0); this is not a claim of compatibility with every handset. An up-to-date Android System WebView is required. FCM needs compatible Google Play services and notification permission on relevant Android versions. Devices without push support retain the in-app inbox. Real-device testing, native compilation and live provider delivery are still required.
