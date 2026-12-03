# Central Manager Milestone — Release Report

**Date:** 2026-12-02 · **Reviewer:** Principal Product Reviewer / Release Quality Auditor role (main session, Opus 5.5).

**Independent input:** the `final-product-reviewer` subagent (Opus 5.5) actually ran. It audited 88 requirements without seeing this report's conclusions, and its full findings are in `docs/reviews/final-cm-independent-review.md`. I re-checked every High and Medium finding against the code before including it.

**Disclosure:** the same main session wrote most of this implementation. This report doesn't approve it. **The product owner decides.**

**Sources:**
- **PRD:** the PRD PDF (1 Dec 2026), read through a fresh `pdftotext -layout` extraction of the PDF. Page images couldn't be rendered (no `pdftoppm`), so table layouts on pp. 3–4 and 13–14 come from the text layout.
- **Code:** at `main` `043fb81` plus the uncommitted working tree (security, QA and deployment-readiness work).

---

## 1. Executive summary
**What works:**
- Every Central Manager workflow that the CM performs alone is implemented end to end: UI → `/api/v1` → services → PostgreSQL.
- It's protected by server-side authorization, a pure state machine, database integrity triggers and a restricted database login.
- 290 automated tests and 9 real-PostgreSQL tests pass.
- No CLAUDE.md §6 invariant is broken by any implemented path.
- No mock data, fake responses, simulated approvals or authentication bypasses are in the running application.

**What isn't complete or proven:**
1. **Cross-role workflows aren't production workflows.**
   - Shipping, transfers and lab deactivation need a Lab Associate to act, and no Lab Associate screens or routes exist.
   - Those steps are verified **only through test fixtures**.
   - In production today, the CM could start work that nobody can finish or undo (F-01).
2. **Release blockers:**
   - **Backups (S2):** not configured on Replit.
   - **Deployment:** not done; nothing has been verified on Replit.
3. **QA phase unfinished:**
   - the browser E2E and performance runs were not executed in the QA phase;
   - §11 "Speed" has never been measured.
4. **Open defects:**
   - **Medium (F-08):** stock can be sent to a lab whose Lab Associate is deactivated;
   - four High content issues (H1–H4);
   - several Low items.

**Recommendation: Ready for sign-off with documented limitations.** This covers the CM milestone as a basis for starting the Lab Associate module. It is **not** approval for a production release or for real users (§13).

## 2. Requirement coverage matrix
The independent review classified 88 CM-relevant requirements (`docs/reviews/final-cm-independent-review.md`):

| Classification | Count |
|---|---|
| Fully implemented and verified | 53 |
| Implemented but not verified | 9 |
| Partially implemented | 3 |
| Not implemented | 1 |
| Blocked by unresolved product requirement | 7 |
| Dependent on a later role | 15 |

Summary by PRD feature. **"Fixture only"** means the other role's step is proven by a test fixture, not by a production screen.

