# Project Signal Architecture Decision Record

**Record:** ADR-001  
**Version:** 0.6  
**State:** Working direction for an Android app plus separate public download website  
**Date:** 13 October 2026

## Decisions

| Layer | Working decision | Boundary / outstanding work |
| --- | --- | --- |
| Android app | React + TypeScript bundled by Vite and packaged with Capacitor 8 Android runtime | Installable APK/AAB; current UI remains web-rendered inside a native Android shell, not Kotlin/Compose. Full agreed feature set still needs implementation. |
| Public website | Separate static HTML/CSS/JS in `website/` | Explain features and direct users to official distribution. Links remain disabled until verified release URLs exist. |
| Backend | Supabase Auth, PostgreSQL/RLS and TypeScript Edge Functions (Deno) | No hosted project is linked; migration/function tests and policies must be run against staging. |
| Database | Supabase PostgreSQL | Existing migrations are an internal implementation draft, not a production certification. |
| Native build | Capacitor 8; Node.js 22+ and Android Studio/SDK required | Native Android project and APK must be generated/tested on a workstation with the toolchain. |
| Storage | Not configured | Define upload needs, retention and file scanning before enabling media storage. |
| Distribution | Google Play AAB and direct signed APK, from the same release source | Needs signing custody, privacy declarations, store account/listing, website domain/hosting and release QA. |

## Product scope that supersedes the old prototype framing

1. Service marketplace: browse providers, service categories, profiles, ratings/reviews, messaging/negotiation and report/block controls.
2. Professional communities: moderated category communities and useful professional profiles.
3. Reviewed news: user-submitted reports with media/details; editorial review, correction and retraction; user follows selected news channels.
4. Earn: paid surveys and developer-funded app/website/game testing campaigns; transparent eligibility, instructions, submission evidence, review and cash reward records. The campaign must be funded/approved before participants are accepted.
5. Crypto Earn: team-curated official PAX_i/Project Signal campaign links only. No user-posted crypto links, no wallet, custody, crypto balance, token ledger, or crypto withdrawal. External campaigns are not guaranteed rewards.

## Security and trust rules

- Browser/mobile client only holds public Supabase client settings; no service-role or secret key in the app.
- RLS stays enabled on exposed tables; mutations with elevated risk go through authenticated Edge Functions and audited RPCs.
- No self-signup role escalation. Role separation: editor, moderator, support, finance, admin and super admin, with least privilege.
- Provider ratings should be tied to validated/completed interactions where practical; never fabricate ratings or verification badges.
- News decisions require an audit trail and a correction/retraction route.
- Cash payouts stay separate from crypto campaign links, use manual review and dual approval for risky or exceptional transactions, and maintain an auditable ledger.
- No custody of crypto, private keys, seed phrases, escrow, pooled funds or exchange-like functionality.
- Privacy requests require actual export/deletion fulfilment; request intake alone is not completion.

## Release blockers

No live Supabase project, operational owner, production region/vendor review, domain, signed APK, Play Store listing, signed release keys, full UI implementation, end-to-end tests, device QA, backup/restore drill or staffed support operation has been verified in this package. Do not call it launch-ready.
