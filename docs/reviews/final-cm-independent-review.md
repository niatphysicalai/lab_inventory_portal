# Independent acceptance review: Central Manager milestone

- Reviewer: final-product-reviewer subagent (model: Opus 5.5, `claude-opus-5-5`)
- Date: 2026-12-02
- Scope: every PRD requirement that the Central Manager (CM) performs or monitors, or that needs a shared contract from the CM module. Invariants from CLAUDE.md §6. PRD/UI discrepancies and scope creep.
- Method: static reading of the PRD text, the code (`src/`, `db/`) and the tests (`tests/`). I did not trust any phase document's claims.
- Recommendation: **CONDITIONAL**. The verified CM implementation is solid. Do not release until F-01 to F-03 are decided or fixed (see §4).

## 0. Limits of this review (please read first)

1. **I could not read the PDF.** `Read` on `Lab Inventory Portal — PRD.pdf` failed because `pdftoppm` (poppler) isn't installed. I used `docs/reference/PRD_extracted.txt` throughout. The tables in PRD §4 (pp. 3–4) and §7 (pp. 13–14) are garbled in that copy, so I used `docs/product/STATE_TRANSITIONS.md` §1 for them. Q-14 (product owner to confirm the reconstructed tables) is still open. I didn't check them against the PDF.
2. **I ran no tests and no commands.** This session had only file-read, search and write tools (no shell), so I couldn't run `npm run verify`, `git status` or any test.
   - "Verified" below means three things: the code exists, I read an automated test that exercises it, and the test's assertions cover the requirement.
   - It does **not** mean I saw the test pass. The pass counts in `docs/HANDOFF.md` (e.g. "290 tests passed", line 41) are that session's claims. I didn't reproduce them.
3. **Real-PostgreSQL suites skip by default.** The files are `tests/db/concurrency.test.ts`, `qa-concurrency.test.ts`, `restricted-role.test.ts` and `services-concurrency.test.ts`. Each uses `describe.skipIf(!safe)` and needs `TEST_DATABASE_URL`. In a default `npm run verify` they don't run.
4. **Some tests are not Vitest tests.** The browser scripts in `tests/e2e/*.mjs` are run by hand and aren't part of the Vitest run. I count them as "not verified by an automated test".
5. **I didn't check anything on Replit**, and I didn't open the running app.

## 1. Counts per classification (88 requirements)

| Classification | Count |
|---|---|
| Fully implemented and verified | 53 |
| Implemented but not verified | 9 |
| Partially implemented | 3 |
| Not implemented | 1 |
| Blocked by unresolved product requirement | 7 |
| Dependent on a later role (fixture-proven at most) | 15 |

## 2. Requirement-by-requirement audit

Codes: **V** = verified · **I** = implemented, not verified · **P** = partially implemented · **N** = not implemented · **B** = blocked by an open question · **D** = dependent on a later role.

Test references use the form `file › "test title"`.

### 2.1 Access and accounts (FR-01, FR-05, §3)

| # | Requirement (PRD) | Class | Code evidence | Test evidence / note |
|---|---|---|---|---|
| A1 | Staff sign in with email and password (FR-01) | V | `src/app/api/v1/auth/sign-in/route.ts:6`, `src/server/auth/session.ts` | `tests/integration/api/auth.test.ts` › "signs in, sets a secure session cookie, and stores only the token hash" |
| A2 | A deactivated account can't sign in (FR-01) | V | `src/server/services/people/people-service.ts:203-229` | auth.test › "refuses wrong passwords, unknown emails and deactivated accounts with the same message"; › "deactivating a person ends their sessions on the next request" |
| A3 | After sign-in the CM lands on Home (FR-01) | I | `src/app/page.tsx:9` | No Vitest test of the redirect. Only `tests/e2e/*.mjs`. |
| A4 | Other roles can't open CM screens; a direct link is refused (FR-01, §12) | V | `src/data-access/server.ts:39-49`, `src/app/(cm)/cm/layout.tsx:10` | auth.test › "sends people without a session to sign-in, refuses other roles, and allows the CM"; `authorization.test.ts` › "is refused without a session (401) and for every other role (403), changing nothing" |
| A5 | Role and lab come only from the account (§3) | V | `src/domain/inventory/transitions.ts:24-30`, `src/server/services/shared/context.ts` | authorization.test › "a forged role, user or lab in the request has no effect" |
| A6 | Only the CM creates staff accounts and assigns labs (§3) | V | `src/contracts/auth/permissions.ts:64-99` | authorization.test (401/403 matrix); `tests/unit/contracts/contracts.test.ts` › "reserves CM-only actions for the Central Manager" |
| A7 | Students sign in through NxtWave SSO; account created automatically (FR-01, FR-05) | B (Q-11) | Interface only: `src/server/auth/sso/types.ts`, `complete.ts`. No provider. | `tests/integration/db/constraints.test.ts` › "upserts students from SSO without duplicates" (DB level only) |
| A8 | LA and Instructor land on their own Home | D | `src/app/page.tsx:9` sends non-CM users to `/sign-in` | — |
| A9 | First CM account (Q-18, decided in D-025) | V | `src/server/auth/bootstrap-cm.ts`; `db/migrations/0002_one_active_central_manager.sql:1` | auth.test › "the operator command creates the first CM once, with a forced password change" |
| A10 | Staff first password and reset (Q-17, decided in D-025) | V | `people-service.ts:106-197` | auth.test › "a created person gets a one-time password, must change it, and the password is never replayed"; › "reset-password issues a new one-time password and ends the person's sessions" |

