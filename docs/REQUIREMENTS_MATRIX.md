# Requirements Matrix — implementation status tracker

> This file tracks **implementation and test status**. The detailed requirement analysis (15-field cards for each FR, the CM breakdown into atomic requirements, transitions, edge cases) is in `docs/product/`. Start from `docs/product/PRD_ANALYSIS.md`. Open-question IDs refer to `docs/product/OPEN_QUESTIONS.md`.

Status values: Not started · In progress · Implemented · Verified (CM) · Awaiting cross-role integration · Verified (end-to-end) · Blocked.
CM column: **Core** = CM performs it · **Monitor** = CM only views · **Contract** = another role acts, so the CM module provides the domain contract and fixtures · — = not in the CM module.

## Functional requirements
| ID | Requirement | Roles | CM | Cross-role dependency | Milestone | Open Qs | Status | Tests |
|---|---|---|---|---|---|---|---|---|
| FR-01 | Sign in (staff email+password, student SSO), role-based landing, deactivated refused, server-side access checks | All | Core (staff auth, guard) | Student SSO | M1/M2.1 | Q-11, Q-17 | Not started | — |
| FR-02 | Create and edit labs; one lab per college; assign LA and Instructor later | CM | Core | Student-to-lab matching | M2.1 | Q-11 | Not started | — |
| FR-03 | Deactivate (Closing → Deactivated) and reactivate labs; never deleted | CM, LA | Core | LA hand-back shipping | M2.1/M2.2 | Q-06, Q-16 | Not started | — |
| FR-04 | Staff accounts; unique email; deactivate; replace LA and reassign | CM | Core | — | M2.1 | Q-12, Q-17 | Not started | — |
| FR-05 | Student auto-account from SSO; read-only profile; own college only | System, Student | — | SSO | M5 | Q-11 | Not started | — |
| FR-06 | Upload stock (file or single); row validation; all-or-nothing; unique serial/tag; optional destination lab | CM | Core | — | M2.2 | — | Not started | — |
| FR-07 | View/search stock; CM filter by lab and correct item (history); students see In lab only | All | Core | Student view | M2.2 | Q-07 | Not started | — |
| FR-08 | Ship stock to lab; In transit; CM stays responsible; only target LA sees it | CM | Core | LA Incoming | M2.2 | — | Not started | — |
| FR-09 | Receive: accept / flag (note, optional photo); partial quantity; accepted + flagged = sent | LA, CM | Core (hand-back) / Contract (LA) | LA receiving | M2.2 | Q-04 | Not started | — |
| FR-10 | LA asks for transfer; moves nothing; students cannot | LA | Monitor (CM list) | LA screen | M2.3 | Q-08 | Not started | — |
| FR-11 | CM decides/starts transfer → Reserved for transfer → source LA ships → receiver accepts | CM, LAs | Core / Contract | Both LAs | M2.3 | — | Not started | — |
| FR-12 | Student request with required reason; cancel before approval; reserves nothing | Student | — | — | M5 | — | Not started | — |
| FR-13 | Instructor approve/reject (note); first approval reserves; no second approval | Instructor | Contract | Instructor | M4 | — | Not started | — |
| FR-14 | Hand over with photo → Handed over → student accepts → With student | LA, Student | Contract | LA, Student | M3/M5 | — | Not started | — |
| FR-15 | Return → Returned → LA accepts with photo → In lab; damaged/missing to Problems | Student, LA | Contract | LA, Student | M3/M5 | Q-03 | Not started | — |
| FR-16 | Audit any date; In lab + With student groups; Present/Missing; > ₹5,000 needs photo; all marked to submit | LA, CM | Monitor | LA | M2.4/M3 | Q-03, Q-05 | Not started | — |
| FR-17 | Day-end checklist: tick all, close day; one per lab per day | LA | Monitor | LA | M2.4/M3 | Q-09 | Not started | — |
| FR-18 | CM edits checklist; applies next day; closed days keep their version; LA cannot open settings | CM | Core | — | M2.4 | Q-10 | Not started | — |
| FR-19 | Home pending-work lists per role; CM Labs overview; any item in ≤ 3 clicks | All | Core (CM home) | Other homes | M2.5 | Q-09 | Not started | — |
| FR-20 | Item history: immutable, permanent, scoped by role | All | Core | — | M2.2 | — | Not started | — |
| FR-21 | Student log (My items); scoped read | Student, LA, Instr, CM | Monitor | Student | M2.5/M5 | — | Not started | — |
| FR-22 | Problems list (flag on receipt, audit Missing, bad return) → item history | CM | Core | — | M2.5 | Q-02 | Not started | — |

