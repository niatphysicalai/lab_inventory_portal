# Accessibility

Status: **Proposed — awaiting approval.** Target: **WCAG 2.2 Level AA** for every Central Manager screen. PRD §11 asks for plain language and ease of use for non-technical staff; accessibility supports both.

## 1. Colour and contrast (measured 2026-12-01 with the WCAG relative-luminance formula)
| Pair | Ratio | Requirement |
|---|---|---|
| Primary text `#16191D` on white | 17.6:1 | ≥ 4.5 ✔ |
| Secondary text `#4A5361` on white / canvas | 7.8 / 7.3:1 | ✔ |
| Tertiary text `#667080` on white / subtle surface | 5.0 / 4.54:1 | ✔ (lowest; never use it on darker backgrounds) |
| Accent `#2357C6` on white; white on accent | 6.5:1 | ✔ |
| White on accent-hover `#1C489F` | 8.5:1 | ✔ |
| White on danger-solid `#B42318` | 6.6:1 | ✔ |
| Badge tones (text on bg): neutral 8.4, success 6.6, info 6.8, warning 6.2, reserved 7.4, danger 6.6 | | ✔ |
| Input border `#8A93A0` on white | 3.1:1 | ≥ 3 (non-text) ✔ |
| Focus ring `#2357C6` on canvas | 6.1:1 | ≥ 3 ✔ |
Decorative dividers (`#E3E6EB`) aren't the only way to see a control's boundary. Inputs always use `border-strong`.

## 2. Never colour alone
- Status badges = shape marker + text. Lab lifecycle uses a different marker (■).
- Audit results show the word "Present" or "Missing". Errors have an icon, a title and text.
- The Day-end "Closed" and "Not closed" states use text and an icon (✓ / –).

## 3. Keyboard
- Every action works by keyboard. Logical tab order follows the visual order.
- A **Skip to content** link is the first focusable element.
- Visible focus: 2 px accent ring with a 2 px offset, never removed.
- Tables: the row link is focusable; inner controls are reachable in order; selection checkboxes toggle with Space.
- Drag-to-reorder (checklist) always has **Move up / Move down** buttons (WCAG 2.5.7 Dragging Movements).
- Comboboxes, menus and tabs follow the WAI-ARIA Authoring Practices keyboard models.
- Dialogs and drawers trap focus, close with Esc (except while pending), and return focus to the trigger.

## 4. Screen readers
- Landmarks: `header`, `nav` (Main, Breadcrumb, Pagination), `main`, `aside` (summary panels).
- One `<h1>` per page (the PageHeader title); sections use `<h2>` and `<h3>` in order.
- Live regions: toasts and success (`role="status"`); errors (`role="alert"`); result counts and loading (`aria-live="polite"`).
- Tables use real `<th>` with `scope`, `aria-sort`, and a caption (visually hidden) describing the filter state, e.g. "Stock, filtered to Pune Lab, 124 items".
- The ChangeSummary reads as "Status: In lab changes to Reserved for transfer".
- Photos: alt text = step + item + person + date. The PhotoViewer announces its position ("Photo 1 of 2").
- Icon-only buttons have an `aria-label`. Decorative icons are `aria-hidden`.

## 5. Forms
- Visible labels (no placeholder-only labels); help and error text is linked with `aria-describedby`; `aria-invalid` on error.
- Error summary at the top of long forms with links to the fields; focus moves to the first error on submit.
- Required is the default; optional fields say "Optional". No asterisk-only cues.
- Money and quantity inputs accept typed values; no spinner-only controls.
- No time limits on forms. The session-expiry dialog preserves input (WCAG 2.2.1, 2.2.6 intent).

## 6. Target size and pointer
- Minimum target 28 × 28 px for dense table actions; 34 px for standard buttons (WCAG 2.5.8 minimum is 24 px).
- No hover-only information: tooltips also appear on focus, and truncated text is available in full via tooltip and on the detail page.

## 7. Motion and timing
- Only overlays animate (≤ 160 ms). Everything respects `prefers-reduced-motion`.
- Toasts last 5 s, pause on hover or focus, and never contain the only copy of important information (success panels or page state carry it too).

## 8. Content
- Plain English, sentence case, PRD status names; no abbreviations other than "₹" and "IST".
- Dates are written out ("1 Dec 2026") to avoid DD/MM confusion.
- `lang="en"` on `<html>`. Names from SSO are displayed as provided.

## 9. Zoom and resolution
- Works at 200 % browser zoom on a 1280 px wide window: the sidebar collapses, tables scroll horizontally **inside the table container** (sticky first column), and no content is lost.
- Text resizes with the browser (rem-based type tokens).

## 10. Verification plan (for the QA, uiux-auditor and security agents later)
- Automated: axe-core via Playwright on every CM page (0 serious or critical violations).
- Manual: keyboard-only pass of each action in INTERACTION_PATTERNS §2; NVDA + Chrome on Windows for Home, Stock, Upload stock, Incoming, Checklist settings; 200 % zoom check.
- Contrast is re-measured if any token changes.