| PRD | Requirement | Status | Evidence |
|---|---|---|---|
| FR-01 | Staff sign-in, deactivated refused, server-side checks | Fully implemented and verified | `src/server/auth/*`; `tests/integration/api/{auth,authorization}.test.ts`; `tests/security/*` |
| FR-01 | Student sign-in via NxtWave SSO | Dependent on later role / external (SSO spec, Q-11) | Interface only (`src/server/auth/sso.ts`) |
| FR-02 | Create and edit labs; one per college; assign later | Fully implemented and verified | `labs-service.ts`; `endpoints.test`, `labs-and-people.test` |
| FR-02 | Students matched to the lab by SSO college | Blocked (Q-11, Q-20) | College-ID matching only (F-07) |
| FR-03 | Deactivate → Closing → hand-back → CM accepts last item → Deactivated; reactivate; never deleted | CM steps verified; **LA hand-back is fixture only** | `labs-service.ts:304-333`; `cross-role.test` › lab hand-back; `append-only.test` (no delete) |
| FR-03 | Can't finish while items are With student | Verified | `cross-role.test` › student-held blocks closure |
| FR-03 | Closing → Active; resolve a flagged hand-back | Blocked (Q-37, Q-02/Q-16) | `src/domain/labs/lifecycle.ts:4` |
| FR-04 | Staff accounts, unique email, deactivate never delete, replace and reassign | Fully implemented and verified | `people-service.ts`; `labs-and-people.test`; `constraints.test`; QA `PPL-06` |
| FR-05 | Student auto-account and profile | Dependent on later role / SSO | Upsert contract tested (`constraints.test` › SSO upsert) |
| FR-06 | Upload stock (file or one item), row errors, all-or-nothing, unique serial, optional destination | Fully implemented and verified (CSV). `.xlsx` deferred (D-025, "CSV now") | `stock-service.ts`; `stock.test`; `endpoints.test` |
| FR-07 | View, search, filter by lab, correct with history | Fully implemented and verified | `stock.test`; `attacks.test` (injection) |
| FR-07 | Students see In lab only | Dependent on later role | Read rule not exercised by a student screen |
| FR-08 | Ship: In transit, CM stays responsible, only the target lab sees it | Fully implemented and verified | `shipments.test`; `read-scope.test` |
| FR-09 | Receive: accept or flag, partial, accepted + flagged = sent | CM hand-back receipt verified; **LA receipt fixture only** | `shipments.test`; `cross-role.test` |
| FR-10 | LA transfer request | Dependent on later role (service only) | `transfers.test` |
| FR-11 | CM decides, declines with a note, or starts; source LA ships; receiver accepts | CM steps verified; **LA steps fixture only** | `transfers.test`; `cross-role.test`; QA `TRF-07` |
| FR-12–15 | Borrowing, hand-over and return photos | Dependent on later role (state machine and photo rules exist) | `transitions.test` (PHOTO_REQUIRED on hand-over and return) |
| FR-16 | CM sees audits; Missing → Problems | Monitor views verified with fixture data | `monitoring-and-reliability.test`; QA `AUD-03` |
| FR-16 | ₹5,000 photo rule | **Not implemented** (no audit-submit contract) and blocked (Q-05) | F-02 |
| FR-17 | Day-end close | Dependent on later role. DB rules verified (all ticked; one per lab per day) | `constraints.test` |
| FR-18 | CM edits checklist; from next day; closed days unchanged | Fully implemented and verified | `monitoring-and-reliability.test`; `seed-and-checklist.test` |
| FR-19 | CM Home (requests, flagged, closing, not closed day); Labs overview; any item in ≤ 3 clicks | Implemented. Home and Labs verified by tests. **Three clicks:** a browser walkthrough (integration phase) reaches an item from Home via Find an item, but no automated assertion | `monitoring-service.ts:131-154`; `tests/e2e/cm-integration.mjs` |
| FR-20 | History: every change, immutable, scoped by role | Fully implemented and verified | `append-only.test`; `restricted-role.test`; `read-scope.test`; QA `HIS-03` |
| FR-21 | Student log (CM read) | Implemented, scoped. Data source is a later role | `read-scope.test` |
| FR-22 | Problems: flag, audit Missing, bad return → item history | Verified (audit and return problems written by fixtures) | QA `PRB-02/03` |
| §9 | CM alerts: flagged on receipt, transfer requested, hand-back shipped | Verified | `alerts.ts:8-16` |
| §9 | CM alert: audit with Missing items | **Not implemented** (F-04). The fixture shows "Something changed." (H4) | `alerts.ts` |
| §10 | First action wins; partial arrival; never-accepted transfer stays open | Verified (first wins); transfer-open view not asserted | `tests/db/qa-concurrency.test.ts` |
| §11 | Access control, accuracy, record keeping | Verified | §5 below |
| §11 | Speed (~40 labs) | **Not measured** | QA paused (`docs/testing/TEST_PLAN.md`) |
| §11 | Backups | **Not in place** (S2) | `docs/deployment/BACKUP_AND_RECOVERY.md` |
| §11 | Self-service (labs, staff, checklist without a developer) | Implemented | First CM via an operator command (`bootstrap:cm`, Q-18 decision) |

