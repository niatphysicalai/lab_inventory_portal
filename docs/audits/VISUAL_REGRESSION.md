# Visual Regression — UI/UX audit, before and after

Date: 2026-12-02.
- **Script:** `tests/e2e/ui-audit.mjs`, run twice in Microsoft Edge against the running app on real PostgreSQL. The "before" run was on the clean development seed; the "after" run was on the same database after normal use.
- **Coverage:** 31 screens + sign-in × 1280×800, 1366×768, 1440×900, 1920×1080, giving 163 screenshots per run. Full sets are kept in the session scratchpad. The pairs that document each change are in `docs/audits/screenshots/`.

## 1. Automated comparison (all screens, all four viewports)
| Measure | Before | After |
|---|---|---|
| Screens with horizontal page scroll | 0 | 0 |
| Screens whose `main` overflows | 0 | 0 |
| Tables scrolling sideways | 0 | 0 |
| Table cells with overflowing content | 0 | 0 |
| axe violations (1440) | 2 | 0 |
| Page errors | 0 | 0 |
| Content height at 1280: Labs / Problems | 1363 / 748 px | 1363 / 748 px (rows no longer wrap; the main lab column still sets row height) |
| Content height at 1280: Item detail | 5687 px | 5572 px |
| Content height at 1280: People | 1378 px | 1411 px (names and emails stay on one line; instructors' lab lists take the wrapping) |

**"Truncated text" was a false positive.** The automated check also flagged screen-reader-only table captions (e.g. "Labs", "Actions"). Those are deliberately clipped (`sr-only`), not visual truncation.

## 2. Targeted checks of the fixes (`verify-fixes`, Edge, 1280×800; all PASS on the final code)
| Fix | Check | Result |
|---|---|---|
| M1 | Sign-in, empty submit → focus on Email | PASS |
| M1 | Create lab, empty submit → focus on Lab name | PASS |
| M1 | Create lab, fix one field and resubmit → focus on the next invalid field | PASS (failed on the first fix attempt; corrected by calling `focusFirstInvalid()` from each form's validation) |
| M1 | Add person, empty submit → focus on Name | PASS |
| M1 | Add one item, empty review → focus on Name | PASS |
| M1 | Typing in an invalid field keeps focus there | PASS |
| M3 | Summary-panel Continue is disabled until a quantity is chosen, then goes to step 2 | PASS / PASS |
| L1 | `<aside>` landmarks are named and unique | PASS ("Portal sidebar", "Shipment summary"; Upload shows "What the file needs") |
| M5 | The focused invalid field shows a blue ring over the red border | Verified visually: `screenshots/M1-M5-create-lab-errors-after.png` |

## 3. Screenshot pairs (`docs/audits/screenshots/`)
| Issue | Before | After |
|---|---|---|
| M1 + M5 | `M1-M5-create-lab-errors-before.png` (focus on the button) | `M1-M5-create-lab-errors-after.png` (focus ring on Lab name) |
| M2 | `M2-item-1280-before.png`, `M2-item-1920-before.png` | `M2-item-1280-after.png`, `M2-item-1920-after.png` |
| M3 | `M3-send-1280-before.png` | `M3-send-1280-after.png` |
| M4 | `M4-labs-1280-before.png`, `M4-people-1280-before.png` | `M4-labs-1280-after.png`, `M4-people-1280-after.png` |
| H1–H4 (open) | `H1-upload-copy-open.png`, `H2-lab-history-open.png`, `H3-audit-photos-open.png`, `H4-home-alert-open.png` | Not fixed (out of the approved scope for this round) |
| Reference | `three-clicks-search.png` (holder in search results), `focus-home.png` | — |

## 4. Regression safety
- `npm run verify` after the fixes: Prettier ✔, ESLint ✔, tsc ✔, Vitest **250/250**, `next build` ✔.
- **Browser data scripts not re-run.** `cm-integration` and `cm-workflows` create data, and the development database was in active use by the product owner during this audit, so they weren't run again. The changes are presentational, and the read-only audit pass found no regressions at any viewport.
