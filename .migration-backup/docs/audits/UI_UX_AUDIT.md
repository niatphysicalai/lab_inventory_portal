# UI/UX Audit — Central Manager module

Date: 2026-12-02 · Status: **Audit complete; approved fixes applied and re-verified; 4 High issues left open by product-owner choice.**

## 0. Method and limits (read first)
- **Not independent.** The audit was performed by the same Claude Code session that built and integrated this UI. The project's `uiux-auditor` agent has no browser tools, so it couldn't inspect rendered screens. To limit bias, findings are based on **measurements and real screenshots**, not on reading code.
- **Environment:** the running app (Next.js dev server, real PostgreSQL 17 with the fictional development seed), driven in **Microsoft Edge** by Playwright.
  - **Script:** `tests/e2e/ui-audit.mjs`, read-only: it creates no data.
  - **Screens:** 31 Central Manager screens plus sign-in.
  - **Viewports:** 1280×800, 1366×768, 1440×900, 1920×1080, giving 163 screenshots per pass.
  - **Measured automatically:** horizontal scroll, overflowing table cells, text under 12 px, and axe-core (WCAG 2.1 A/AA + best practice) at 1440.
  - **Probed separately:** keyboard focus, dialog focus, form errors, and the Home → holder path.
- **Visual review:** screenshots were reviewed by eye, mainly at 1280 (tightest) and 1920 (most space).
- **Second pass:** the inspection was re-run in full after the fixes. Targeted fix checks are in `VISUAL_REGRESSION.md`.
- **Not part of the app:** the round "N" button in the bottom-left of every screenshot is Next.js's development indicator. It's absent in production builds and was excluded.
- **Not covered:**
  - real screen readers (NVDA or JAWS were not run; announcements are inferred from ARIA wiring and focus);
  - Windows high-contrast mode;
  - browser zoom above 100 %;
  - tablets and phones (out of scope per the PRD).

## 1. Summary
| Severity | Found | Fixed and verified | Open |
|---|---|---|---|
| Critical | 0 | — | — |
| High | 4 | 0 | **4: the product owner chose not to fix them in this round** |
| Medium | 5 (M5 found during the second inspection) | 5 | 0 |
| Low | 1 | 1 | 0 |

**What already worked well at all four viewports:**
- **Layout:** no horizontal page scrolling; no overflowing cells; no sideways-scrolling tables; no page errors.
- **Structure:** one `h1` per screen; a consistent page header with title, subtitle and actions; consistent tables, badges and empty states.
- **Status:** always text plus a shape marker, never colour alone.
- **Wording:** the exact PRD status names are used.
- **Finding a holder (PRD: three clicks from Home):** typing in Home's search shows each item's status and responsible person **without any click**, and one click opens the item (`screenshots/three-clicks-search.png`).

## 2. Issues
Columns: screen/component · evidence · issue · severity · user impact · correction · file · verification.

### High — open (not in the approved fix scope for this round)
| ID | Screen / component | Evidence | Issue | User impact | Recommended correction | File | Verify by |
|---|---|---|---|---|---|---|---|
| H1 | Upload stock › drop zone | `screenshots/H1-upload-copy-open.png` | The drop zone says "Excel .xlsx or .csv, up to 5 MB"; Excel files are refused (415) under the CSV-only decision (Q-23). The side panel says CSV, so the two contradict | The CM picks an Excel file and gets an error; wasted attempt and confusion | Say "CSV file (.csv), up to 5 MB" and limit the file picker to `.csv` | `src/app/(cm)/cm/stock/upload/UploadFileFlow.tsx` | Upload screen text; choosing a file offers .csv |
| H2 | Lab › History tab; Student log | `screenshots/H2-lab-history-open.png` | Lines read "Karthik Dutta accepted the item · Ahmedabad Lab" without naming **which item** | A lab or student history can't be used to answer "what moved?" | Show the item name on each line. The data is already loaded server-side; add an optional `itemName` to the frontend history view (a CA-16 view addition, no API contract change) and render it in `HistoryTimeline` | `src/components/domain/HistoryTimeline.tsx`, `src/data-access/service-source.ts`, `src/data-access/views.ts` | Lab › History lines name the item |
| H3 | Audit detail › Photo column | `screenshots/H3-audit-photos-open.png` | Photo records without an image file (the development seed) show the browser's **broken-image icon**. The "can't be shown" fallback only runs if the image fails after React loads; server-rendered images fail earlier | Looks broken; the CM can't tell whether a photo exists | Check `img.complete && naturalWidth === 0` on mount and show the labelled placeholder | `src/components/domain/PhotoThumb.tsx` | Audit detail shows placeholders, not broken icons |
| H4 | Home › Alerts | `screenshots/H4-home-alert-open.png` | "Audit submitted with Missing items" alerts (PRD §9, type `AUDIT_MISSING`) show **"Something changed."**, with no lab and a link to Home | The CM can't tell what happened or where to look | Add wording ("An audit found missing items."), the lab (from the audit) and a link (`/cm/audits/:id`) for `AUDIT_MISSING` | `src/server/services/overview/monitoring-service.ts` | Home alert reads clearly with the lab name and opens the audit |