## 3. Functional verification: critical invariants
| Invariant | Holds? | Evidence |
|---|---|---|
| One holder and one status per allocation | Yes | NOT NULL `status` and `responsible_user_id`; status-shape CHECKs (`src/server/db/schema/inventory.ts:97-113`); holder-role triggers (`0001_integrity.sql`) |
| Sender responsible until receiver accepts | Yes | `transitions.ts`; QA `TRF-07` asserts the from/to holder at each step |
| Movement follows the approved state machine | Yes, in application code | Pure `applyTransition` T-01–T-13, every row × wrong status × wrong role (`transitions.test.ts`). The DB enforces shapes, not transition order |
| Quantities consistent, never negative | Yes | Deferred `QUANTITY_NOT_CONSERVED` check; `quantity > 0`; `tests/db/qa-concurrency.test.ts` CON-01–04 (8 sessions; 5 repeated runs green) |
| History permanent | Yes | Append-only triggers; restricted role lacks UPDATE and DELETE; no API route edits it. Restore drill kept history intact |
| Photo evidence protected | Partly | Write-once keys, no delete API, bound to the uploader and used once. **Replit App Storage owners can delete objects** (no versioning); backup not yet built |
| Unauthorized access rejected | Yes | 30 CM operations × 4 non-CM identities → 401/403 with no change (`authorization.test.ts`); identity only from the session |
| Labs and people never hard-deleted | Yes | Delete-refusing triggers (`append-only.test` › keeps people, labs and items) |
| Lab deactivation follows the full workflow | CM side yes; LA hand-back fixture only | `cross-role.test`. A flagged hand-back keeps the lab Closing, with no resolution action (Q-02/Q-16) |
| Checklist changes don't rewrite history | Yes | Versioned from tomorrow; closed days keep their version (`seed-and-checklist.test`) |

## 4. Architecture review
- **Overall:** a modular monolith with lint-enforced layer boundaries: domain (pure) → services (`runCommand`: one transaction plus an idempotency key) → repositories → thin routes (39 files, 46 handlers). Contracts are Zod-validated and shared by the UI and the API.
- **Data access:** reads go through server services; every command goes through `/api/v1`. No mock path is in the running app (`src/data-access/server.ts:17`).
- **Database:** 21 tables; integrity lives in the database (CHECKs, triggers, deferred conservation). Migrations are forward-only, and drift is checked (`drizzle-kit check`).
- **Maintainability:**
  - consistent error envelope with plain-language messages;
  - no TODO/FIXME affecting behaviour;
  - documentation per layer.
  - **Weak spots:**
    - the transition order is enforced only in application code;
    - an unused `POST /staff/:id/reassign` route (the UI replaces a Lab Associate with two commands; the result is valid if the second fails);
    - the unused `/stock/overview` endpoint (independent review F-17).
- **Future-role compatibility: good.** All four roles exist in `ROLE_PERMISSIONS`, `AuthContext` and lab scope. The state machine covers borrowing, returns and transfers, and services exist for LA receipt, transfer ship and hand-back. Audits, the day-end schema, an SSO interface and student upsert exist. **Missing:** the audit-submit contract with the ₹5,000 rule (F-02), the SSO provider (external), and the LA, Instructor and Student routes and screens.

## 5. Security review
- **Results:** 0 Critical. One High open: **S2 backups**. S1 and S3–S10 are fixed and regression-tested (`docs/audits/SECURITY_AUDIT.md`).
- **Authentication:** Argon2id, hashed DB sessions, idle and absolute expiry, throttling by delay (not lockout), forced change of one-time passwords, CSRF Origin check, Secure and HttpOnly cookies.
- **Headers:** CSP, frame denial and HSTS in production builds.
- **Production mock audit (this phase):**
  - **Clean:** no hardcoded production data, fake responses, simulated success, role switching or auth bypass found. `src/mocks` is imported only by tests and the development seed. The seed refuses production, https origins and anything without `ALLOW_DEV_SEED=1`.
  - **Error handling:** every `catch` shows a message or deliberately treats bad input as "no session". No silent failures found.
