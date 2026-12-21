# Project Signal v0.6.3 — product workflow milestone

## Product workflows added
- Services: submit listings for review, browse approved listings, privately message providers, track inquiry status, and submit an eligible review after the requester marks a completed interaction. Reviews require separate moderation before publication.
- Communities: browse published communities, read rules, join, post as an active member, create drafts as assigned staff, and report or block content/accounts.
- News: submit stories privately with optional HTTPS source links, editor queue and reasoned decisions, public publication only after approval, corrections and retractions with stored revision history.
- Earn: create campaign drafts, require finance reconciliation of the full budget, require independent campaign approval, cap applications under a row lock, review evidence, issue ledger credits only after approval, support one appeal per eligible decision, and handle manual payouts with balance/destination checks and a payment reference.
- Crypto Earn: staff-curated HTTPS campaign links with domain/risk notes, expiry, a second staff member required to publish, and pause/retire controls. No wallet, custody, crypto balance or withdrawal path.
- Product reporting now accepts reports against the new public-safe service/community/news/campaign/crypto feeds and routes them through the existing idempotent moderation-case workflow.

## Security work
- Added `supabase/migrations/20261018221344_product_domains.sql` with RLS on every new base table, no direct browser write grants, owner/participant-only read policies, narrow feed views, role-gated service-only RPCs and audit events.
- Added role checks and self-review prevention for editorial, service-review, campaign, appeal and payout decisions.
- Added rate limits for service inquiry/message actions and report submission remains idempotent.
- Earn applications and payouts require a server-recorded adult-verification timestamp. A client checkbox cannot unlock the flow. A trusted age-verification integration is still required.
- Payout requests require a verified payout destination reference; bank details are not exposed in staff queues. Destination onboarding remains an operational integration.
- Added product-domain pgTAP tests and extended static checks.

## Known boundaries
- This is source code only. No migration was applied to a hosted project and no Edge Function was deployed in this milestone.
- Funding confirmation is a staff reconciliation step; no sponsor payment gateway is wired in this package.
- Payout destination verification and adult verification need approved external/operational processes.
- Some content submission + audit pairs still use separate service-role requests rather than one database transaction; those paths should be moved into atomic RPCs before public launch.
- Figma SVGs remain import references. Direct Figma canvas editing was unavailable through the current connected route.
