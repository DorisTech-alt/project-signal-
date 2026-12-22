# Project Signal — AI Agent Handoff

This is the starting point for any AI coding agent, developer or contributor continuing Project Signal. Read this file and the linked product/architecture documents before changing code.

## Repository and active work

- Repository: DorisTech-alt/project-signal-
- Working branch when this handoff was written: fix/project-signal-visual-polish
- Current pull request: https://github.com/DorisTech-alt/project-signal-/pull/2
- PR is open and must not be merged without the product owner's explicit instruction.
- Stack: React + TypeScript, Capacitor Android, Supabase Auth/Postgres, Deno Edge Functions.
- Keep dependency lockfiles stable. Do not casually regenerate package-lock.json.

Branch, PR head SHA and CI status are time-sensitive. Always inspect the live GitHub PR and latest Actions run before continuing.

## Mandatory reading order

1. PROJECT-VISION-AND-UX-ARCHITECTURE.md — approved product and design rules.
2. STUDENT-SKILL-SUPPORT-ARCHITECTURE.md — proposed practical-skills sponsorship.
3. ../START-HERE.md — build and deployment workflow.
4. BACKEND-DEPLOYMENT.md — guarded Supabase deployment.
5. STUDENT-REGISTRATION.md — academic verification and institution catalog.

## User-approved decisions

- The public website is an early-access registration and product-information site. It explains what Project Signal offers now and its long-term goals page by page. Registered early-access users receive unique access codes through the configured contact channel.
- Be truthful about feature status. Do not imply every roadmap item is live or funded.
- Use “Discover” as the page name. Remove duplicate “Home / Discover” naming and visually redundant current-page highlights/headings.
- “More” must be its own page/route, not only a hamburger-menu drawer.
- School/institution information and all terms/conditions belong in Settings.
- Authorized admins must configure the maximum number of scholarship/programme recipients. Capacity must be enforced atomically server-side and audited.
- Keep Communities Nigeria-first and organized by skill/trade. Occupation-specific access requires the matching approved occupation.
- Move long explanations into Help/Guide or Settings; operational pages stay concise.
- Use professional typography, accessible SVGs, restrained motion and reduced-motion support.
- If the intended design or behavior is not clear from approved docs or existing patterns, ask the product owner before deciding. Do not invent a design.

## Known implementation status at handoff

The following work was present on the active branch before this handoff was added; verify source and latest CI before relying on it:
- Account/Profile and Settings separation.
- Communities redesign with Nigeria-local SVG illustration and trade-specific directory.
- Trade-specific community occupation requirements in a new migration.
- Student Skills Support architecture document.

Architecture documentation is not a working feature. Student Skills Support is not live merely because its architecture is checked in. Do not apply migrations or deploy Supabase changes without explicit authorization and the guarded workflow.

## Known unfinished work / verification

- Latest known Android verification run for the previous branch head failed (run #90, ID 51006847228). Inspect job summaries and logs to identify exact failing checks before editing tests.
- Prior run #89 also failed. Do not assume APK build passing means whole CI passed.
- Validate the trade-community migration against actual schema and migration history before deployment.
- Implement and verify the dedicated More page, Settings school/terms placement, public early-access website and access-code journey, and administrator-configurable scholarship capacity as actual features. These are requirements, not confirmed completed work.
- Do not mark these complete until tests and deployment evidence support the claim.

## Safe workflow

1. Read current PR head and default branch before editing.
2. Inspect affected source, tests, migrations and existing data contracts.
3. Follow the design decision protocol in Product Vision.
4. Work on a feature/fix branch; preserve existing PR unless owner directs otherwise.
5. Use small commits with clear messages. Never force-push or overwrite newer remote work.
6. Run focused tests first, then relevant full CI.
7. For Supabase: inspect migration status and schema; use guarded backend update. Never run production reset or manually replay migrations.
8. Report exact commit, PR, test and deployment status. Distinguish pushed, merged, CI-passed and deployed.

## Required completion report

Report files changed and visible behavior; Git branch and commit SHA; PR status; exact CI run and result; whether migrations were only added, validated or deployed; remaining work and any design question requiring the product owner's decision.