- **Residual:**
  - CSP still allows `'unsafe-inline'` scripts (nonce follow-up);
  - the restricted DB login on Replit isn't confirmed (TD-05);
  - the repository was public at the last check (the product owner is changing it);
  - 6 moderate npm advisories (`uuid` via Google Cloud Storage).

## 6. UI/UX review
- **Audit:** `docs/audits/UI_UX_AUDIT.md` covered 31 screens × 4 viewports and axe-core. Medium and Low items are fixed; axe reports 0 violations.
- **Open High content issues (left out of scope by the product owner):**
  - H1: the upload screen invites Excel files, which the server refuses (independent review F-06);
  - H2: lab history lines don't name the item;
  - H3: broken-image icons for photo records without a file. `PhotoThumb` has a fallback, but it misses images that fail before the page becomes interactive (`docs/audits/UI_UX_AUDIT.md`);
  - H4: the audit-Missing alert text.
- **Independent review Low items:**
  - the Labs "Sort" control does nothing: `sort` is accepted but not applied (`src/app/(cm)/cm/labs/page.tsx:44-51`);
  - "Total value" on the upload preview is not in the PRD (F-18).
- **PRD §7** Lab Associate screen rules don't apply yet: no LA screens exist.

## 7. Test results (actually run, 2026-12-02)
| Suite | Result |
|---|---|
| `npm run verify`: format, lint, typecheck, 26 files and 290 tests, build | **Pass** (local, idle machine). A busy-machine run had 6 PGlite start-up timeouts, so the suite is load-sensitive |
| Same, on a **fresh clone** after a clean `npm ci` | **Pass** (third run, after fixing a `.gitignore` rule that hid `src/server/storage/`) |
| `npm run test:db` on real PostgreSQL 17 | **Pass**: 4 files, 9 tests |
| Concurrency stress (8 sessions), repeated 5× | **Pass**: 20/20 |
| Production start (`next start`, restricted login, fictional data) | **Pass**: pages, sign-in, CSRF, headers, restart persistence; unsafe settings refused with exit 1 |
| Backup and restore drill (local) | **Pass**: identical counts and history checksum; protections kept |
| Browser E2E scripts (`tests/e2e/*.mjs`) | **Not run in QA or this phase.** They last passed in the integration phase (67/67, 11/11, 7/7, 9/9), before the security hardening. Edge was checked under the new CSP during the security audit. `npm run test:e2e` runs nothing (no `*.spec` files) |
| Performance | **Not run** |
| Anything on Replit | **Not run** (no access) |

## 8. Known limitations
1. **No Lab Associate module (F-01).** Shipments to labs, transfers and lab deactivation start from the CM but can't be finished in production. Nothing can cancel them either (Q-35, Q-37).
2. **₹5,000 audit photo rule** has no server-side contract yet (F-02, Q-05).
3. **Flagged items** have no resolution action (Q-02/Q-16). A lab with a flagged hand-back stays Closing indefinitely.
4. **Uploads:** CSV only; `.xlsx` later (D-025).
5. **Students:** SSO not integrated, so no student can sign in (Q-11).
6. **Engineering defaults** for open questions are encoded: Q-24 (a serial means quantity 1), Q-33 (empty checklist refused), Q-20 (college-ID matching), Q-09 (IST day, Active labs only). This is contrary to CLAUDE.md §11 until confirmed (F-07).
7. **Hand-back** can be shipped while items are still With student (F-09, Q-19). Finishing deactivation is still refused.
8. **Photo deletion:** Replit App Storage owners can delete photos. The off-Replit backup isn't written yet.

