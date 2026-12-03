# NxtWave Robotics Lab Portal — Master Design System

> **Source of Truth for Central Manager UI/UX Redesign (`ui/central-manager-redesign`)**
> Generated with **UI/UX Pro Max** (`Minimalism & Swiss Style`, Variance 3/10, Density 8/10) and calibrated to the official **NxtWave** logo (`public/nxtwave-logo.png`, derived verbatim from the supplied asset).
> Every page agent MUST follow this document strictly. Do NOT invent ad-hoc hex colors, fonts, spacing scales, or competing component patterns.

---

## 1. Brand Identity & Extracted Palette

Extracted directly from the official NxtWave logo (`public/nxtwave-logo.jpeg` → cropped transparent `public/nxtwave-logo.png`, 355×179, aspect ~2:1):

- **Logo Deep Navy (`#02294A`)** — primary brand ink (`WAVE`, left chevron of `X`, `TM`). Contrast on `#FFFFFF`: **15.4:1 (AAA)**.
- **Logo Vibrant Blue (`#036DC7`)** — brand highlight (`N`, right stroke of `X`, `T`). Contrast on `#FFFFFF`: **5.25:1 (AA)**.
- **Accessible Action Blue (`#035CA8`)** — slightly deepened primary CTA/link variant of `#036DC7`. Contrast with `#FFFFFF` text: **6.7:1 (AA+)**.

### Approved CSS Design Tokens (`src/app/globals.css`)

| Token                   | Hex       | Role & Usage                                              | WCAG Contrast    |
| ----------------------- | --------- | --------------------------------------------------------- | ---------------- |
| `--color-brand-navy`    | `#02294A` | Page titles (`h1`), strong brand ink, dark accents        | 15.4:1 on white  |
| `--color-accent`        | `#035CA8` | Primary buttons, active links, active nav indicator       | 6.7:1 with white |
| `--color-accent-hover`  | `#024A87` | Primary button hover, link hover                          | 8.9:1 with white |
| `--color-accent-bright` | `#036DC7` | Non-text brand accents, focus ring glow, active left rail | 5.25:1 on white  |
| `--color-accent-subtle` | `#EBF4FC` | Active sidebar item bg, subtle brand highlight            | —                |
| `--color-accent-line`   | `#BBD8F2` | Subtle brand border for callouts / selected states        | —                |
| `--color-brand-surface` | `#F4F8FC` | Expanded table sub-rows, soft operational strips          | —                |
| `--color-canvas`        | `#F6F8FB` | Main application background                               | —                |
| `--color-surface`       | `#FFFFFF` | Cards, tables, sidebar, header, modals, inputs            | —                |
| `--color-subtle`        | `#F1F4F8` | Table header background, hover states, read-only inputs   | —                |
| `--color-selected`      | `#E6EEF7` | Selected table row, active list highlight                 | —                |
| `--color-line`          | `#DFE5EE` | Default 1px borders and table dividers                    | —                |
| `--color-line-strong`   | `#94A3B8` | Input borders, secondary button borders (≥3:1 non-text)   | 3.0:1+           |
| `--color-ink`           | `#0F172A` | Primary body text, table primary cells                    | 17.8:1 on white  |
| `--color-ink-2`         | `#475569` | Secondary text, labels, table headers                     | 7.5:1 on white   |
| `--color-ink-3`         | `#64748B` | Helper text, metadata, captions                           | 4.76:1 on white  |
| `--color-ink-disabled`  | `#94A3B8` | Disabled controls                                         | —                |

### Semantic Status Tokens (Strictly Separate from Brand Colors)

| Tone       | Foreground | Background | Border    | Usage                                                       |
| ---------- | ---------- | ---------- | --------- | ----------------------------------------------------------- |
| `neutral`  | `#334155`  | `#F1F5F9`  | `#CBD5E1` | With Central Manager, Deactivated, Archived                 |
| `success`  | `#116236`  | `#E8F6EE`  | `#B2DFC5` | In lab, Present, Active, Completed                          |
| `info`     | `#035CA8`  | `#EBF4FC`  | `#BBD8F2` | With student, Incoming badge, Informational                 |
| `warning`  | `#8A4B00`  | `#FEF5E7`  | `#F3D299` | In transit, Handed over, Returned, Closing, Requests badge  |
| `reserved` | `#5B32A8`  | `#F3EEFC`  | `#D5C4F2` | Reserved for student, Reserved for transfer                 |
| `danger`   | `#A61B1B`  | `#FDF0F0`  | `#F3C1C1` | Flagged, Missing, Damaged, Problems badge (solid `#B42318`) |

> **Rule:** Never rely on color alone. Status badges always pair a shape marker (`●`, `→`, `←`, `◆`, `▲`, `■`) with the exact PRD status text.

---

## 2. Branding & Logo Placement (`src/components/layout/BrandLogo.tsx`)

- **Component:** `<BrandLogo variant="full" | "compact" />`
- **Asset:** `/nxtwave-logo.png` (cropped transparent official NxtWave logo; never distorted, stretched, recolored, or replaced with an icon/letter).
- **Placement:**
  - Expanded Sidebar header: official logo (`h-7 w-auto`) + subtle `"Robotics Lab Portal"` subtitle.
  - Collapsed Sidebar rail: clean compact framing of the official logo mark (`w-9 h-auto object-contain`), with accessible `title="NxtWave Robotics Lab Portal"`.
  - Sign-in page: official logo (`h-9 w-auto`) above the form heading.
  - Application favicon (`src/app/icon.svg` / metadata): brand navy + blue mark matching NxtWave palette.
