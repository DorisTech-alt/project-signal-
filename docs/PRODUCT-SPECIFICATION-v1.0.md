# Project Signal - Product Specification v1.0

**Date:** 13 October 2026  
**Status:** Agreed product direction; implementation in progress  
**Distribution:** Android APK + Google Play listing (AAB submission) + separate public website

## 1. Product promise

Project Signal is a Nigeria-first opportunity and information platform intended to help people discover trusted local service providers, participate in professional communities, follow reviewed news, and find transparent, verified earning campaigns. The product should work reliably on affordable Android phones and constrained data plans. Expansion outside Nigeria comes after the operating model works safely at home.

The product must not imply that every provider is verified, every story is true merely because it was submitted, or every external airdrop will produce a reward. Verification and editorial status must be visible and explainable.

## 2. Distribution

### Android app

The primary product is an installable Android app built and distributed as:

- A signed APK for direct download from the official Project Signal website.
- An Android App Bundle (AAB) submitted to Google Play.
- A versioned release with a visible version number, release notes, minimum supported Android version, permission disclosures, privacy policy, and a verified SHA-256 checksum for direct APK downloads.

This codebase uses React + TypeScript inside a Capacitor Android runtime. It generates an actual installable Android package but the screens render from bundled web assets. It is not a PWA distribution model and is not a fully native Kotlin/Compose rewrite.

### Public website

The separate website is a public explanation and distribution portal, not the app itself. It should include app purpose, feature descriptions, screenshots, privacy and safety notes, support/reporting contact, current version, release notes, Android requirements, installation instructions, direct APK download, checksum, and Google Play link when published. Download/store controls remain inactive until a verified release artifact and official link exist.

## 3. Primary user groups

- **Residents and customers:** discover providers, compare offers, communicate safely and report problems.
- **Service providers:** create and maintain profiles, list services, respond to inquiries, and build reputation through eligible validated interactions.
- **Community members:** participate in professional groups under published rules.
- **News contributors and readers:** submit news for review and follow selected channels.
- **Earn participants:** discover paid surveys and funded app/website/game testing tasks, submit evidence, see review status, and track approved cash rewards.
- **Campaign sponsors:** propose testing campaigns and fund them before recruitment.
- **Project Signal operations team:** handle moderation, editorial decisions, support, campaign funding and approvals, payout review, audit, and platform configuration using separated permissions.

## 4. Product areas and required behavior

### 4.1 Services marketplace

Core capabilities: category browse/search; area-based discovery with manual location selection; provider profile; service description and indicative pricing; availability/contact preference; validated ratings/reviews; user messaging or safely consented contact exchange; report/block; moderation and provider appeal. Initial categories may include barbers, birthday/event planners, phone repair technicians, electricians, plumbers, caterers, developers and other local services.

Provider onboarding must not create an unearned verification badge. The UI should distinguish self-declared profile details, documents reviewed by staff, and any independently verified claim. Reviews should be tied to a completed/validated interaction where practical; exceptions require abuse controls and clear labeling.

### 4.2 Professional communities

Communities are organized by profession or useful shared practice. Each has rules, moderators, reporting, block/mute controls and clear membership visibility. Start with a limited, staffed set of communities. Do not ship unmoderated global group chat as the default. Moderation actions and appeals require records and accountable owners.

### 4.3 Reviewed news

Users can submit a proposed news item with a description, time, approximate location and optional images/video. Submissions are private and pending until the editorial team checks provenance, context, sensitive details and risk. Publication should show the review status and timestamp, and avoid exposing a source's identity/location without permission. Readers can follow channels and report a published item. Editors need approve/reject/request-more-information, correction, retraction and audit flows. Corrections must be visibly linked to the original publication rather than silently erasing history.

### 4.4 Earn: surveys and testing tasks

The Earn section lists approved surveys and funded app/website/game testing campaigns. Every campaign needs: sponsor identity/status; sponsor funding confirmation; total budget and participant cap; eligibility; instructions; deadline; evidence requirements; reward amount/currency; review criteria; expected review window; rejection reason and appeal route; payout method and status. A campaign must not start recruiting until the funds and review capacity are confirmed. Do not promise income or present speculative rewards as guaranteed.

Cash rewards use a separate audited cash ledger with explicit states such as `pending_review`, `approved`, `rejected`, `payable`, `paid`, and `disputed`. Manual payout execution is initially acceptable, but each state change must be attributable and reconciled. Risky or exceptional payouts require a second approver. The platform must show fees, thresholds and expected timelines before a request is submitted.

### 4.5 Crypto Earn: curated campaign directory only

This area is a curated feed of official Project Signal/PAX_i campaign announcements and links that the team has checked. It is not a crypto wallet, custody product, crypto balance, token ledger, token withdrawal system, exchange or guarantee of airdrop eligibility. Do not permit unrestricted user-posted crypto links. Store the official source URL, reviewing staff, review date, campaign status, risk note, expiry and correction/retirement history. Warn users never to share seed phrases/private keys or pay an unexpected fee to claim an external reward. External campaign rules and outcomes are controlled by their operators, not Project Signal.

## 5. Account, roles, and permissions