### 2.2 Labs (FR-02, FR-03, FR-19 Labs, W1, W8, W9)

| # | Requirement | Class | Code evidence | Test evidence / note |
|---|---|---|---|---|
| B1 | Create a lab with name, college and location (FR-02, W1.1) | V | `src/server/services/labs/labs-service.ts:210-238`; `src/app/(cm)/cm/labs/_components/LabFormDrawer.tsx` | `tests/unit/services/labs-and-people.test.ts` › "creates and edits labs; one lab per college"; `endpoints.test.ts` › "creates, reads, edits and deactivates a lab; duplicates and stale versions are refused" |
| B2 | One lab per college | V | `db/migrations/0000_core_schema.sql:405` | constraints.test › "refuses a second lab for the same college, case-insensitively" |
| B3 | Assign the LA and Instructor afterwards; one LA per lab; an Instructor covers several labs | V | `labs-service.ts:264-298`; `0000_core_schema.sql:406` | labs-and-people › "assigns staff: only an active person of the right role, one lab per Lab Associate; Instructors cover many labs"; constraints › "allows only one lab per Lab Associate, but an Instructor may cover many labs" |
| B4 | Any detail can be changed at any time (FR-02) | B (Q-21) | College key isn't editable: `src/contracts/api/labs.ts:22-28` | Name, college name and location are editable and tested (B1) |
| B5 | The lab is matched to the college ID or name from SSO (FR-02, §13) | B (Q-20, Q-11) | The code matches `collegeKey` against `student.collegeId` only: `src/server/services/overview/monitoring-service.ts:279-281` | See F-07 |
| B6 | The Labs list shows every lab (Active, Closing, Deactivated) with its LA, Instructor and item count (FR-03, FR-19) | V | `src/app/(cm)/cm/labs/page.tsx:55-110` | `monitoring-and-reliability.test.ts` › "Home shows pending work counts and the CM's alerts" (asserts itemCount); `requirement-gaps.test.ts` › "a Deactivated lab, its history and its items' history stay readable" |
| B7 | The Labs list shows the latest audit date (FR-19) | I | `labs/page.tsx:88-94` | `latestAuditDate` isn't asserted by any test (grep of `tests/` finds nothing) |
| B8 | Opening a lab shows each item's holder and status (FR-19) | I | `src/app/(cm)/cm/labs/[labId]/page.tsx:86-116`; `labs-service.ts:157-163` | Lab GET is only asserted for `itemCount` / `allocations: []` (`cross-role.test.ts:91`, `endpoints.test.ts:87`). The item-level holder is verified (H11). |
| B9 | The CM chooses Deactivate, the lab shows Closing, and the LA is alerted (FR-03, W8.1, §9) | V | `labs-service.ts:304-333` | labs-and-people › "closure: Closing → hand-back → CM accepts the last item → Deactivated (FR-03, W8)" (asserts `LAB_DEACTIVATION_STARTED`) |
| B10 | Deactivation can't finish while any item is With student (FR-03, §10) | V | `src/domain/labs/lifecycle.ts:28-59` | labs-and-people › "items with a student block closure; hand-back needs a Closing lab"; cross-role › "student-held inventory keeps a lab Closing and is listed as the blocker" |
| B11 | The LA ships every In lab item back (FR-03, W8.3) | D | `src/server/services/movement/handbacks-service.ts`. **No route**: there's no `labs/[id]/handbacks` under `src/app/api/v1` (D-025 item 10). | Only a fixture with the LA's context: cross-role › "lab hand-back: …" |
| B12 | The CM checks and accepts each item; missing or damaged items are flagged and stay with the LA (FR-03, W8.4, §10) | V | `src/server/services/movement/shipments-service.ts:234-379`; `transitions.ts:129-142, 477-496`; `src/app/(cm)/cm/incoming/[shipmentId]/ReceiptEditor.tsx` | labs-and-people › "a flagged hand-back keeps the lab Closing, with the Lab Associate still responsible (§10, Q-16)"; `transitions.test.ts` › "hand-back flags are made by the Central Manager and stay with the Lab Associate" |
| B13 | The CM's acceptance of the last item deactivates the lab (FR-03 Check) | V | `shipments-service.ts:369-373`; `src/server/services/labs/closure.ts:19-31` | cross-role › "lab hand-back: CM deactivates → LA ships back → CM accepts the last item → lab Deactivated" |
| B14 | A Deactivated lab has no stock and no open requests; its history stays viewable | V | `lifecycle.ts:28-42` (HELD, INCOMING, OPEN_REQUESTS blockers) | `rules.test.ts` › "lists blockers and finishes only when there are none"; requirement-gaps › LAB-10 |
| B15 | Flagged hand-backs are resolved so a Closing lab can finish (§10 "until resolved") | B (Q-02, Q-16) | Nothing moves an item out of Flagged: `transitions.ts:9-12` | transitions.test › "defines no way out of Flagged (Q-02 undefined, never invented)". A lab with a flagged hand-back stays Closing forever. |
| B16 | Students of a Deactivated lab see "lab not active" | D | — | — |
| B17 | The CM reactivates a Deactivated lab (FR-03, W9) | V | `labs-service.ts:336-359` | labs-and-people › "begin deactivation of an empty lab finishes at once (decision 2026-12-02); reactivate brings it back" |
| B18 | Closure with pending reservations, requests, transfers or in-transit items; ordering; cancelling a closure | B (Q-06, Q-19, Q-37) | `transitions.ts:501-503, 523-528`; `lifecycle.ts:4` | — |
| B19 | An empty lab finishes at once (PO decision D-024 item 3) | V | `labs-service.ts:329` | Same test as B17 |

