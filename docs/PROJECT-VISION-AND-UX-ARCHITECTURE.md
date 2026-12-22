# Project Signal — Product Vision, Website and UX Architecture

**Status:** Product requirements baseline. This describes current product areas and long-term goals; it does not mean every planned feature is implemented or live.

## 1. Product identity

Project Signal is a Nigeria-first digital community and opportunity platform. It aims to help people describe needs, discover useful information and opportunities, connect around shared interests and skills, find service providers, participate in communities, and access future education, scholarship and practical-skills support programmes.

Never present a planned feature as already available, funded, guaranteed or operational.

## 2. Website purpose: early access

The public website is primarily an **Early Access registration and product-information website**, not the full member application.

### Early-access journey

1. Visitor sees a concise Project Signal overview.
2. Visitor can explore what is offered today and what is being built for the long term.
3. Every page explains its purpose in plain language and labels its status: available, testing, in development, planned or long-term goal.
4. Visitor registers for early access and provides only the information needed for registration and delivery.
5. Registration is stored with clear consent and privacy information.
6. A unique access code is issued or queued for a successfully registered user.
7. The Project Signal team sends the code to the registered contact channel (initially email, if configured).
8. The user redeems the code in the app or designated access flow. Codes must be single-use, expiry-aware, revocable, rate-limited and validated server-side. Store a cryptographic hash, not plaintext.
9. Registration must not be described as guaranteed immediate access. Explain any waitlist, rollout or capacity conditions.

### Website page map

- **Overview:** what Project Signal is, who it is for, current status and early-access registration.
- **Discover:** how people find useful needs, posts, public information and opportunities. Name the page “Discover” only; never use duplicate labels such as “Home / Discover”.
- **Community and Social:** social participation, interest-based communities and Nigeria-first skill/trade communities.
- **Services:** finding providers and provider listings, including trust and review expectations.
- **News and information:** editorial/community information, submissions and review status.
- **Earn and campaigns:** genuine campaign participation and eligibility; never imply guaranteed income.
- **Crypto-related area:** explain only the actual supported scope and risks. Do not promise token value, investment returns or listings.
- **Student opportunities:** explain academic verification, scholarships and practical-skills support as separate pathways; label anything not launched.
- **Our vision / roadmap:** long-term goals with explicit planned/in-development labels.
- **Early Access:** registration, code delivery, rollout expectations, support and privacy information.

The website must be a truthful product guide, not a mock dashboard pretending visitors already have full app access. Never expose private member data, internal admin functions or access codes publicly.

## 3. Navigation and page hierarchy

- Use **Discover** as the page name. Remove combined or redundant labels such as “Home / Discover”.
- Do not show a large persistent “Home / Discover” heading or duplicate breadcrumb that competes with the page itself.
- Discover owns its page title and content. Global navigation must remain compact and must not visually advertise the current page twice.
- **More must be a real, dedicated destination/page with its own route and title.** It must not exist only as a hamburger-menu drawer or overflow list.
- A compact menu control may remain as a navigation utility, but it cannot be the only way to reach More. Do not hide primary destinations in an unexplained menu.
- Keep primary navigation focused. Put secondary destinations on More, grouped by purpose.
- Settings is the home for account preferences, school/institution information, verification settings, legal documents and terms/conditions.
- Do not scatter the same setting across multiple pages.

### Suggested More page groups

- Opportunities: scholarships, student skills support, campaigns and future programmes.
- Platform: services, communities, news and other non-primary product areas.
- Support: Help, contact/support, report a problem and trust/safety information.
- About: product vision, roadmap, policies and version information.

Only show destinations that exist or have a clearly labelled roadmap state. Do not create dead-end links.

### Settings information architecture

- Account and profile
- School and institution details, including student status and approved school information
- Verification and identity status
- Privacy and preferences
- Security and sign-in
- Terms and conditions, privacy notice, community rules and programme-specific agreements
- Support and account controls

School details and all terms/conditions must be reachable from Settings. Sensitive school evidence remains private and is never displayed publicly unless the user explicitly approved a safe public label under the student-verification policy.

## 4. Scholarship and student-support capacity

Authorized programme administrators must be able to set the maximum number of users/recipients a scholarship or funded programme can support.

### Required admin controls

- Set and edit recipient capacity (recipient_limit) for each programme.
- Display capacity, reserved places, approved recipients and remaining places to authorized staff.
- Pause, reopen or close a programme without deleting its history.
- Audit who changed capacity, when, previous value, new value and reason.
- Restrict capacity changes to the proper administrator role with server-side authorization.
- Do not lower capacity below already approved/committed recipients without an explicit reviewed adjustment.
- Prevent concurrent approvals from consuming the same final place.

### Capacity model

