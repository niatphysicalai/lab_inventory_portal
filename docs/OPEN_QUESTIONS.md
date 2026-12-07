# Open Questions — summary

**The authoritative detailed list is `docs/product/OPEN_QUESTIONS.md`** (45 questions, with PRD page references and blocking levels). This file is a short index; the IDs are the same.
Nothing here is decided. No proposed option may be implemented without a product-owner decision recorded in `docs/DECISIONS.md`.

Blocking levels: **B0** blocks Phase 00 architecture · **B1** blocks a CM slice · **B2** blocks a later role only · **NB** non-blocking.

## Highest priority — product-owner decisions needed before Phase 00
| ID | Topic | Level |
|---|---|---|
| Q-01 | Build order: PRD §14 feature slices vs CM-first brief | B0 |
| Q-02 | Flagged item resolution: actions, next status, responsibility | B0/B1 |
| Q-03 | Status after a missing/damaged return or an audit Missing | B0 |
| Q-04 | Quantity splitting / tracked allocations | B0 |
| Q-06 | Closure handling of pending reservations, requests, transfers, inbound shipments | B0/B1 |
| Q-11 | NxtWave SSO protocol, claims, test tenant | B2 (B0 for the account model) |
| Q-14 | Check the reconstructed PRD tables (pp. 3–4, 13–14) | B0 |
| Q-18 | How the first Central Manager account is created | B1 |
| Q-20 | Lab ↔ college matching key (ID, name, or both) | B0 |
| Q-22 | History on item creation; upload-to-lab as one step or two | B0 |
| Q-24 | Serial/tag vs quantity; uniqueness scope | B0 |
| Q-28 | Staff role and lab cardinality | B0 |
| Q-44 | Exactly one Instructor per lab | B0 |

## Other questions
B1: Q-07, Q-08, Q-09, Q-10, Q-12, Q-16, Q-17, Q-19, Q-21, Q-23, Q-25, Q-27, Q-29, Q-30, Q-31, Q-33, Q-35, Q-37, Q-40, Q-47
B2: Q-32, Q-36, Q-38, Q-39
NB: Q-05, Q-13, Q-15, Q-34, Q-41, Q-42, Q-43, Q-46

## Added 2026-12-07
- **Q-48 — How and when do student accounts get created?** With SSO parked (D-031), no production path creates students (the Central Manager does not add them). Needs a product-owner decision (import, operator command, or SSO later). Until then only the development seed creates students.