### 2.3 People (FR-04, W10)

| # | Requirement | Class | Code evidence | Test evidence / note |
|---|---|---|---|---|
| C1 | Add a person with name, email and role (LA or Instructor) | V | `people-service.ts:106-132`; `src/contracts/domain/enums.ts:12` | labs-and-people › "creates staff with unique emails (case-insensitive) and never changes roles" |
| C2 | Each email is used once | V | `0000_core_schema.sql:410` | constraints.test › "refuses a duplicate staff email, case-insensitively" |
| C3 | The CM can edit a person | V | `people-service.ts:135-162` | Same test as C1; endpoints › "creates staff with a unique email and serves Home" |
| C4 | Deactivate, never delete; history keeps the name | V | `db/migrations/0001_integrity.sql:31-35` | labs-and-people › "deactivates (never deletes), ends sessions, and warns about what the person still holds (Q-29)"; `attacks.test.ts` › "a deactivated person keeps their name on history" |
| C5 | Replacing an LA: assign the new person and reassign items and tasks (FR-04, W10) | V | `people-service.ts:236-311`; `src/server/services/labs/reassign.ts` | labs-and-people › "replacing a Lab Associate moves everything they hold for the lab, with one history line each (Q-12 decision)"; › "replaces a person on all their labs and reassigns their items in one transaction (W10)"; requirement-gaps › PPL-06 |
| C6 | The CM never adds students (FR-05) | I | `CREATABLE_STAFF_ROLES` in `enums.ts:12` | I found no test that sends `role: 'STUDENT'` to POST /staff |

### 2.4 Stock (FR-06, FR-07)

| # | Requirement | Class | Code evidence | Test evidence / note |
|---|---|---|---|---|
| D1 | Upload a spreadsheet; every row is checked and problems are listed row by row | V | `src/server/services/stock/stock-service.ts:100-124, 312-337` | `stock.test.ts` › "refuses the whole file when any row is invalid, reports every row, and saves nothing"; endpoints › "refuses invalid contents (422 with row errors), duplicate serials, Excel (415) and oversized files (413)" |
| D2 | Name, quantity and unit cost are required; serial or tag is optional | V | `src/domain/stock/import-rows.ts:42-95` | `rules.test.ts` › "reports every invalid row at once, with row numbers" |
| D3 | A repeated serial or tag is refused | V | `import-rows.ts:80-88`; `0000_core_schema.sql:425` | constraints › "refuses a repeated serial or tag number, case-insensitively" |
| D4 | Nothing is saved until every row is valid | V | `stock-service.ts:326-336` (one transaction) | stock.test (as D1) |
| D5 | Add one item at a time | V | `stock-service.ts:340-372`; `src/app/(cm)/cm/stock/upload/AddOneItemForm.tsx` | stock.test › "creates one item With Central Manager and writes one creation history line (FR-06)" |
| D6 | A destination lab sends the items straight to shipment | V | `stock-service.ts:167-181` | stock.test › "upload with a destination is two recorded steps shown as one expandable entry (Q-22 decision)" |
| D7 | "Uploads a spreadsheet" (file format) | P | CSV only (D-025 item 3). The UI still invites `.xlsx`: `UploadFileFlow.tsx:47-49, 213, 218` | See F-06 |
| D8 | The stock list shows name, quantity, lab, status and holder; it can be searched; the CM filters by lab (FR-07) | V | `src/app/(cm)/cm/stock/StockTable.tsx:71-75`; `stock/page.tsx:50-63` | stock.test › "searches and filters stock, showing the current holder (FR-07)" |
| D9 | The CM corrects an item and every correction is written to history (FR-07) | V | `stock-service.ts:375-463` | stock.test › "corrects descriptive fields with a history line and refuses quantity, status or holder changes (FR-07, Q-07)". The scope of a correction is still Q-07. |

### 2.5 Moving items (FR-08 to FR-11, W2, W5, §10)