Use a transactional reservation/approval operation. The authoritative check and update must happen atomically in the database or trusted server function, not in client-side JavaScript.

Suggested fields:
- recipient_limit — administrator-configured maximum.
- reserved_count — active temporary reservations, derived or transactionally maintained.
- approved_count — approved recipients, derived or transactionally maintained.
- capacity_status — draft, open, paused, full or closed.
- capacity_updated_by, capacity_updated_at, capacity_change_reason — audit metadata.

Remaining places = recipient_limit - reserved_count - approved_count, never below zero. Expired or rejected reservations release a place. The database must enforce the cap under concurrent requests.

Scholarships and practical-skills training grants may have different eligibility, evidence and payment rules. Do not merge their workflows merely because both support students.

## 5. Student Skills Support

See STUDENT-SKILL-SUPPORT-ARCHITECTURE.md. It remains a proposal until database, provider review, safeguarding, finance, admin and student workflows are implemented and tested.

The programme should connect students to vetted practical training providers in skills such as phone repair, plumbing, electrical trades, barbing, hair styling, tailoring, auto mechanics, solar/inverter work, carpentry, welding, painting/tiling, catering and baking.

For participants under 18:
- Verify guardian consent before shortlisting or enrolment.
- No direct sponsor-to-student private messaging.
- No direct cash payouts to minors; pay approved providers against reviewed invoices and milestones.
- Require vetted providers, safe venues, qualified supervision and appropriate protective equipment.
- Keep identity, school evidence, guardian information and financial evidence private.

## 6. Communities and Nigerian context

- Organize communities around specific interests, skills and trades (phone technicians, plumbers, electricians, barbers, hair stylists, tailors, mechanics, solar technicians, caterers, carpenters, welders and painters/tilers).
- Trade-restricted access requires the matching approved occupation, not any unrelated trade verification.
- Visual language should reflect Nigerian people, settings, trades and everyday context. Avoid unrelated American stock imagery or generic foreign visual stereotypes.
- Use local context respectfully and inclusively; do not assume all users live in one city or share one culture.
- Keep operational page copy concise. Put detailed explanations and how-to material in Help/Guide or Settings.

## 7. Visual and interaction design

- Professional, calm, consistent interface with clear hierarchy and readable typography.
- Use established Project Signal design tokens where they exist; do not introduce an unrelated design system without approval.
- Prefer static or restrained motion. Respect reduced-motion preferences. Animation must never be required to understand state or complete a task.
- Use accessible SVG title/description where informative; hide decorative SVGs from assistive technology.
- Provide visible keyboard focus, adequate contrast, accessible labels, semantic headings and useful empty/error/loading states.
- Avoid oversized hero copy, repeated headings, noisy badges, excessive paragraphs and redundant counts.
- Every page must answer: what is this page for, what can the user do here, and what happens next?
- Do not use generic foreign stock assets when a relevant Nigerian visual is expected.

## 8. Truthful feature-state language

Classify every feature as one of:
- **Available:** implemented, deployed where required and verified.
- **Testing / limited access:** implemented but limited to a controlled group or test environment.
- **In development:** actively being built; not generally available.
- **Planned:** approved direction but not implemented.
- **Long-term goal:** aspirational direction, not a delivery commitment.

Never show a live Apply, Sponsor, Claim, Pay or Join action for a programme that is only a proposal. Never imply funding, eligibility or approval is guaranteed.

## 9. Mandatory design decision protocol for every AI agent

If an AI agent does not know how a page, component, navigation flow, visual treatment, interaction or responsive behavior should work, **it must ask the product owner before making that design decision**.

- Do not silently guess, invent a layout, rename a destination or remove a feature.
- Ask one concise, specific question describing the unresolved choice and its consequences.
- If the decision is already defined here, follow it without asking the user to repeat it.
- If an implementation detail is low-impact and does not alter product behavior or visual direction, follow the existing design system and document the assumption.
- Record newly approved design decisions in this document or a linked decision record in the same change that implements them.
- If feature status is unclear, inspect repository and deployment evidence; never guess or claim it is live.

## 10. Definition of done

1. Inspect existing implementation, route and data model.
2. Confirm the requirement in this document and linked architecture docs.
3. Ask the product owner if a meaningful design/product decision is unspecified.
4. Implement the complete journey, including loading, empty, error, permission and mobile states.
5. Add/update tests and accessibility checks.
6. Validate migrations/backend changes without applying production changes unless explicitly authorized.
7. Run relevant CI and report exact outcomes.
8. Update docs and feature-state labels.
9. State what is implemented, documented, blocked and not deployed.

## Related architecture

- STUDENT-SKILL-SUPPORT-ARCHITECTURE.md
- AI-AGENT-HANDOFF.md
- STUDENT-REGISTRATION.md
- BACKEND-DEPLOYMENT.md