## Workflows
| ID | Workflow | CM involvement | Status |
|---|---|---|---|
| W1 | Set up a lab | Core | Not started |
| W2 | Add stock and send to lab | Core + Contract (LA accept) | Not started |
| W3 | Student borrows | Contract only | Not started |
| W4 | Student returns | Contract only | Not started |
| W5 | Move items between labs | Core + Contract | Not started |
| W6 | Audit on a selected day | Monitor | Not started |
| W7 | Day-end checklist | Core (edit) + Monitor | Not started |
| W8 | Deactivate a lab | Core + Contract (LA ship-back, students return) | Not started |
| W9 | Reactivate a lab | Core | Not started |
| W10 | Replace LA or Instructor | Core | Not started |

## Unusual situations (PRD §10)
| # | Situation | Expected | Status |
|---|---|---|---|
| E-01 | Partial shipment arrives | Accept what arrived; rest flagged, stays with sender | Not started |
| E-02 | Item arrives damaged | Flag with note, optional photo | Not started |
| E-03 | Two students request same item | First approval reserves; other told unavailable | Not started |
| E-04 | Student cancels before approval | Request closes, item unchanged | Not started |
| E-05 | Instructor does not respond | Stays waiting, never auto-approved | Not started |
| E-06 | Student keeps item long | No automatic action; shows in audits | Not started |
| E-07 | Returned missing/damaged | Note + photo, appears in Problems, no fine | Not started |
| E-08 | Audit Missing | Appears in Problems | Not started |
| E-09 | College has no lab | Empty stock + message | Not started |
| E-10 | College lab Deactivated | "Lab not active" message | Not started |
| E-11 | Deactivate with items With student | Refuse to finish | Not started |
| E-12 | Hand-back items missing/damaged | CM flags; stay with LA; lab stays Closing | Not started |
| E-13 | Transfer never accepted | Stays In transit, source LA responsible, CM sees open | Not started |
| E-14 | LA replaced | CM assigns new person, reassigns items/tasks | Not started |
| E-15 | Stock file errors | Nothing saved; errors by row | Not started |
| E-16 | Same item twice | Refused by serial/tag | Not started |
| E-17 | Concurrent action | First wins; second told item changed | Not started |
| E-18 | Camera blocked | Choose file; else explain and block step | Not started |

## Quality requirements (PRD §11)
| # | Requirement | Verification approach | Status |
|---|---|---|---|
| Q-EASE | LA finishes daily tasks after short walk-through | Moderated walk-through (M3) | Not started |
| Q-BROWSER | Current desktop browsers | Cross-browser smoke | Not started |
| Q-LANG | Plain language, exact status names | UI/UX audit + copy lint | Not started |
| Q-ACCESS | Server-side check every request | Security tests (direct-URL/API) | Not started |
| Q-RECORDS | History/photos immutable | DB-level guard + tests | Not started |
| Q-ACCURACY | One holder/status; no double completion | Concurrency tests | Not started |
| Q-PHOTOS | One photo per step, clear | Validation + review | Not started |
| Q-SELFSERVE | CM manages labs/staff/checklist without developer | QA scenario | Not started |
| Q-SPEED | No noticeable wait at ~40 labs | Seeded perf check | Not started |
| Q-BACKUP | Data and photos backed up | Deployment runbook + restore test | Not started |

## Completion checklist (PRD §12) — 14 items, tracked at M6
| # | Item | Status |
|---|---|---|
| C-01 | CM creates lab with LA and Instructor | Not started |
| C-02 | Student SSO, auto account, own lab, read-only profile | Not started |
| C-03 | Upload creates With Central Manager items; error file saves nothing | Not started |
| C-04 | Shipment In transit with CM responsible until LA accepts | Not started |
| C-05 | Student sees item only after accepted into lab | Not started |
| C-06 | Request needs reason; goes only to lab's Instructor | Not started |
| C-07 | Hand-over/return need photo; responsibility changes on acceptance | Not started |
| C-08 | No student transfer requests; transfer starts only from CM | Not started |
| C-09 | Audit any date, both groups; > ₹5,000 needs photo for Present | Not started |
| C-10 | LA closes checklist; CM edits list | Not started |
| C-11 | Deactivate only after all handed back and accepted; reactivate; no delete | Not started |
| C-12 | Every status change in history; history immutable | Not started |
| C-13 | Each role sees only its screens/data; direct links refused | Not started |
| C-14 | New LA completes acceptance, hand-over, return, checklist after walk-through | Not started |
