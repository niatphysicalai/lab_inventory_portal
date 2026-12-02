# Accessibility Audit — Central Manager module

Date: 2026-12-02. **Target: WCAG 2.1 AA** (project ACCESSIBILITY.md).
- **Tools:**
  - axe-core, already installed as a transitive dependency, injected into the running app in Microsoft Edge;
  - Playwright keyboard and focus probes (`tests/e2e/ui-audit.mjs`, scratch probes);
  - visual review of screenshots.
- **Limits:**
  - no real screen reader was run (NVDA, JAWS, Narrator);
  - no Windows high-contrast mode, no 200 % zoom pass;
  - not an independent auditor (see `UI_UX_AUDIT.md` §0).

## 1. Automated (axe-core, 31 screens at 1440×900, tags wcag2a, wcag2aa, wcag21a, wcag21aa, best-practice)
| | Before | After |
|---|---|---|
| Violations | 2 (`landmark-unique`, moderate: Upload stock, Send to lab) | **0** |
| Colour-contrast violations | 0 | 0 |
| Missing form labels / names | 0 | 0 |

## 2. Manual and scripted checks
| Check | Result | Evidence |
|---|---|---|
| **Keyboard navigation** | PASS. Skip link first; then sidebar, search, sign-out, Home pending-work links and alerts, in reading order. "/" focuses search | 25-step Tab probe on Home; `screenshots/focus-home.png` |
| **Visible focus: links, buttons** | PASS. A 2 px accent ring on every stop in the probe | Tab probe: all `visible` |
| **Visible focus: form controls** | **FAILED → FIXED (M5).** The ring was #EBF1FD (~1.1:1); on invalid fields the red border hid the blue focus border, so there was no visible focus. Now a solid #2357C6 ring (6.5:1) | `screenshots/M1-M5-create-lab-errors-after.png` |
| **Accessible labels** | PASS. Every input has a visible `<label for>`; icon buttons have `aria-label` (e.g. "Close"); tables have captions | axe 0 label violations |
| **Contrast** | PASS (axe). Text tokens per DESIGN_TOKENS: primary 17.6:1, secondary 7.8:1, tertiary 5.0:1 on white (4.54:1 on subtle); control borders 3.11:1 | axe 0 contrast violations |
| **Dialog focus** | PASS. Native `<dialog>` with `showModal()`: focus starts inside (first field); Tab cycles fields → buttons → browser controls → Close → fields, and never reaches the inert page; Escape closes; focus returns to the opening button | Tab probe in Create lab: Lab name → College ID → College name → Location → Lab Associate → Instructor → Cancel → Create lab → (browser controls) → Close → Lab name |
| **Form error announcements** | **FAILED → FIXED (M1).** Errors are linked by `aria-invalid` and `aria-describedby`, but focus stayed on the submit button, so nothing was announced. Now focus moves to the first invalid field on every failed submit, and its linked error is read with it | `VISUAL_REGRESSION.md` §2 (6 PASS) |
| **Live regions** | PASS. Toasts `role=status aria-live=polite`; danger banners `role=alert`; list counts `aria-live=polite` | DOM probe |
| **Status not by colour alone** | PASS. Every status badge has the exact PRD text and a shape marker (● → ◆ ← ▲ ■) | Screens: stock, item, labs |
| **Reading order** | PASS. DOM order matches the layout: skip link → sidebar → header (search, sign-out) → main; page header → filters → table; dialogs title → fields → actions | Screenshots vs Tab probe |
| **Landmarks** | **FAILED → FIXED (L1).** The two `<aside>` elements are now named "Portal sidebar", "What the file needs", "Shipment summary"; `nav aria-label="Main"`, `main` | axe 0 |
| **Target size** | PASS (WCAG 2.1 AA has no target-size criterion; controls are 34–36 px high) | Screenshots |
| **Images** | **Open (H3, UI/UX).** A photo whose file is missing renders the browser's broken-image icon; the thumbnail button itself has a descriptive `aria-label` | `screenshots/H3-audit-photos-open.png` |

## 3. Recommended next checks (not done here)
- NVDA + Edge pass on: sign-in → change password; Create lab with errors; Send to lab; hand-back receipt with a flag.
- 200 % zoom at 1280 px (reflow of the fixed 232 px sidebar).
- Windows high-contrast mode (badges rely on background tints plus text, which should stay readable).
