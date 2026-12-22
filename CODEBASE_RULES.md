# Codebase Conformance Rules

These rules apply before generating, modifying, or reviewing any Project Signal UI code.

## Stack detection

Inspect the current repository and confirm the stack before writing UI code. Re-check the relevant manifests and source files rather than relying on memory.

Current repository baseline (verified from `package.json`, `src/`, and `src/styles.css`):

- **Framework:** React 18.3.1 with TypeScript.
- **Build tooling:** Vite 6; Deno tasks are exposed through `package.json`.
- **Styling:** Plain CSS in `src/styles.css`, with additional CSS files under `src/styles/`. No Tailwind, CSS Modules, or styled-components detected in the inspected app entry.
- **Component library:** No general-purpose component library detected. Use existing project components and native HTML elements.
- **Icons:** `lucide-react` is an existing dependency; reuse it where appropriate.
- **Design tokens:** CSS custom properties are defined in `:root` at the top of `src/styles.css`. Reuse existing variables such as `--ink`, `--muted`, `--teal`, `--teal-dark`, `--teal-soft`, `--navy`, `--bg`, `--surface`, `--border`, and `--radius`.
- **Typography reference:** Read `TYPOGRAPHY.md` before implementing UI typography.

This is a baseline, not a substitute for inspection. If the repository changes, update this section to match the actual files and dependencies.

## Output rules

1. Generate code in the same framework and styling system already in use.
2. Reuse existing design tokens. Do not hardcode new hex colors or arbitrary spacing values when an existing token or spacing convention applies.
3. Do not introduce a CSS framework, component library, or dependency without an explicit requirement and a documented reason.
4. If no component-library primitive exists, use semantic native elements styled with the project's CSS approach.
5. Follow `TYPOGRAPHY.md`. Do not use Inter or Roboto.
6. Prefer existing components and patterns over parallel implementations. Keep changes focused and consistent with the current architecture.
7. Preserve responsive behavior, keyboard access, semantic HTML, and visible focus indicators.

## Component state requirements

Every interactive component must deliberately handle the states relevant to its behavior:

- **Default:** clear baseline presentation and affordance.
- **Hover:** provide a pointer-hover treatment where hover is supported; do not make hover the only indication of interactivity.
- **Focus:** provide a visible keyboard focus state, preferably using the existing `:focus-visible` pattern.
- **Disabled:** use native disabled semantics where applicable and communicate unavailable actions.
- **Loading:** show progress and prevent duplicate submission while asynchronous work is pending.
- **Error:** present a clear, accessible error message and preserve user input where practical.

Not every state applies to every component. For example, static text does not need loading or disabled states. Do not add fake loading/error states to purely presentational elements; apply the requirements to controls and async workflows where those states can occur.

## Before submitting UI changes

- Confirm the framework, styling approach, component-library status, and token file/path.
- Check typography against `TYPOGRAPHY.md`.
- Verify responsive layouts and keyboard focus.
- Exercise relevant default, hover, focus, disabled, loading, and error states.
- Run the repository's relevant typecheck, tests, and build tasks when available; report any checks not run.