| # | Requirement | Class | Code evidence | Test evidence / note |
|---|---|---|---|---|
| E1 | Ship With Central Manager items and quantity to a lab; they become In transit and the CM stays responsible (FR-08, W2.2) | V | `shipments-service.ts:101-138, 206-228`; `transitions.ts:88-100`; `src/app/(cm)/cm/send/SendWizard.tsx` | `shipments.test.ts` › "PRD worked example: 100 → ship 30 → accept 25, flag 5 → 70 / 25 / 5 with the right holders"; › "only ships stock that is With Central Manager, to an Active lab with a Lab Associate (Q-27)" |
| E2 | The LA sees the shipment under Incoming; other labs don't (FR-08) | D | Scoping: `shipments-service.ts:165-171` | read-scope › "lab staff see only their own lab's shipments" (scoping is verified; the LA screen doesn't exist) |
| E3 | The receiving LA accepts or flags each item; accepted + flagged = sent (FR-09, W2.3–4) | D | Shared service `shipments-service.ts:234-379`; `src/domain/movement/receipt.ts`. Route exposed; no LA screen. | Fixture: shipments.test (LA context); `rules.test.ts` › "accepted + flagged must equal sent" |
| E4 | The CM receives hand-backs: Accept, or Flag with a note and an optional photo (FR-09) | V | `src/app/(cm)/cm/incoming/page.tsx`, `ReceiptEditor.tsx:199-201, 242-315` | cross-role hand-back test; `hardening.test.ts` › "a photo can only be attached by its uploader, and only once" |
| E5 | Flagged items stay with the sender and appear in Problems (FR-09) | V | `transitions.ts:143-156, 477-496`; `shipments-service.ts:317-349` | shipments.test (worked example); monitoring › "Home shows pending work counts…" (asserts the problem) |
| E6 | A photo on a flag is optional | V | `transitions.ts:152` | `transitions.test.ts` › "a flag needs a note; a photo is optional; the sender stays responsible" |
| E7 | The LA asks for a transfer; it appears in the CM's pending list and moves nothing (FR-10) | D | `src/server/services/movement/transfers-service.ts:117-160`. No LA route. | Fixture: `transfers.test.ts` › "full path: request → go ahead → …" |
| E8 | The CM declines a request with a note (FR-11) | V | `transfers-service.ts:163-194`; `src/app/(cm)/cm/transfers/DeclineButton.tsx` | transfers.test › "declining needs a note; the first decision wins" |
| E9 | The CM starts a transfer on their own or from a request; items become Reserved for transfer (FR-11, W5.2) | V | `transfers-service.ts:200-286`; lab page "Move items to another lab" `labs/[labId]/page.tsx:76-84` | transfers.test › "full path …"; requirement-gaps › TRF-07 |
| E10 | Only the CM starts a transfer; items with a student can't move | V | `transitions.ts:170-182, 371-377` | transfers.test › "student-held or student-reserved items can never be transferred"; transitions.test › "student-held or student-reserved stock can never be transferred (PRD §4 p.4)" |
| E11 | The source LA ships and stays responsible; the receiving LA accepts (FR-11, W5.3–5) | D | `transfers-service.ts:292-340` (no route) | Fixture: transfers.test full path; cross-role › "transfer: CM starts → supplying LA ships → receiving LA accepts" |
| E12 | A transfer that is never accepted stays In transit and the CM sees it as open (§10) | I | `src/app/(cm)/cm/transfers/page.tsx:144-191` | No test asserts the in-progress view |
| E13 | Two people act at once: the first action wins and the second is told (§10) | V | `src/server/services/shared/transition.ts:77-81`; `0001_integrity.sql:106-113` | shipments.test › "stale state: the first action wins and the second is told the item has changed"; transfers.test › "simultaneous reservations of the same stock: the first wins, the second is told it changed"; quantity-and-transactions › "two commands with the same expected version: exactly one succeeds, the other gets ITEM_CHANGED". Real-PostgreSQL versions skip by default. |
| E14 | Cancel or recall a shipment or transfer | B (Q-35) | Correctly not built: `transfers-service.ts:7` | — |

### 2.6 Borrowing as seen by the CM (FR-12 to FR-15, FR-21)

| # | Requirement | Class | Code evidence | Test evidence / note |
|---|---|---|---|---|
| F1 | Request, approve, hand over, accept, return and accept return | D | Domain rules only: `transitions.ts:157-169, 196-247`. No services or routes (grep of `src/server` for `handover.perform` and `studentRequest.decide` finds nothing). | transitions.test, per-transition tests T-06, T-09 to T-12 |
| F2 | Hand-over and return can't finish without a photo | D | `transitions.ts:205, 244, 396-401` | transitions.test › "hand-over and return need a photo" |
| F3 | The CM reads a student's log (FR-21) | V | `monitoring-service.ts:274-301`; `src/app/(cm)/cm/students/[studentId]/page.tsx` | read-scope › "student log: students see only themselves; lab staff only students of their labs" (asserts the CM is non-null) |
| F4 | A return comes back missing or damaged → Problems (FR-15) | D | No writer exists. Status outcome is Q-03. | Problems display via fixture: requirement-gaps › "Missing-in-audit and returned-missing-or-damaged problems appear, filter by source and link to item history" |

