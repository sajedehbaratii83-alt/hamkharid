# Design System (Phase 1)

Source of truth: the 7 images in `docs/ui-reference/`. Live preview: `/design-system` (non-production only).

## Tokens
| Token | Value | Use |
|---|---|---|
| `brand-700` | `#0A5B42` | Primary buttons, headings, selected state |
| `brand-900` | `#0F493C` | Dark surfaces/banners |
| `brand-100` / `brand-50` | `#ECFCEE` / `#F4FBF5` | Positive/progress surfaces |
| `accent-600` | `#C2500E` | Secondary CTA, orange text — **AA-darkened** |
| `accent-500` | `#F67626` | Decorative fills only (reference orange; white text on it is only ~2.9:1) |
| `accent-50` | `#FBF4EF` | "Waiting" surfaces |
| `cream` | `#FEFBF6` | Page background |
| `ink` / `muted` / `line` | `#1B2B26` / `#5E6F68` / `#E6E2D8` | Text / secondary text / borders |
| `info-100/700`, `danger-50/700` | — | Info and error states |

Radius: `card` 1.25rem, `control` 0.875rem. Shadow: `soft`. Font: **Vazirmatn** via `next/font` (variable `--font-vazirmatn`).

## Rules
1. **RTL by default.** Use logical utilities (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`), never `left/right`.
2. **Numbers are never printed raw.** Use `formatNumber`, `formatToman`, `toPersianDigits` from `src/lib/persian.ts`. Money is an integer toman.
3. **User input** is passed through `normalizeDigits` before validation/parsing.
4. **No hard-coded UI text** in components — use `src/messages/fa.ts` (the `/design-system` showcase page is the only exception).
5. **Meaning never relies on color alone** (chips have text, errors have text + `role="alert"`).
6. Interactive targets ≥ 44px (`md`/`lg` buttons, stepper, nav links). `sm` buttons are 40px and only for dense desktop headers.
7. Visible focus ring on everything (`:focus-visible`), `prefers-reduced-motion` respected.
8. Directional icons: use direction-neutral icons or `ArrowLeft` for "forward" (RTL).
9. Trust data (ratings, badges, order counts) is rendered **only** from real data — never placeholders.

## Components (`src/components/ui`)
`Button` / `buttonVariants` (use on `<Link>`), `Chip`, `Card`, `ProgressBar`, `QuantityStepper`, `Tabs`, `TextField` / `SelectField` / `TextareaField`, `Skeleton`, `EmptyState`.
Layout (`src/components/layout`): `Header`, `NavLinks`, `MobileMenu`, `Footer`, `Logo`, `Container`, `SkipLink`, `ComingSoon`.

## Deviations from the mockups (intentional)
- Orange buttons use `accent-600` (darker) so white text passes WCAG AA.
- Latin thousand separators in mockups are replaced by the Persian separator `٬`.
- Brand wordmark/logo is a **placeholder** until final assets are provided.