## 9. Unresolved product questions affecting the CM module
| Question | Topic |
|---|---|
| Q-02 / Q-16 | What the CM can do with Flagged items; how a Closing lab with flagged hand-backs finishes |
| Q-05 | ₹5,000 rule: unit or line cost; strictly greater than |
| Q-09 | Cut-off for "labs that have not closed the day" |
| Q-11 | NxtWave SSO protocol and claims (external) |
| Q-13 | Backup retention and location |
| Q-19 | Hand-back while items are With student |
| Q-20, Q-24, Q-33 | Confirm the encoded defaults |
| Q-35 / Q-37 | Cancel a shipment or transfer; Closing → Active |

The full list is in `docs/product/OPEN_QUESTIONS.md`.

## 10. Future-role dependencies
| Role | Needed to complete | Foundation in place |
|---|---|---|
| Lab Associate | Incoming receipt (W2.3), transfer ship (W5.3), hand-back (W8.3), audits (FR-16), day-end (FR-17), hand-over and return (FR-14/15) | Services for receipt, ship and hand-back; state machine; audit and day-end schema. **Missing:** audit-submit service and the ₹5,000 rule; routes; screens; a home that isn't a redirect |
| Instructor | Approve or reject (FR-13) | State machine T-rows; permission set |
| Student | Request, accept, return, profile, log | State machine; student upsert; scoped read rules |
| NxtWave SSO | Student sign-in and lab matching | `SsoProvider` interface; upsert. **Missing:** a provider (external spec) |

## 11. Release blockers
| # | Blocker | Owner |
|---|---|---|
| RB-1 | **Backups (S2):** Replit PITR and scheduled backups, an off-Replit dump, a photo backup script, a restore test on Replit | Deployment + product owner |
| RB-2 | **Replit deployment not done or verified:** first-publish order, protections present in production, TD-05, proxy hops | Deployment (needs authorization) |
| RB-3 | **F-01:** don't put the CM module in front of real users until the Lab Associate module exists, or hide ship, transfer and deactivate until then | Product owner decision |
| RB-4 | **QA completion:** browser E2E and performance runs | QA |
| RB-5 | **F-08:** block sending to a lab whose Lab Associate is deactivated (small fix, proposed) | Backend (needs approval) |

These are blockers for a **production release**. RB-3 to RB-5 don't block approval of the milestone as a base for Lab Associate development.

## 12. Deployment readiness
- **Prepared and verified locally** (`docs/deployment/*`, D-028):
  - `.replit`;
  - the Replit App Storage photo driver;
  - our migrations applied before Publish (Replit's Publish doesn't copy triggers, functions or grants);
  - a start-up environment check that exits on unsafe settings;
  - a clean-clone install and build;
  - a production start against fictional data;
  - a backup and restore drill.
- **Not deployed:** there's no Replit access, and deployment needs explicit authorization. The deployment-readiness changes are **not committed or pushed**.

## 13. Final recommendation
**Ready for sign-off with documented limitations**, for the Central Manager milestone **as the foundation for the next role**.

**Why:**
- every CM-owned workflow is implemented and tested end to end;
- all §6 invariants hold on every implemented path, with evidence at the application, database and privilege levels;
- authorization is server-side and tested;
- no mock or bypass is in the running app;
- the shared foundation supports the other three roles.

**Conditions the product owner should accept explicitly:**
1. **No production release and no real users** until RB-1 and RB-2 are closed and the RB-3 decision is made.
2. The limitations in §8 and the open questions in §9 stand as documented.
3. **Approve or decline the proposed fixes:**
   - F-08: deactivated Lab Associate;
   - the Labs Sort control: make it work or remove it;
   - H1–H4 content fixes (upload copy, item names in lab history, broken-image fallback, alert text);
   - the unused reassign and stock-overview endpoints.
4. Finish the QA browser and performance runs (RB-4).

If the product owner wants the milestone itself to include a production release, the classification is **Not ready for sign-off** until RB-1 to RB-5 are closed.

Lab Associate development must not start until the product owner explicitly approves this milestone.
