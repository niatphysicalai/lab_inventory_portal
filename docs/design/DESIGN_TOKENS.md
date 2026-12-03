# Design Tokens

Status: **Proposed — awaiting product-owner approval.**
No NxtWave brand assets were supplied, so this is a **proposed neutral identity**, not official brand guidance. If brand colours or logos are supplied later, only the `accent` group and the logo slot change.
At implementation the frontend-engineer turns these into CSS custom properties in `src/app/globals.css` (Tailwind 4 `@theme`). Contrast ratios were calculated against WCAG 2.2 (script run 2026-12-01; results below).

## 1. Colour

### Neutrals (cool grey)
| Token | Hex | Use |
|---|---|---|
| `--color-canvas` | `#F7F8FA` | App background, sidebar |
| `--color-surface` | `#FFFFFF` | Content panels, tables, dialogs |
| `--color-surface-subtle` | `#F2F4F7` | Table header, zebra hover, read-only fields |
| `--color-surface-selected` | `#E9ECF1` | Active sidebar item, selected row |
| `--color-border` | `#E3E6EB` | Dividers, panel and table borders (decorative) |
| `--color-border-strong` | `#8A93A0` | Form control borders (3.11:1, meets the non-text 3:1 minimum) |
| `--color-text-primary` | `#16191D` | Body, headings (17.6:1 on white) |
| `--color-text-secondary` | `#4A5361` | Labels, secondary values (7.8:1) |
| `--color-text-tertiary` | `#667080` | Help text, timestamps (5.0:1 on white; 4.54:1 on subtle) |
| `--color-text-disabled` | `#9AA2AE` | Disabled only (exempt from contrast rules; never used for real information) |

### Accent (proposed, brand-neutral "ink blue")
| Token | Hex | Use |
|---|---|---|
| `--color-accent` | `#2357C6` | Primary button, links, focus ring (6.5:1) |
| `--color-accent-hover` | `#1C489F` | Hover or pressed primary |
| `--color-accent-subtle` | `#EBF1FD` | Selected filter chip, info banners |
| `--color-on-accent` | `#FFFFFF` | Text on the accent fill (6.5:1) |
| `--color-focus` | `#2357C6` | 2 px focus ring + 2 px offset (6.1:1 on canvas) |

### Semantic tones (badges, banners, inline messages)
Each tone has `-text`, `-bg` and `-border`. Text-on-bg contrast is measured.
| Tone | text | bg | border | Contrast |
|---|---|---|---|---|
| `neutral` | `#3D4652` | `#EEF0F3` | `#D5DAE1` | 8.4:1 |
| `success` | `#116236` | `#E7F5EC` | `#B6DFC5` | 6.6:1 |
| `info` | `#1D4FA8` | `#EAF1FC` | `#BCD0F2` | 6.8:1 |
| `warning` | `#8A4B00` | `#FDF3E2` | `#F1D19C` | 6.2:1 |
| `reserved` | `#5B32A8` | `#F2EDFB` | `#D4C5F0` | 7.4:1 |
| `danger` | `#A61B1B` | `#FCECEC` | `#F2BFBF` | 6.6:1 |
| `danger-solid` (destructive button) | `#FFFFFF` on `#B42318` | — | — | 6.6:1 |

### Status → tone mapping (fixed; see DESIGN_SYSTEM §4)
| Inventory status | Tone | Marker |
|---|---|---|
| With Central Manager | neutral | ● filled dot |
| In transit | warning | → arrow |
| In lab | success | ● filled dot |
| Reserved for student | reserved | ◆ diamond |
| Handed over | warning | → arrow |
| With student | info | ● filled dot |
| Returned | warning | ← arrow |
| Reserved for transfer | reserved | ◆ diamond |
| Flagged | danger | ▲ triangle |

| Lab lifecycle | Tone |
|---|---|
| Active | success |
| Closing | warning |
| Deactivated | neutral |

| Account status | Tone |
|---|---|
| Active | success |
| Deactivated | neutral |

| Audit mark | Tone |
|---|---|
| Present | success |
| Missing | danger |

