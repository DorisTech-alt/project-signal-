# Typography System

Project Signal typography guidance. This document is the source of truth for new UI work; it does not by itself change application CSS.

## Font stack

- Display/headings and body: `Manrope, ui-sans-serif, system-ui, sans-serif`.
- Mono: `ui-monospace, SFMono-Regular, Menlo, Consolas, monospace` for code, tabular data, and technical labels.
- Do not use Inter or Roboto.
- Keep the interface to no more than two font families: Manrope plus the monospace stack. Use weight, size, and spacing—not a second display face—to distinguish headings from body copy.
- Existing CSS currently contains DM Sans for the root/body stack and Manrope for selected headings/brand text. For new or revised UI, converge on the Manrope stack above rather than adding another font. Do not claim the existing app has been migrated until the CSS is updated and verified.

## Type scale

| Role | Size (px) | Weight | Line height | Tracking |
|---|---:|---:|---:|---:|
| Display | 48–56 | 600–700 | 1.1 | -0.02em |
| H1 | 32–36 | 600 | 1.2 | -0.01em |
| H2 | 24–28 | 600 | 1.3 | 0 |
| H3 | 20–22 | 500 | 1.4 | 0 |
| Body | 15–16 | 400 | 1.6 | 0 |
| Caption | 12–13 | 400 | 1.4 | 0.01em |

## Rules

- Headlines use strong weights and tight tracking.
- Body copy uses a comfortable 1.6 line height for readability.
- Never use more than two type families in one interface.
- Create hierarchy primarily with font size and weight, not color or decorative boxes.
- Keep long-form text readable and scale large headings down responsively on narrow screens.
- Use monospace only where fixed-width alignment or technical distinction improves comprehension.