### 2.7 Audit and day-end (FR-16 to FR-18, W6, W7)

| # | Requirement | Class | Code evidence | Test evidence / note |
|---|---|---|---|---|
| G1 | The CM sees all audits and opens any lab's audits by date (FR-16) | V | `monitoring-service.ts:222-245`; `src/app/(cm)/cm/audits/page.tsx:116-133` | monitoring › "shows submitted audit results only, with Missing counts"; cross-role › "audit results and day-end records written for a lab are what the CM sees" |
| G2 | The audit shows two groups, In lab and With student (with the student's name) | I | `src/app/(cm)/cm/audits/[auditId]/page.tsx:19-20, 108-120` | Tests only insert IN_LAB lines. The With student rendering isn't asserted. |
| G3 | An item above ₹5,000 needs a photo to be marked Present (FR-16, §8, §12) | D | **No enforcement anywhere**: only the constant `enums.ts:139` and UI text | See F-02. Q-05 is open. |
| G4 | Items marked Missing appear in Problems | D | No audit-submit service | Display via fixture (requirement-gaps AUD-03) |
| G5 | The CM sees which labs closed their day (FR-17, W7.3) | V | `monitoring-service.ts:248-271`; `audits/page.tsx:44-113` | monitoring Home test (dayEnd assertions); cross-role audit/day-end test |
| G6 | The LA ticks and closes the day; a day closes only when every item is ticked (FR-17) | D | DB guard `0001_integrity.sql:249-264`. No LA service or route. | constraints › "closes a day only when every checklist item is ticked" |
| G7 | The CM adds, renames, reorders or removes checklist items; the change applies from the next day; closed days keep their list (FR-18) | V | `src/server/services/audit/checklist-service.ts:44-67`; `0001_integrity.sql:25` | monitoring › "each save is a new version from tomorrow; today keeps its list; history is preserved"; seed-and-checklist › "picks the checklist version in force on a day (later saves win, closed days keep theirs)" |
| G8 | The LA can't open checklist settings (FR-18) | V | `permissions.ts` (no `checklist.edit` for LA); page guard | authorization.test 403 matrix |

### 2.8 Overview, alerts and records (FR-19, FR-20, FR-22, §9, §11, §13)

| # | Requirement | Class | Code evidence | Test evidence / note |
|---|---|---|---|---|
| H1 | CM Home shows transfer requests to decide, flagged items, labs closing and labs that haven't closed the day; each line opens its screen (FR-19) | V | `monitoring-service.ts:88-176`; `src/app/(cm)/cm/page.tsx:20-51` | monitoring › "Home shows pending work counts and the CM's alerts"; cross-role (asserts the not-closed href) |
| H2 | The CM finds any item and its holder in ≤ 3 clicks from Home (FR-19) | I | `src/components/layout/GlobalSearch.tsx:122-147` (result shows status and holder; 1 click to the item page); `page.tsx:87-101` | Only `tests/e2e/ui-audit.mjs:253-261` (manual script) |
| H3 | Problems shows flagged-on-receipt, audit Missing and returned missing or damaged, each with lab, item, reporter and time; each line opens history (FR-22) | V | `monitoring-service.ts:199-219`; `src/app/(cm)/cm/problems/page.tsx` | requirement-gaps › "Missing-in-audit and returned-missing-or-damaged problems appear, …" |
| H4 | "The CM decides what to do" on a problem | B (Q-02, Q-31) | Read-only by design: `problems/page.tsx:18-21` | — |
| H5 | Alert → CM: items flagged on receipt (§9) | V | `shipments-service.ts:343-348` | monitoring Home test (asserts `FLAGGED_ON_RECEIPT`) |
| H6 | Alert → CM: LA asks for a transfer | D | `transfers-service.ts:144-149` | Fixture: transfers.test (asserts `TRANSFER_REQUESTED`) |
| H7 | Alert → CM: LA ships items back from a closing lab | I | `handbacks-service.ts:78-79` | No test asserts the `HANDBACK_SHIPPED` **alert** (the test matches are history events) |
| H8 | Alert → CM: audit submitted with Missing items | **N** | Missing from `ALERT_TYPES` (`src/server/alerts/alerts.ts:8-16`); `monitoring-service.ts:41-49, 171` falls back to "Something changed." | See F-04 |
| H9 | Alerts the CM's actions raise for others (shipment sent, transfer started or shipped, deactivation started) | D | `shipments-service.ts:130-136`; `transfers-service.ts:276-282, 330-336`; `labs-service.ts:322-328` | shipments.test (SHIPMENT_SENT); labs-and-people (LAB_DEACTIVATION_STARTED); transfers.test (TRANSFER_SHIPPED); TRANSFER_STARTED untested. The recipients have no Home. |
| H10 | Alerts show on Home after the next page load; no email, SMS or WhatsApp (§9, §2) | V | `alerts.ts:1-4`; no messaging code found | monitoring Home test. Read and dismiss lifespan is Q-30. |
| H11 | Item page: details, holder, status and history (§7, FR-20) | V | `src/app/(cm)/cm/items/[itemId]/page.tsx`; `stock-service.ts:227-261` | cross-role › "receiving Lab Associate acceptance moves the holder; every CM screen agrees" |
| H12 | Each history line has date and time, who, from, to, the status change, and any note or photo; every listed event writes one (FR-20) | V | `transition.ts:102-124`; `0000_core_schema.sql:103-125` | requirement-gaps › "history lines equal committed status changes across create, ship, partial receipt and flag"; › "In lab → Reserved for transfer → In transit → In lab, with the right person responsible at each step" |
| H13 | History can't be edited or deleted by anyone (FR-20, §11) | V | `0001_integrity.sql:8-38`; `db/roles/restricted-app-role.sql:24-37` | append-only › "rejects UPDATE and DELETE on history lines"; › "rejects TRUNCATE of history"; attacks › "no API route can update or delete history, photos or problems"; restricted-role › "cannot edit, delete or truncate history and evidence, or switch their protection off" (real PostgreSQL only; skips by default) |
| H14 | The CM sees all history (FR-20) | V | `stock-service.ts:189-201` | read-scope › "item history: CM sees all; other lab's staff see nothing; a student sees only their own lines" |
| H15 | A photo comes from the camera or a chosen file; if neither works, the screen explains why (§5, §10) | I | `src/components/domain/PhotoInput.tsx:13-14, 118-142, 185` | No automated test of PhotoInput |
| H16 | Backups: data and photos are backed up (§11) | P | Docs and a local drill only (`docs/deployment/BACKUP_AND_RECOVERY.md`). S2 is open: `PHASE_STATUS.md:107`, `DECISIONS.md:208` | See F-03 |
| H17 | The portal is deployed on Replit (§13) | P | `.replit`, `src/server/storage/replit-photo-store.ts`, `src/instrumentation.ts` | `deployment-config.test.ts` (config and driver). Nothing checked on Replit. |
| H18 | An item never shows two holders or two statuses (§11, §8) | V | `0000_core_schema.sql:78-101` (single NOT NULL `status` and `responsible_user_id` per allocation); `0001_integrity.sql:86-118` | constraints › "requires a valid status shape and a holder that fits the status" |

## 3. Invariants (CLAUDE.md §6)

| Invariant | Holds? | Evidence |
|---|---|---|
| One holder and one status per allocation | **Yes** | One `status` and one `responsible_user_id` column (both NOT NULL), plus status-shape CHECKs: `0000_core_schema.sql:82-83, 93-100`. Holder role per status: `0001_integrity.sql:86-118`. Test: constraints › "requires a valid status shape and a holder that fits the status". |
| The sender stays responsible until the receiver accepts | **Yes** (for every implemented transition) | `responsibility: 'KEEP'` on T-01, T-05, T-08, T-09, T-11, T-13; `TO_ACTOR` only on acceptances (`transitions.ts:88-260`). Test: transitions.test › "moves responsibility only on acceptance (T-02, T-03, T-04, T-10, T-12)"; requirement-gaps TRF-07. |
| Transitions only follow the approved state machine | **Yes in application code. Not enforced by the database.** | Every service goes through `transition()` → `applyTransition()` (`transition.ts:77-126`). The only other writer of allocations, `reassignResponsibility`, changes the holder, not the status (`reassign.ts:25-29`). The DB checks shape and holder role but not the from→to edge (`docs/database/INTEGRITY_RULES.md:47` states this). Tests: transitions.test › "covers exactly T-01 – T-13 and only the nine approved statuses", › "refused from every other status", › "refused for every other role". |
| Quantity conservation | **Yes** | Deferred commit-time check `0001_integrity.sql:125-160`; `allocations_quantity_positive`. Tests: quantity-and-transactions › "refuses at commit any transaction that creates or loses units"; monitoring › "the database's commit-time quantity check rolls back a command that loses units"; security › "negative, zero, fractional and excessive quantities; …". |
| Permanent history | **Yes** (DB triggers plus the restricted app role) | See H13. |
| Photo evidence protection | **Partly** | DB rows are append-only (`0001_integrity.sql:25`) and re-use is blocked (`movement/shared.ts:82-98`). The store is write-once (deployment-config › "is write-once: an existing key is never overwritten"). **But** Replit App Storage objects can be deleted by the Replit App owners (D-028 item 1, `DECISIONS.md:218`). The backups that would mitigate this are not done (S2). See F-03 and F-05. |
| Unauthorized access is rejected server-side | **Yes** | Permission plus scope per request: `src/server/http/handler.ts` (D-025 item 5); page guard `src/data-access/server.ts:39-63`. Tests: authorization.test (all four titles); attacks › "lab staff cannot reach another lab's records; the receiver is always the signed-in account". |
| Labs and people are never hard-deleted | **Yes** | `0001_integrity.sql:31-35`; no DELETE route (route list under `src/app/api/v1`). Test: append-only › "keeps people, labs and items: delete is refused (deactivate instead)". |
| Lab deactivation follows the full PRD workflow | **Partly** | CM steps W8.1, W8.4 and W8.5 are verified (B9, B12, B13). W8.3 (the LA ships back) has no route or screen (B11). The flagged-item resolution needed to finish is blocked (B15). The W8.2 ordering is permissive (F-12). |
| Checklist changes don't rewrite history | **Yes** | Versions and items are append-only (`0001_integrity.sql:25`). Each save inserts a version from tomorrow (`checklist-service.ts:56-63`). A day-end record pins its version (`monitoring-service.ts:261`). Tests: G7. |
| Serial or tag numbers are unique | **Yes** | `0000_core_schema.sql:425`; constraints test (D3) |
| Exactly one history line per status change | **Yes** | `transition.ts:102-124`; requirement-gaps HIS-03 |

## 4. Findings (discrepancies, risks, scope creep)

No **Critical** finding: I found no invariant that the implemented code breaks.

### High

- **F-01 (High) The CM can create work that no one can finish or undo, live in production.**
  - The CM screens can do three things that hand work to other roles:
    - deactivate a lab that holds stock (`labs-service.ts:304-333`);
    - start a transfer (`transfers-service.ts:200-286`);
    - ship to a lab (`shipments-service.ts:206-228`).
  - The counterpart steps have no route or screen:
    - LA hand-back and transfer ship aren't exposed (D-025 item 10; no such route under `src/app/api/v1`);
    - an LA who signs in is redirected away (`src/app/page.tsx:9`).
  - No cancel or undo exists either: no Closing → Active (Q-37, `lifecycle.ts:4`) and no shipment or transfer cancel (Q-35).
  - The deactivate dialog even allows deactivation when "No Lab Associate is assigned, so nobody can ship items back yet" (`LabLifecycleButton.tsx:91-92`).
  - In production, a deactivated lab with stock stays Closing indefinitely, and reserved transfer stock stays Reserved for transfer, until M3 ships.
  - This is correct per the PRD's order but is an operational trap. The product owner should decide whether to release the CM module before the LA module, or to hide these actions until then.
- **F-02 (High) The ₹5,000 audit photo rule has no shared enforcement anywhere.**
  - CLAUDE.md §6 lists it as an invariant, and PRD §12 has it as a completion item.
  - The code only has the constant (`enums.ts:139`) and UI text (`audits/[auditId]/page.tsx:33`, `AddOneItemForm.tsx:76`, `CorrectItemDrawer.tsx:141`).
  - `src/domain/audit/rules.ts`, planned in `docs/architecture/FOLDER_STRUCTURE.md:54`, doesn't exist.
  - There's no DB check: audit lines can be stored PRESENT without a photo, and tests do exactly that through `auditsRepository.start` (`cross-role.test.ts:251-266`).
  - Right now no production path creates audits, so the rule is not broken today. But the shared contract the CM monitors is missing, and Q-05 (unit vs line cost; strict >) is still open. The team's own docs record this honestly (`docs/testing/TEST_CASES.md:115`).
- **F-03 (High) Backups (PRD §11) aren't in place.**
  - S2 is an open release blocker (`PHASE_STATUS.md:107, 125`; `DECISIONS.md:208`).
  - Together with F-05, there's currently no protection against losing photos stored in Replit App Storage.

### Medium

- **F-04 (Medium) The PRD §9 alert "Audit submitted with Missing items → Central Manager" is missing from the shared alert contract.**
  - It's not in `ALERT_TYPES` (`alerts.ts:8-16`). Unknown types render as "Something changed." (`monitoring-service.ts:171`), which matches open UI issue H4.
- **F-05 (Medium) Photos can be deleted on Replit.**
  - The PRD says photos "cannot be changed or removed by anyone" (§11), but the App Storage owners can delete objects (`DECISIONS.md:218`). This is accepted in D-028 and depends on F-03.
- **F-06 (Medium) The upload screen invites Excel, but the server refuses it.**
  - Screen: "Choose an Excel (.xlsx) or .csv file" and "Excel .xlsx or .csv" (`UploadFileFlow.tsx:49, 213`); the file picker accepts `.xlsx,.xls` (`:218`).
  - Server: `.xlsx` is refused with 415 (D-025 item 3).
  - This matches open UI issue H1. It contradicts the CLAUDE.md §12 rule that errors say what to do.
- **F-07 (Medium) Some pending product rules are encoded, against CLAUDE.md §11.** CLAUDE.md §11 says never to encode a rule that is pending in OPEN_QUESTIONS.
  - Q-24: "serial or tag means quantity 1" (`0000_core_schema.sql:140`; `import-rows.ts:89-94`; D-023 item 4 says "pending confirmation").
  - Q-33: an empty checklist is refused (`rules.test.ts` › "returns trimmed labels in order and refuses an empty list (Q-33)").
  - Q-20: the college match uses `collegeKey` against the SSO `collegeId` only (`monitoring-service.ts:279-281`). The PRD says "ID or name".
  - Q-09: "labs not closed the day" counts Active labs only, on IST days (`monitoring-service.ts:153-157`; D-024 item 12 says Q-09 is still open).
- **F-08 (Medium) Stock can be sent to a lab whose assigned Lab Associate is deactivated.**
  - `requireReceivable` checks only that `labAssociateId` is set (`transitions.ts:343-356`). Q-29 lets a deactivated LA stay assigned.
  - Shipments and transfers to such a lab would sit In transit with nobody able to accept them.
- **F-09 (Medium) Hand-back shipping is allowed while items are still With student.**
  - SHIP_HANDBACK has no such check (`transitions.ts:542-561`). PRD W8.2 says deactivation "cannot continue until none are With student"; FR-03 says "cannot finish".
  - The permissive reading was chosen while Q-19 is open. It should be recorded as a choice or decided.

### Low

- **F-10 (Low) The Labs "Sort" control does nothing.** "Most items" and "Oldest audit first" (`labs/page.tsx:44-52`) only work in the mock (`src/mocks/mock-source.ts:697-701`). `labsService.list` ignores `sort` (`labs-service.ts:131-141`).
- **F-11 (Low) The Home "Flagged items" count and its link disagree.** The count is current Flagged allocations (`monitoring-service.ts:99, 139-145`). The link opens the permanent Problems log filtered by source (`:141`), so the numbers can differ (Q-31).
- **F-12 (Low) The closing-lab detail line is wrong for outbound transfers.** It labels every In transit unit with `labId` = the closing lab as "waiting for your acceptance" (`monitoring-service.ts:121-124`). That includes outbound lab-to-lab transfers, which wait for another lab.
- **F-13 (Low) The CM can't see the log of a student whose college has no lab.** `studentLog` returns null for the CM in that case (`monitoring-service.ts:284`: `inLabScope` needs a lab id), although FR-21 gives the CM access.
- **F-14 (Low) The transfer's sender isn't updated when an LA is replaced.** `shipments.sender_id` stays the old LA (`reassign.ts` doesn't touch shipments). The Transfers page then says "<old LA> stays responsible" (`transfers/page.tsx:167, 173`) even though responsibility moved.
- **F-15 (Low) The audits "Has missing items" filter only filters the current page** (`audits/page.tsx:118-123`).
- **F-16 (Low) Transfer-request outcome labels are invented.** "Went ahead" and "Declined" (`transfers/page.tsx:122-127`) are shown while Q-40 (status names) is open.
- **F-17 (Low) Scope creep: stock overview endpoint.** `GET /api/v1/stock/overview` (units per status, overall and per lab; `monitoring-service.ts:178-196`) is a report that no screen uses. CLAUDE.md §7 excludes reports beyond the home screens. Recommend removing it or getting product-owner approval.
- **F-18 (Low) Scope creep: upload "Total value".** The upload preview shows "Total value" (`UploadFileFlow.tsx:281-282`). That's a price aggregate beyond unit cost (CLAUDE.md §7).
- **F-19 (Low) Open questions drift.** `docs/product/OPEN_QUESTIONS.md` still lists Q-12, Q-17, Q-18, Q-22, Q-23, Q-27 and Q-29 as open. `DECISIONS.md` D-024 to D-026 record product-owner answers for them.
- **F-20 (Low, reported but not checked by me)** Open UI issues H2 (history lines don't name the item) and H3 (broken-image icon for missing photos) from `docs/audits/UI_UX_AUDIT.md`.

## 5. Verified CM work vs work awaiting cross-role integration

- **Verified CM implementation (with automated tests):**
  - labs: create, edit, assign, deactivate (CM part), reactivate;
  - people: create, edit, deactivate, replace, reassign;
  - staff sign-in and session security;
  - stock: upload, add, correct, view, search;
  - shipping;
  - hand-back receipt and finishing deactivation;
  - transfer decide, decline and start;
  - checklist editing;
  - monitoring reads: Home, Problems, audits, day-end, student log, item history;
  - history and quantity invariants.
- **Awaiting real cross-role integration** (proven at most with test fixtures, or with no producer yet):
  - LA receipt of shipments and transfers;
  - LA transfer request and transfer ship;
  - LA hand-back ship;
  - all borrowing (Instructor approval, LA hand-over and return, Student accept and return);
  - audit run and submit (including the ₹5,000 rule and Problems from audits and returns);
  - day-end close;
  - Student SSO and Student, LA and Instructor Home screens;
  - delivery of alerts to non-CM recipients.

## 6. Couldn't determine

- Whether the reconstructed §4 and §7 tables match the PDF (no PDF rendering; Q-14).
- Whether the tests pass today (no shell). This includes whether the real-PostgreSQL suites pass. HANDOFF claims a 3/3 run and a later 5-test run; I didn't reproduce either.
- Replit behaviour: trigger and grant survival, restricted role (TD-05), proxy hops, App Storage.
- Real browser behaviour of the 3-click path, the camera fallback and the confirmation dialogs (manual e2e scripts only).
- Whether the "speed" quality requirement (§11) is met for about 40 labs. QA performance runs are paused (`PHASE_STATUS.md:106`). Several reads load up to 1000 rows (`labs-service.ts:161`; `monitoring-service.ts:99`), which I didn't measure.