Use least privilege. Proposed roles are ordinary user, provider, campaign sponsor, news editor, moderator, support agent, finance reviewer, finance approver and super admin. Self-registration must never grant staff/finance/admin permissions. Separate editorial decisions, trust-and-safety moderation and finance/payout operations where staffing allows. Super-admin functions should be rare, logged, and protected by strong authentication.

The web/app client contains only public Supabase client settings. Privileged writes must go through authenticated Edge Functions and database RPCs that recheck authorization. RLS stays enabled on exposed tables. Service-role and secret keys must never be placed in browser variables, source files, APK assets, or downloadable website code.

## 6. Information architecture

Primary Android navigation: **Home, Services, Communities, News, Earn, Profile**. Crypto Earn is reached from Earn as a clearly distinct curated campaign directory. Global actions include search, notifications, help, report/block and account settings. The information architecture must remain legible on a small screen; avoid loading large media by default.

## 7. Key workflows

### Provider workflow

Register -> profile details -> choose service categories and service area -> submit evidence only when required -> staff review -> approved/limited/rejected with reason -> publish -> answer inquiries safely -> request review after eligible interaction -> maintain profile -> appeal or report abuse when needed.

### News workflow

Submit -> private pending status -> editorial triage -> fact/context checks -> request details or approve/reject -> editor publishes -> followers notified according to preferences -> readers can report -> editor corrects/retracts when needed -> audit record and public correction note.

### Testing campaign workflow

Sponsor application -> identity/terms review -> campaign scope and test criteria -> budget funding confirmed -> risk/privacy review -> campaign approved and participant cap set -> user applies/qualifies -> task instructions and evidence submitted -> reviewer decision and reason -> appeal where appropriate -> approved reward enters cash ledger -> finance reconciliation/payout -> receipt/status recorded.

### Direct APK workflow

Release owner creates signed APK/AAB -> device and security QA -> calculate SHA-256 -> publish version metadata and changelog -> website release metadata is updated with official file URL, checksum, version and size -> verify download on mobile networks -> rollback/withdraw a bad release if needed. The website must not enable a link based only on a planned version number.

## 8. Security, privacy and safety requirements

- RLS on all exposed Supabase tables, with tests for anonymous, normal-user, provider and staff boundaries.
- JWT and server-side role checks for privileged Edge Functions; input validation, rate limits, idempotency and audit events for sensitive operations.
- Reports, blocking, appeals and clear user-visible decision reasons.
- Private-by-default pending submissions; only explicit reviewed/public-safe views reach public feeds.
- Media uploads disabled until a private storage bucket, file size/type rules, malware scanning/abuse handling and retention plan exist.
- Separate contact consent from account email; never disclose a login email as an implicit contact channel.
- Privacy notice, retention schedule, access/correction/deletion request fulfilment, and incident-response contact/runbook.
- No sensitive data collection without a stated purpose. Collect coarse service area first; exact location is optional and only where necessary.
- App/site must never request crypto seed phrases/private keys, remote-access codes or banking passwords.

## 9. Low-data and low-end Android design

Prefer compact layout, pagination, server-side filtering, small compressed thumbnails, tap-to-load media, no autoplay, and clear empty/loading/error states. Provide text-first news and task descriptions. Avoid expensive animated backgrounds and continuous polling. Cache only safe public static assets where appropriate; do not use PWA install/service-worker functionality as the product distribution path. Respect Android accessibility font size and touch target conventions. Test on at least one low-memory physical phone as well as a newer device.

## 10. Measurement and launch safeguards

Track aggregate operational measures without unnecessary personal profiling: search success, provider response time, report rates, moderation backlog/age, news correction rate, campaign completion, evidence rejection reasons, payout reconciliation errors, crashes, network payload and low-end device performance. Do not optimize for raw engagement at the expense of trust. Staff must have a safe workload limit and a pause switch for new campaigns or content publishing.

## 11. Non-goals for the first release

No crypto wallet/custody; no user-posted crypto promotion feed; no escrow or pooled user funds; no open public unmoderated chat; no guaranteed earnings/airdrops; no arbitrary staff permissions from signup; no release link before the artifact is signed and verified; no claim of provider/news verification without recorded evidence and an accountable review.

## 12. Acceptance criteria for public release

1. The current agreed feature areas are implemented and visibly connected to the backend, not just decorative cards.
2. User roles and transitions are enforced on the server and tested across the API/database boundary.
3. Moderation, editorial correction, report/block, appeal, cash-ledger and payout audit workflows are usable by named, trained operators.
4. Database migration and RLS tests pass on a disposable/staging Supabase project; Edge Functions are deployed and tested with valid and invalid tokens.
5. No secret key exists in the repository, frontend build, APK or website.
6. A signed APK installs, launches, navigates, authenticates and survives offline/poor-network cases as designed on supported test devices.
7. Release signing and recovery custody is documented; APK checksum is verified; upgrade and rollback procedures are tested.
8. Website links are verified; Google Play link is enabled only after listing publication.
9. Privacy, legal operator, vendor/region, support route, moderator coverage, incident response and restore tests are approved.
10. All known limitations are written down and no prototype mode is mistaken for live production behavior.