- **Display Name:** Always **NxtWave** (never "NextWave").

---

## 3. Typography System

- **Primary Sans:** `Inter` (`--font-sans`, `font-feature-settings: 'cv11' 1`)
- **Monospace:** `JetBrains Mono` (`--font-mono`, for serial/tag numbers, temporary passwords, file names)
- **Tabular Numerals:** Apply `.tabular` (`font-variant-numeric: tabular-nums`) on all quantities, counts, costs, dates, and numeric table columns.

| Role                      | Tailwind Class                                              | Size / Line-Height | Weight  | Color                 |
| ------------------------- | ----------------------------------------------------------- | ------------------ | ------- | --------------------- |
| Page Title (`h1`)         | `text-2xl font-semibold tracking-[-0.02em] text-brand-navy` | 24px / 32px        | 600     | `#02294A`             |
| Section Title (`h2`)      | `text-base font-semibold tracking-[-0.01em] text-ink`       | 16px / 22px        | 600     | `#0F172A`             |
| Card / Sub-heading (`h3`) | `text-[15px] font-semibold text-ink`                        | 15px / 20px        | 600     | `#0F172A`             |
| Body Text                 | `text-base text-ink`                                        | 14px / 20px        | 400     | `#0F172A`             |
| Table Header (`th`)       | `text-xs font-semibold tracking-[0.02em] text-ink-2`        | 12px / 16px        | 600     | `#475569`             |
| Table Cell (`td`)         | `text-sm text-ink`                                          | 13.5px–14px        | 400/500 | `#0F172A`             |
| Form Label                | `text-sm font-medium text-ink`                              | 13px / 18px        | 500     | `#0F172A`             |
| Secondary / Helper        | `text-xs text-ink-3` or `text-sm text-ink-2`                | 12px–13px          | 400     | `#64748B` / `#475569` |
| Status Badge              | `text-xs font-medium`                                       | 12px / 16px        | 500     | Semantic token        |

---

## 4. Layout, Spacing & Responsive Rules (Density 8/10)

- **Main Shell:** Fixed left sidebar (`w-[244px]` expanded, `w-[64px]` collapsed; auto-collapses below `1280px`), sticky top header (`h-14` / `56px`), scrollable main pane (`px-6 py-6` on desktop, `px-4 py-5` on compact `768px–1023px` widths, `max-w-[1440px] mx-auto w-full`).
- **Spacing Rhythm (4px/8px grid):**
  - Page header bottom margin: `mb-5` (20px)
  - Section gap: `space-y-5` / `mb-5` (20px)
  - Filter toolbar gap: `gap-2.5 mb-3.5`
  - Card padding: `p-4` (16px) for compact operational cards, `p-5` (20px) for form cards
  - Table cell padding: `px-3.5 py-2.5` (clean density, min row height `44px`)
  - Input & primary button height: `h-9` (36px), compact sm button `h-8` (32px)
  - Border radius: `rounded-md` (6px) for inputs/buttons/badges, `rounded-lg` (8px) for cards/tables/modals
- **Zero Document-Level Horizontal Overflow:**
  - Never apply `overflow-x-hidden` on `html`/`body` as a band-aid.
  - Every flex/grid item containing text or tables MUST include `min-w-0`.
  - Data tables sit inside `<Table>` (`overflow-x-auto max-w-full min-w-0`).
  - Toolbars wrap cleanly (`flex-wrap`) with responsive widths (`w-full sm:w-[260px]` or `flex-1 min-w-[200px] max-w-[320px]`).
  - Supported viewports: `1920×1080`, `1440×900`, `1366×768`, `1280×800`, `1024×768`, `768px` width, plus 125% & 150% zoom.

---

## 5. Interaction, Accessibility & UI/UX Pro Max Standards

- **Icons:** `lucide-react` exclusively (`strokeWidth={1.75}`, consistent `16px` inline, `18px` nav/section). Decorative icons ALWAYS have `aria-hidden="true"`. **Never use emoji as UI icons.**
- **Cursor & Transitions:** All interactive buttons, links, combobox options, and clickable rows use `cursor-pointer` and `transition-colors duration-150`. Never use scale/translate hovers that cause layout shift.
- **Focus States:** Clear `2px solid var(--color-accent-bright)` with `2px` offset (`:focus-visible`). Sticky headers/bars must never obscure focused elements.
- **Forms & Errors:** Visible `<label>`, inline `<FieldError>` wired via `aria-describedby`, `role="alert"` on error banners/summaries, `focusFirstInvalid()` on submit failure.
- **Terminology:** User-facing copy says **Lab Manager** (instead of "Lab Associate") via `displayRole()` in `src/components/copy/labels.ts`. Never change backend role enum identifiers (`LAB_ASSOCIATE`).
- **Anti-Patterns (Forbidden):** No generic SaaS gradient hero cards, no glassmorphism, no decorative analytics/charts, no fake/fabricated numbers, no emojis, no redundant `Lab:` / `Status:` prefixes in filter dropdowns, no `Recent Activity` / `Incoming` / `Problems` duplication on Home.
