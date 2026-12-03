# Lab Manager test plan (audits, day-end, lab closure, isolation)

Scope: Agent 5 slice of the Lab Manager module (D-030). Lab Manager = PRD "Lab Associate", role code `LAB_ASSOCIATE`.
Other roles' steps (Student accepts, Central Manager receives) run through the real shared services with their own
contexts. There is no role switching.

## Automated (`npx vitest run tests/integration/lm`)

File: `tests/integration/lm/lm-audits-day-end-closing.test.ts` (PGlite, real services, 14 tests).

| Area | Covered |
|---|---|
| Audit lines | In lab and With student items of this lab only; student shown; other labs' stock never listed |
| Audit date | Future date refused; today and earlier accepted |
| Rs 5,000 rule | Present above Rs 5,000 needs a photo in both groups; exactly Rs 5,000 does not (strict "more than", Q-05 pending) |
| Submit rules | Unmarked items block; draft save; submitted audit final (second submit, further marks and direct line edits refused) |
| Missing | Creates a Problem (`AUDIT_MISSING`) visible through `monitoringService.problems`, CM Audits list and detail; status unchanged (Q-03 undefined); one `AUDIT_RESULT` history line per audited line |
| Concurrency | An item that moved after the audit started makes submit fail with "item changed" |
| Day-end | Close only with every item ticked; record keeps its version; closed twice refused; CM `dayEnd` shows closed; record immutable; no checklist means no close |
| Checklist change | CM change applies next day only; closed day keeps the old list; next day shows the new list |
| Lab closure | Closing view lists stock to send and student items; `handbacksService.ship` keeps the Lab Manager responsible; CM receipt deactivates the lab; Lab Manager can't accept own hand-back; items with students keep the lab Closing; hand-back refused when lab is Active |
| Isolation | Lab A Lab Manager gets not found / null for lab B audits, marks and submit; day-end is per own lab; other roles are forbidden; all-labs stock service forbidden for Lab Managers; lab B shipments invisible |

Existing suites that must stay green: `tests/unit/services/audits-day-end.test.ts`, `tests/integration/api/cross-role.test.ts`.

## Manual browser checks (desktop, 1280 px and 800 px wide)

Sign in as a Lab Manager of a seeded lab (development password).

1. `/lm/audits`: empty state, "Start an audit" button; list shows in-progress audits first.
2. `/lm/audits/new`: today preselected; picking a future date shows the message and disables Start.
3. Audit run: both groups visible; With student rows show the student; Present/Missing buttons are keyboard operable.
4. Item over Rs 5,000: marking Present shows "Photo needed"; Review stays disabled until a photo is added. Test the camera dialog and "Choose image" and the on-screen explanation when no camera is available.
5. "Save and finish later", reload, marks and photos still there.
6. Review step, confirmation dialog shows what changes; submit; page becomes read-only with the Submitted badge.
7. As Central Manager: the audit appears in Audits with the Missing count; the Missing item appears in Problems.
8. `/lm/day-end`: progress "x of y done", Close the day disabled until all ticked; confirmation; closed state read-only. Check CM Day-End shows the lab closed.
9. Change the checklist as Central Manager, reload Lab Manager day-end today: list unchanged.
10. CM starts deactivating the lab; `/lm/closing` shows student items, stock to send, blockers. Send back with a partial quantity; confirmation shows In lab to In transit; list shows "In transit". CM receives; lab disappears for the Lab Manager (deactivated).
11. `/lm/closing` on an Active lab redirects to Home.
12. No horizontal page scroll at 800 px on all five pages (tables may scroll inside their own box).
13. Another lab's audit URL (`/lm/audits/<other id>`) shows not found.

## Not covered / pending
- Photo viewing of stored audit photos (storage driver TD-03 not chosen).
- Alert to the Central Manager when an audit is submitted with Missing items (PRD section 9): needs a new alert type outside this slice.
- Day-end draft ticks across reloads (no draft table; ticks live on the page).
