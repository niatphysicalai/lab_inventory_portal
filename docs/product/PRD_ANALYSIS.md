# PRD Analysis

**Analysed document:** `Lab Inventory Portal — PRD.pdf` (repo root), 20 pages, dated 1 Dec 2026, marked "Everything in this document is approved. Build it as written." No other PRD, diagram or design reference exists in the workspace.
**Method:** full text extraction (`docs/reference/PRD_extracted.txt`). Tables on pp. 3–4 (§4) and pp. 13–14 (§7) were garbled by extraction and rebuilt (check under Q-14).
**Phase:** Product analysis. No code, technology choices or UI design.
**Analyst:** main Claude Code session acting as Senior Product Analyst (Opus 5.5). The `product-analyst` subagent was **not** invoked.

## 1. Document map
| § | Title | Pages | Content |
|---|---|---|---|
| 1 | Overview | 1 | Purpose, the library analogy, main goal, users, organisation, setup order |
| 2 | Included / not included | 1–2 | Scope and exclusions |
| 3 | Roles | 2–3 | Four roles, what they do and see; access rules |
| 4 | Item status and responsibility | 3–4 | 9 statuses, responsibility, transitions; three paths |
| 5 | Features | 5–11 | FR-01 – FR-22 |
| 6 | Workflows | 11–13 | W1 – W10 |
| 7 | Screens and menus | 13–14 | LA screen rules, 22 screens, menus |
| 8 | Information stored | 14–15 | 11 information types; data rules |
| 9 | Alerts and history | 15–16 | 12 alert triggers; history rules |
| 10 | Unusual situations | 16–17 | 18 situations |
| 11 | Quality requirements | 18 | 10 quality attributes |
| 12 | Completion checklist | 18–19 | 14 items |
| 13 | Build and deployment | 19 | Local dev, Replit, SSO; "Must not be broken" list; no-invention rule |
| 14 | Build order | 19–20 | 6 feature slices |

FR page index: FR-01 p.5 · FR-02 p.5 · FR-03 pp.5–6 · FR-04 p.6 · FR-05 p.6 · FR-06 pp.6–7 · FR-07 p.7 · FR-08 p.7 · FR-09 p.7 · FR-10 p.7 · FR-11 pp.7–8 · FR-12 p.8 · FR-13 p.8 · FR-14 p.8 · FR-15 p.9 · FR-16 p.9 · FR-17 p.9 · FR-18 pp.9–10 · FR-19 p.10 · FR-20 p.10 · FR-21 p.10 · FR-22 pp.10–11.
Workflows: W1–W4 p.11 · W5 pp.11–12 · W6–W9 p.12 · W10 pp.12–13.

## 2. Product ecosystem
- **Core model:** like a library. Every item has one holder and one status; it moves only when the receiver accepts; every hand-over is permanently recorded, with photos where required (p.1).
- **Organisation:** one Central Manager; about 40 campus labs, one per college, each with one LA and an Instructor (one Instructor per 4–5 labs); many students per lab (pp.1–3).
- **Three independent lifecycles:** inventory status (9 values), lab (Active / Closing / Deactivated), student request (waiting / approved / rejected / cancelled / handed over / closed). Plus transfer-request, shipment, audit and day-end records. See `STATE_TRANSITIONS.md`.
- **Evidence model:** photos are required on hand-over and return, and on audit Present for items > ₹5,000. They're optional on flags. One photo per step (§8 p.15; §11 p.18).
- **Visibility model:** CM sees everything; LA sees own lab; Instructor sees assigned labs; Student sees own college's lab, In lab items, and own history. See `ROLE_PERMISSIONS.md`.

## 3. Requirement categorisation
| Category | Definition | Requirements |
|---|---|---|
| **CM-owned** | The CM performs it; delivered in Milestone 2 | FR-02, FR-03 (CM steps), FR-04, FR-06, FR-07 (view all, correct), FR-08, FR-09 (hand-back receipt), FR-11 (decide/start), FR-16 (view), FR-17 (view), FR-18, FR-19 (CM Home, Labs), FR-21 (CM read), FR-22; W1, W2.1–2, W5.1b–2, W7.1/3, W8.1/4/5, W9, W10 |
| **Shared foundation** | Cross-cutting, needed by every role; built in the CM milestone | FR-01 (staff auth, access guard, role menus), FR-05 (account model incl. SSO fields), FR-07 (scoped stock queries), FR-20 (history), status engine (§4), photo evidence (§5, §8), concurrency (§10), alerts infrastructure (§9), plain-language rules (§7, §11) |
| **Later-role dependent** | Performed by the LA, Instructor or Student; CM provides only contract and fixtures | FR-01 (student SSO), FR-05 (student), FR-09 (LA receipt), FR-10, FR-11 (LA ship/accept), FR-12, FR-13, FR-14, FR-15, FR-16 (run), FR-17 (close), FR-19 (other homes), FR-21 (student); W2.3, W3, W4, W5.1/3/4, W6, W7.2, W8.2/3 |

