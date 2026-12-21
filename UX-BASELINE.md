# Project Signal — UX Prototype v0.1

This package translates the v0.5 operating manual into an early mobile-first interface concept. It is **not** the production app, and it does not claim that Phase 0 is signed off or that Phase 1 research has happened.

## Included
- `prototype/index.html` — interactive local browser prototype. It has no backend, authentication, real data storage, live user records, real provider offers, or actual contact sharing.
- `figma-import/01-home.svg` through `08-moderation-queue.svg` — vector screen designs that can be imported into Figma as a starting canvas. Each SVG uses vector shapes and text elements rather than a flattened screenshot.
- `DESIGN-SYSTEM.md` — design tokens, UX rules, and manual-derived guardrails.

## Open in Figma
1. Open the Project Signal Figma design file created for this project: https://www.figma.com/design/yUT7g7is7vie4wUiZ6c4lZ
2. In Figma, use **File → Place image** or drag the SVGs from `figma-import/` onto the canvas, then arrange each screen as a frame/section. The SVGs are vector-based import references; review text editability after import and rebuild any elements that import as paths.
3. Keep the name as an internal codename until brand/name clearance is complete.

## Run the prototype
Open `prototype/index.html` directly in a modern browser. No install step is required. On Android, extract the package and open the file from a local file viewer/browser; if local-file restrictions interfere, host the folder privately on any static preview host.

## Important prototype constraints
- Demo proposal details are marked illustrative; no current demand figures are displayed.
- Provider view uses an empty state and explains the minimum-five and re-identification suppression rule.
- Need submission, interest choice, contact consent, and moderation actions are local interactions only. No real submission occurs.
- Use this to prepare moderated usability sessions, not to collect personal data from research participants.
- The manual specifies Phase 1 manual validation before committing to full software build. Category, actual community, moderator/backup, support contact, and permissions remain open decisions.

## Tooling note
A new Figma file was created successfully. The Figma design-editing call then returned a Starter-plan MCP tool-call-limit error, so the canvas could not be populated directly in this run. The SVGs and interactive prototype are a practical handoff until Figma editing access is available again.