## 2. Typography
- **UI font: Inter** (variable, OFL). Load it with `next/font/google` (self-hosted at build, so there's no runtime call to Google).
- **Mono: JetBrains Mono** (OFL), for serial or tag numbers, IDs and quantities in dense columns.
- Feature settings: `font-feature-settings: "tnum" 1, "cv11" 1` on tables and numbers (tabular figures, straight-sided 1).

Why Inter over Geist: both suit the job. Inter has a longer track record at 12–14 px UI sizes, mature hinting on Windows (the CM's likely platform), and strong tabular figures. Geist is closely tied to one vendor's visual identity, which we want to avoid echoing.

| Token | Size / line height | Weight | Use |
|---|---|---|---|
| `--text-xs` | 12 / 16 | 500 | Badges, table meta, captions |
| `--text-sm` | 13 / 18 | 400, 500 | **Tables**, sidebar, secondary text, form help |
| `--text-md` | 14 / 20 | 400, 500, 600 | Body, form fields, buttons |
| `--text-lg` | 16 / 24 | 600 | Section titles, dialog titles |
| `--text-xl` | 20 / 28 | 600 | Page titles |
| `--text-2xl` | 24 / 32 | 600 | Sign-in title only |
Letter spacing: `-0.01em` on 20 px and above; `0` otherwise. Only three weights are used: 400, 500 and 600.

## 3. Spacing (4 px base)
`--space-0: 0` · `--space-0_5: 2px` · `--space-1: 4px` · `--space-1_5: 6px` · `--space-2: 8px` · `--space-3: 12px` · `--space-4: 16px` · `--space-5: 20px` · `--space-6: 24px` · `--space-8: 32px` · `--space-10: 40px` · `--space-12: 48px`

| Context | Value |
|---|---|
| Page padding | 24 px horizontal, 20 px top |
| Between page sections | 24 px |
| Panel padding | 16 px |
| Form field vertical gap | 16 px; label → control 6 px |
| Table cell padding | 12 px horizontal |
| Inline gaps (icon ↔ label) | 6 px |

## 4. Sizing
| Token | Value |
|---|---|
| `--sidebar-width` | 232 px (collapsible to 56 px) |
| `--header-height` | 52 px |
| `--control-height-sm` / `md` | 28 px / 34 px |
| `--row-height-compact` / `default` | 36 px / 44 px (default for most tables; compact toggle on Stock) |
| `--drawer-width` | 480 px (item preview), 560 px (forms) |
| `--dialog-width-sm` / `md` | 420 px / 560 px |
| `--form-max-width` | 640 px |
| Icon sizes | 16 px (UI), 14 px (badges, table), 20 px (empty states only) |
| Minimum supported viewport | 1280 × 720 (works from 1024 px wide with the sidebar collapsed) |

## 5. Radius, borders, elevation
| Token | Value | Use |
|---|---|---|
| `--radius-sm` | 4 px | Buttons, inputs, badges, chips |
| `--radius-md` | 6 px | Panels, dialogs, drawers, menus |
| `--radius-full` | — | **Not used.** No pills, except the 6 px status dot. |
| `--border-width` | 1 px | Everywhere |
| `--shadow-overlay` | `0 8px 24px rgba(22,25,29,.12), 0 1px 2px rgba(22,25,29,.08)` | Dialogs, drawers, menus, popovers **only** |
Panels and tables use borders, never shadows.

## 6. Motion
| Token | Value | Use |
|---|---|---|
| `--motion-fast` | 120 ms `cubic-bezier(.2,0,0,1)` | Menus, popovers, tooltips (opacity + 4 px translate) |
| `--motion-panel` | 160 ms same curve | Drawer slide, dialog fade |
| — | none | Page transitions, table updates, hover (colour change is instant) |
`prefers-reduced-motion: reduce` → every duration becomes 0 ms.

## 7. Z-index
`base 0 · sticky-header 10 · sidebar 20 · dropdown 30 · drawer 40 · dialog 50 · toast 60`

## 8. Iconography
**Lucide** (ISC licence): 1.5 px stroke at 16 px, outline style only, never mixed with filled icon sets. Icons always come with a text label, except toolbar icon buttons, which need an `aria-label` and a tooltip.

Proposed icon per sidebar entry:

| Entry | Icon |
|---|---|
| Home | `house` |
| Labs | `building-2` |
| People | `users` |
| Stock | `boxes` |
| Upload stock | `upload` |
| Send to lab | `send` |
| Incoming | `inbox` |
| Transfer requests | `arrow-left-right` |
| Problems | `triangle-alert` |
| Audits and day-end | `clipboard-check` |
| Checklist settings | `list-checks` |