## 4. Traceability summary
- Central Manager requirements: **115 atomic requirements (CM-A01 … CM-S05)** in `CENTRAL_MANAGER_REQUIREMENTS.md`, each with a PRD page and an FR, W or § reference.
- Every FR-01 – FR-22 has a 15-field card in `REQUIREMENTS_MATRIX.md`.
- Every W1 – W10 step is analysed in `WORKFLOWS.md`.
- 15 defined inventory transition rows (T-00 – T-13, including T-01a) plus 1 undefined (T-14), 8 undefined status situations (U-01 – U-08), 5 lab transitions, 7 request transitions: `STATE_TRANSITIONS.md`.
- 33 edge cases: `EDGE_CASES.md`.
- 45 open questions: `OPEN_QUESTIONS.md`.

## 5. Contradictions and tensions found in the PRD
| # | Tension | Where | Q |
|---|---|---|---|
| C-1 | Deactivation "cannot **finish**" while items are With student vs "cannot **continue**" | FR-03 p.5 vs W8.2 p.12 | Q-19 |
| C-2 | "No step can be skipped" vs upload with destination "sends the items straight to shipment" | §4 p.4 vs FR-06 p.6 | Q-22 |
| C-3 | "Permanent history of every change of hands" vs FR-20's event list, which omits creation and staff reassignment | §2 p.2 vs FR-20 p.10 | Q-12, Q-22 |
| C-4 | Flagged is defined only as "on receipt", yet missing or damaged returns and audit Missing are problems with no status | §4 p.4 vs FR-15/16 p.9 | Q-03 |
| C-5 | Flagged hand-backs keep the lab Closing "until resolved", but no resolution action exists, so the lab could never be Deactivated | §10 p.17 vs FR-22 p.11 | Q-02, Q-16 |
| C-6 | W10 deactivates the old LA *before* reassigning their items, leaving a deactivated person responsible for a time | W10 pp.12–13 vs §8 p.15 | Q-29 |
| C-7 | "Every item has one status and one holder" with item-level **quantities** that split | §8 p.15 vs FR-09 p.7, FR-12 p.8 | Q-04 |
| C-8 | Only the CM creates staff accounts, but nothing creates the CM | §3 p.3 vs FR-04 p.6 | Q-18 |
| C-9 | "Handed over" is both an inventory status and a request status | §4 p.3 vs §8 p.15 | — (model them separately) |
| C-10 | PRD §14 orders the build by feature slice; the engineering brief orders it by role | §14 p.19 vs brief | Q-01 |

## 6. External dependencies
- **NxtWave SSO** (protocol, claims, test tenant): Q-11. Blocks the Student module only.
- **Replit hosting and backups:** Q-13.

## 7. Blocking summary (detail in `OPEN_QUESTIONS.md`)
- **Blocks Phase 00 architecture (B0):** Q-01, Q-02, Q-03, Q-04, Q-06, Q-14, Q-20, Q-22, Q-24, Q-28, Q-44 (and Q-11 for the account model).
- **Blocks a CM slice (B1):** M2.1: Q-12, Q-16, Q-17, Q-18, Q-19, Q-21, Q-29, Q-37 · M2.2: Q-07, Q-23, Q-25, Q-27, Q-35, Q-47 · M2.3: Q-08, Q-40 · M2.4: Q-10, Q-33 · M2.5: Q-09, Q-30, Q-31.
- **Blocks later roles only (B2):** Q-11, Q-32, Q-36, Q-38, Q-39.
- **Non-blocking (NB):** Q-05, Q-13, Q-15, Q-34, Q-41, Q-42, Q-43, Q-46.

## 8. Out of scope (confirmed from PRD §2 p.2 and §13 p.19)
Buying, vendors, prices and procurement · issue tickets · live updates · second approval · fines or penalties · charts, analytics or reports beyond Home · mobile app or phone layouts · email, WhatsApp or SMS · barcode or QR · student transfer requests · editing student profiles · any status, role, screen or rule not described.