### Medium — fixed and verified
| ID | Screen / component | Evidence (before → after) | Issue | User impact | Correction applied | File | Verified |
|---|---|---|---|---|---|---|---|
| M1 | Every form (sign-in, change password, create/edit lab, add/edit person, add one item, correct item) | `screenshots/M1-M5-create-lab-errors-*.png` | After a failed submit, focus stayed on the submit button. The design docs require focusing the first invalid field. Errors weren't announced | Keyboard and screen-reader users don't learn what failed or where | `FieldError` (shared) focuses the first invalid field when new errors appear, and each form calls `focusFirstInvalid()` on every failed validation, including resubmits with remaining errors. It never moves focus while the person is already on an invalid field | `src/components/ui/FieldError.tsx`, `Field.tsx`, 6 forms | 6 PASS checks (`VISUAL_REGRESSION.md` §2) |
| M2 | Item detail layout | `M2-item-1280-*`, `M2-item-1920-*` | "Where it is" (the holder table, the reason this page exists) got 50 % of the width; holder names, roles and labs wrapped onto 2–3 lines at 1280. At 1920 half the page was an almost empty Details card | Slower to read who holds what | Columns are now ⅓ / ⅔ (`minmax(300px,1fr) 2fr`); details label column narrowed | `src/app/(cm)/cm/items/[itemId]/page.tsx` | After screenshots: names on one line; content 115 px shorter at 1280 |
| M3 | Send to lab, step 1 | `M3-send-1280-*` | Continue existed only below the whole central-store list (24 rows today, more later) | Scrolling past every row on each shipment | A Continue in the sticky summary panel (same rule: disabled until a quantity is chosen) | `src/app/(cm)/cm/send/SendWizard.tsx` | PASS: disabled → enabled → goes to step 2 |
| M4 | Labs, People, Problems tables at 1280 | `M4-labs-1280-*`, `M4-people-1280-*` | Short fixed-format cells wrapped ("28 Nov / 2026", "✓ Day / closed", person names, staff names) while descriptive columns had room | Taller rows, harder scanning | `whitespace-nowrap` on status, staff names, dates, day-end state (Labs); name, email, role (People); source, item, lab, reporter (Problems). Descriptive text (lab college · place, instructor lab lists, notes) still wraps | `src/app/(cm)/cm/{labs,people,problems}/page.tsx` | After screenshots: one line per Labs row; no overflow at any viewport |
| M5 | All form controls (found in the second inspection) | `M1-M5-create-lab-errors-after.png` | The control focus ring used `accent-subtle` (#EBF1FD, ~1.1:1). On an invalid field the red error border overrides the blue focus border, so a focused invalid field had **no visible focus** (WCAG 2.4.7). The design token is a 2 px accent ring | Keyboard users lose their place in a form with errors | The ring is now the solid accent (`#2357C6`, 6.5:1 on white, per DESIGN_TOKENS `--color-focus`) | `src/components/ui/Field.tsx` | Screenshot: the focused invalid field has a blue ring and a red border |

### Low — fixed and verified
| ID | Screen / component | Issue | Correction | File | Verified |
|---|---|---|---|---|---|
| L1 | Upload stock, Send to lab (axe `landmark-unique`) | Two unlabelled `<aside>` landmarks (the sidebar and the summary panel) | `aria-label` "Portal sidebar", "What the file needs", "Shipment summary" | `Sidebar.tsx`, `UploadFileFlow.tsx`, `SendWizard.tsx` | axe: 2 violations → 0; landmark names unique |

### Observations, no change made
- **Deactivated lab with no items:** the Items tab shows a "Status: All" filter above an empty state. Harmless; could be hidden.
- **Long lab names** (e.g. "Thiruvananthapuram Lab") still wrap in the narrow item-page lab column at 1280. Acceptable.
- **Instructors' lists of 4–5 labs** wrap in People. That's inherent to the content.
- **Shared colour and marker:** In transit, Handed over and Returned share the warning colour; Reserved for student and Reserved for transfer share the reserved colour and marker. Their text labels differ, so this isn't confusing in practice. This is the approved token mapping (DESIGN_TOKENS §1).
- **Decorative 11 px glyphs** (logo letter, "/" key hint, badge markers) are `aria-hidden`; all readable text is ≥ 12 px as the type scale requires.

## 3. Workflow usability (measured on the running app)
| Task | Path | Assessment |
|---|---|---|
| Create a campus lab | Labs › Create lab (drawer) | Clear; required fields marked; duplicate college explained with the existing lab's name. Focus now moves to the first problem (M1) |
| Assign staff | Lab › Staff › Change staff → review → save | Clear two-step with a change summary; explains that items move when the LA changes |
| Locate inventory / identify holder | Header search (any page) | **0 clicks** to see status and holder; 1 click to the item. PRD three-click rule met |
| Upload stock / correct invalid rows | Upload › choose file → row errors | Row errors list row, column and message; nothing saved. **H1 copy mismatch open** |
| Send stock to a lab | Stock selection → Send wizard, or Send to lab | Prefilled from selection; 3 steps; summary panel; Continue reachable without scrolling (M3) |
| Review a transfer request | Transfer requests › Waiting | One row per request with items, reason and Decline / Go ahead inline; note required to decline |
| Initiate a transfer | Go ahead or Start a transfer | Supplying and receiving labs, then item picks; only valid labs are listed |
| Accept returning stock | Incoming › hand-back | Quantities default to "as sent"; flag reason and note required; photo optional; outcome message says whether the lab stays Closing |
| Investigate a flagged item | Home › Flagged items → Problems → item history entry | 3 clicks; the history entry is highlighted |
| Review an audit | Audits › audit | Both groups, marks and photo column. **H3 broken icons open** (seed data) |
| Edit the day-end checklist | Checklist settings | Side-by-side tomorrow vs today; reorder, rename, remove, add; Save disabled until changed |
| Monitor a closing lab | Home › Labs closing → lab | Blocker table with counts, Blocking/Done and direct links |
