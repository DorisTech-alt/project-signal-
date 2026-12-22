> **HISTORICAL DOCUMENT.** Typography in this file is superseded by `TYPOGRAPHY.md`.
> Manrope is the current typeface. Inter is prohibited.
> Do not use this file for typography decisions.

# Project Signal — UX starter system v0.1

**Internal codename only:** “Project Signal” is not a cleared public brand. This is an early prototype, not a public launch asset.

## Direction
Mobile-first, calm, clear, evidence-first, and private-by-default. Use plain language instead of growth or success hype. Do not show demand counts unless they are server-derived, deduplicated, privacy-safe, and eligible for display. The current empty states are intentional: no real research or demand evidence has been supplied.

## Tokens
- Ink: `#152C3B` — primary text
- Brand teal: `#087F72` — primary action / active state
- Deep navy: `#153849` — staff workspace navigation
- Background: `#F6F8FA`
- Surface: `#FFFFFF`
- Border: `#DCE5E9`
- Muted text: `#607382`
- Teal tint: `#DDF5EF`
- Amber tint: `#FFF4D8` — warnings / pending states
- Red tint: `#FDEBED` — urgent or restricted states
- Base spacing: 4 / 8 / 12 / 16 / 24 / 32 px
- Corner radii: 8 / 10 / 12 / 14 / 16 / 28 px
- Typography: Inter where available; fallback system sans-serif.

## UX rules from manual v0.5
- Adult-only MVP (18+).
- Need content remains private pending moderation; public view uses an approved safe summary and broad area.
- Provider summaries are suppressed below five eligible people and whenever contextual re-identification is possible.
- No contact exposure without separate, proposal-specific opt-in; include recipient, purpose, expiry, revocation, and audit.
- Interest levels are not orders or sales.
- Proposals disclose price, inclusions/exclusions, availability/capacity, cancellation/refund terms, expiry, and exact check scope/date.
- Human moderation remains responsible for final enforcement decisions.
- No payments, wallet, escrow, checkout, or refunds processed by the platform in MVP.
- All metrics and outcomes must be backed by actual evidence; no fabricated users, demand, reviews, or success probabilities.

## Notes
The provider and moderation desktop views are included as role-based concept screens. Demo proposal content is explicitly labelled illustrative. Nothing in this file proves market validation, legal approval, security certification, or launch readiness.

## Typography system

### Font stack
- Display and headings: `Inter, ui-sans-serif, system-ui, sans-serif`.
- Body: `Inter, ui-sans-serif, system-ui, sans-serif`.
- Monospace: `ui-monospace, SFMono-Regular, Menlo, Consolas, monospace` for code, tabular data, and compact technical labels.
- Use no more than two font families in a given interface: the shared sans-serif family and the monospace family. Do not introduce a separate display face.

### Type scale

| Role | Size | Weight | Line height | Tracking |
|---|---:|---:|---:|---:|
| Display | 48–56 px | 600–700 | 1.1 | -0.02em |
| H1 | 32–36 px | 600 | 1.2 | -0.01em |
| H2 | 24–28 px | 600 | 1.3 | 0 |
| H3 | 20–22 px | 500 | 1.4 | 0 |
| Body | 15–16 px | 400 | 1.6 | 0 |
| Caption | 12–13 px | 400 | 1.4 | 0.01em |

### Usage rules
- Headlines use strong weights and tight tracking; keep hierarchy clear and consistent.
- Body copy uses a comfortable 1.6 line height for readability.
- Establish hierarchy primarily through type size and weight, not color or decorative boxes.
- Use monospace only where fixed-width alignment or technical distinction improves comprehension.
- Preserve readable sizing and line lengths on narrow mobile screens; scale display and heading sizes down responsively when needed.

