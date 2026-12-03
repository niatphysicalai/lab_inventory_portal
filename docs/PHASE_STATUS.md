# Phase Status

| Field | Value |
|---|---|
| Current milestone | Milestone 3 — Lab Manager module (PRD: Lab Associate) + Central Manager refinements (D-030) |
| Current phase | **Lab Manager module** — complete on branch `feature/lab-manager` (based on `feature/cm-refinement`), **stopped**, awaiting product-owner review. Not pushed, not merged, not deployed. Instructor and Student interfaces not built (shared services + dev command only) |
| Responsible agent | Orchestrator (main session, Opus 5.5) + five worktree subagents that actually ran: Agent 1 CM Home + branding (Sonnet), Agent 2 LM shell/Home/Stock (Sonnet), Agent 3 requests/shipments/transfers (Opus), Agent 4 handover/returns/photos (Opus), Agent 5 audits/day-end/closing/QA (Sonnet). Antigravity not used |
| Approval status | **Deployment readiness: product owner decisions 2026-12-02 (D-028): Replit App Storage for photos; our own migrations on the Replit production database before Publish; fix CI typecheck; repository to be made private by the product owner. Awaiting deployment review.** **Security audit: the product owner approved all fix groups (S1, S3–S10); fixed and verified; S2 backups open (release blocker); D-027.** UI/UX audit: results presented; product owner approved the accessibility, layout and efficiency fixes (applied and verified); the 4 High content issues H1–H4 were left out of scope and remain open.** Integration: awaiting review; D-026 decisions given 2026-12-02 (database, mock scope), engineering items proposed.** API and authentication: awaiting review; D-025 product decisions given 2026-12-02, engineering items proposed.** Backend: awaiting review; D-024 product decisions given 2026-12-02, engineering items proposed.** Database foundation: awaiting review; D-023 proposed. CM frontend: awaiting review; D-022 and CA-01 – CA-15 proposed. CM design treated as approved when the frontend phase was assigned. Architecture D-006 – D-020 **approved by the product owner 2026-12-01** (custom auth confirmed; production photo driver deferred). D-021 recorded at initialization. Product analysis is still awaiting review. **Next phase not assigned.** |
| Review status | Not reviewed |
| Last updated | 2026-12-03 |

## Completed tasks
### Lab Manager module (2026-12-03)
- D-030: "Lab Manager" display name; simplified CM Home; Central Manager requests to campuses (T-14 – T-16, `LAB_TO_CENTRAL`); four handover photos (`handover_photos`); dev-only `npm run dev:act` for Instructor/Student steps; dev staff passwords; logo left out (text brand).
- Migration `0004_lab_manager`. `/lm` workspace with campus scope from the session; Home (pending tasks), Stock, Item history, Incoming, Requests, To ship, Hand over, Returns, Audits, Day-End Checklist, Close the lab. CM: Requests to campuses (create, track, receive), Incoming includes shipments to the Central Store.
- Verified: `npm run verify` 397/397 + build; seed on real PostgreSQL 17 (`lab_portal_lm`); live cross-role checks 46/47 + day-end 4/4 (the one miss was a correct refusal — Hyderabad's day was already closed by the seed); 19 LM/CM pages × 5 widths with no overflow and no page errors; one real bug found and fixed (CM Requests page page-size).
### CM refinement (2026-12-02/03)
- D-029 (product-owner overrides): Central Store fulfilment of requests, immutable shipment note, College ID removed from Create lab (nullable `college_key`, SSO mapping pending), Requests rename, Audits / Day-End split, Replace action removed, five-campus seed, Antigravity review-only.
- Migration `0003_cm_refinement`; shared `Combobox`, `NotificationBadge`, `Card`, `Tooltip`, `Disclosure`; shared request classification `src/domain/movement/fulfilment.ts`.
- Pages: Home dashboard (7 components), grouped Stock with expandable breakdown, Send to lab (Location → Items → Review, both movement types, note), Requests (Waiting / Decided / Movements in progress + review page), Audits, Day-End Checklist, Labs, People, sidebar with badges.
- Fixed: session timestamps used the DB clock (time-of-day test failure); sr-only header labels escaping table scroll containers; body min-width lowered 1024 → 768 px.
- Verified: `npm run verify` 332/332 + build; five-campus seed on real PostgreSQL 17; 26/26 live integration checks; 6 viewports × 19 pages with no page-level horizontal overflow at 800–1920 px.
### Initialization (2026-12-01)
- Workspace inspected; PRD read; git initialised (no commits); `CLAUDE.md`, coordination docs and 13 agent definitions created.

### Product Analysis (2026-12-01)
- Mapped every PRD section, FR and workflow to its page number.
- Wrote 15-field requirement cards for FR-01 – FR-22 and categorised each FR: CM-owned / shared foundation / later-role dependent.
- Broke the Central Manager scope into 115 atomic, PRD-traced requirements (CM-A01 – CM-S05) across all 20 requested CM areas.
- Built the full inventory transition matrix (T-00 – T-14), undefined-status situations (U-01 – U-08), and the lab, request and transfer-request lifecycles, all kept separate.
- Completed step-level analysis of W1 – W10.
- Built the role permission matrix (39 actions), screen-by-role table and alert table.
- Wrote 33 edge cases, each marked Defined / Partly defined / Undefined.
- Found 10 PRD contradictions or tensions.
- Logged 45 open questions with blocking levels. The root `docs/OPEN_QUESTIONS.md` is now an index of `docs/product/OPEN_QUESTIONS.md`.

### Architecture, step 1 (2026-12-01)
- Evaluated 13 technology concerns (versions checked on npm on 2026-12-01).
- Wrote `docs/architecture/`: SYSTEM_ARCHITECTURE, TECH_STACK, FOLDER_STRUCTURE, API_CONTRACTS, DATA_MODEL, AUTHENTICATION, DEPLOYMENT_ARCHITECTURE, AGENT_FILE_OWNERSHIP.
- ADRs D-006 – D-020 added to `docs/DECISIONS.md` (Proposed). D-003 is superseded.
- Unresolved technical decisions TD-01 – TD-09 recorded (SYSTEM_ARCHITECTURE §10).

### Architecture, step 2: foundation initialization (2026-12-01, after approval)
- npm project (ESM) with exact-pinned dependencies; TypeScript 6.0.3 strict config with `@/` alias; Next.js 16.4.6 App Router shell (placeholder root page, not a product screen); Tailwind 4.
- ESLint flat config with **layer-boundary rules** (verified with probe files: 4/4 violations caught, probes removed); Prettier; GitHub Actions CI (`.github/workflows/ci.yml`, not yet run on GitHub).
- Shared contracts in `src/contracts/` (enums with exact PRD labels, entities, permissions + role map, AuthContext, API envelope, errors, pagination, per-module Zod request schemas for the CM endpoints).
- Server foundation: Zod-validated env (refuses local photo storage in production), lazy Drizzle and pg client, migration runner, empty schema barrel.
- Vitest (unit + db projects), Playwright config, `.env.example`.
- Agent definitions and responsibilities synced to `docs/architecture/AGENT_FILE_OWNERSHIP.md`.

### Central Manager UX design (2026-12-01/02)
- `docs/design/`: DESIGN_SYSTEM, DESIGN_TOKENS, INFORMATION_ARCHITECTURE, SCREEN_SPECIFICATIONS (13 screens), COMPONENT_SPECIFICATIONS (23 components), INTERACTION_PATTERNS (19 actions + universal patterns), ACCESSIBILITY (WCAG 2.2 AA).
- Clickable prototype `docs/design/prototype/central-manager.html` (sample data, isolated from `src/`) + 7 screenshots.
- Prototype checked in Microsoft Edge via Playwright: 20 routes render, key flows behave per spec, 0 JS errors.
- Token contrast measured: every text pair ≥ 4.54:1; input border and focus ring ≥ 3:1.

### Central Manager frontend (2026-12-02)
- Full CM experience in Next.js: 21 routes, shared UI and domain components, tokens in Tailwind `@theme`, all interactions wired to a typed data-access interface backed by a clearly labelled in-memory mock (40 fictional labs).
- Docs: `docs/frontend/IMPLEMENTATION.md`, `docs/frontend/MOCK_DATA_CONTRACT.md`. Decision D-022 proposed.
- Tests: `npm run verify` passes (49/49 unit tests, production build). Browser walkthrough in Edge: 58 checks passed in the final run, 3 skipped after earlier passes (one-off mock data), 0 console or page errors.

### Database foundation (2026-12-02)
- Drizzle schema (21 tables, 15 enums), migrations `0000_core_schema` (generated) and `0001_integrity` (triggers, deferred quantity conservation), repositories with interfaces, dev seed (40 fictional labs) and a dev-only Central Manager command.
- Tests: 40 database integration tests on PGlite (PostgreSQL 17 / WASM), all passing. The real-PostgreSQL concurrency suite is written and skipped (no server).
- Docs: `docs/database/{SCHEMA,RELATIONSHIPS,INTEGRITY_RULES,MIGRATION_GUIDE}.md`. Decision D-023 proposed.

### Backend services (2026-12-02)
- Pure state machine (T-01 – T-13) in `src/domain`, application services for labs, people, stock, shipments with a shared receipt service, transfers, hand-backs, checklist and monitoring in `src/server/services`, alerts per PRD §9, read models.
- Tests: 78 domain unit tests and 45 service integration tests (PGlite), all passing. The real-PostgreSQL services concurrency suite is written and skipped (no server). `npm run verify`: 212 passed, 4 skipped.
- Docs: `docs/backend/{SERVICES,STATE_MACHINE,TRANSACTION_RULES,ERROR_HANDLING}.md`. Decisions D-024.

### API and authentication (2026-12-02)
- Staff email and password sign-in (Argon2id, hashed DB sessions, idle and absolute expiry, throttling, sign-out, change password), temporary passwords, the operator bootstrap command, the SSO interface (no provider), the page guard (not yet wired), and 39 route files / 46 handlers under `/api/v1` covering every Central Manager endpoint.
- Tests: 27 API tests through the real route files (authentication, authorization matrix, endpoints, validation, uploads, concurrency, database failure). `npm run verify`: 239 passed (4 real-PostgreSQL tests skipped), build lists all 39 API routes.
- Docs: `docs/api/ENDPOINTS.md`. Decisions D-025.

### Central Manager integration (2026-12-02)
- Every CM screen reads from PostgreSQL through the services and writes only through `/api/v1`. The mock is removed from the running app (tests and seed only). Real sign-in, temporary passwords and the page guard are wired in.
- Verified on real PostgreSQL 17 (Docker) seeded with the 40 fictional labs:
  - browser walkthrough 67/67, remaining workflows 11/11, onboarding 7/7, persistence 9/9;
  - application restart (data and session survive);
  - real-PostgreSQL concurrency 3/3;
  - `npm run verify` 250/250 and build.
- Docs: `docs/integration/{INTEGRATION_MATRIX,REMAINING_DEPENDENCIES}.md`. Decisions D-026.

### UI/UX and accessibility audit (2026-12-02)
- Inspected the running app in Edge: 31 screens × 4 viewports (163 screenshots per pass), axe-core, keyboard, dialog and error-focus probes, workflow walk-throughs.
- Found: 0 Critical, 4 High (open by product-owner choice: H1 upload copy says Excel, H2 history lines don't name the item, H3 broken-image icons for missing photos, H4 audit-Missing alert reads "Something changed."), 5 Medium and 1 Low. All Medium and Low items are fixed and verified (error focus, form focus ring, item page layout, table wrapping, Send-to-lab Continue, landmarks).
- After: axe 2 → 0 violations; no horizontal scroll or overflow at any viewport; targeted checks 9/9; `npm run verify` 250/250 and build.
- Docs: `docs/audits/{UI_UX_AUDIT,ACCESSIBILITY_AUDIT,VISUAL_REGRESSION}.md`, `docs/audits/screenshots/`.

### Application security audit (2026-12-02)
- Findings: 0 Critical, 2 High (S1 fixed: the app login could alter history, and the restricted-role script was broken; **S2 open: backups**), 3 Medium (S3 throttling, S4 unbounded bodies, S5 headers: fixed), 5 Low (S6–S10: fixed), dev-only advisories (accepted).
- Verified:
  - 26 security regression tests (`tests/security/*`) and 5 real-PostgreSQL tests (incl. `restricted-role`), all passing;
  - live headers and restricted-role operation on the dev server;
  - Edge pages under the CSP: no violations;
  - `npm run verify` 276/276 and build.
- Docs: `docs/audits/{SECURITY_AUDIT,AUTHORIZATION_MATRIX,DATA_INTEGRITY_AUDIT}.md`. Decision D-027.

### Central Manager release review (2026-12-02)
- Read the PRD from the PDF (fresh `pdftotext -layout`; page images couldn't be rendered).
- **Independent review:** 88 requirements. 53 verified, 9 implemented but not verified, 3 partial, 1 not implemented, 7 blocked, 15 dependent on a later role. High findings: F-01, F-02, F-03; each High and Medium finding was re-checked in the code.
- **Production mock audit:** clean. No fake responses, bypasses, role switching, dead buttons or silent catches in the running app.
- **Tests re-run:** `npm run test:db` 4 files, 9 tests pass. Earlier the same day: verify 290/290 and a clean-clone verify.
- **Report:** `docs/release/CENTRAL_MANAGER_RELEASE_REPORT.md`.
- **No code changed in this phase.** Fixes are proposed for approval.

### Deployment readiness (2026-12-02)
- **Audit:** repository is public (product owner to make it private); CI on `043fb81` failed at typecheck (fixed); no Replit config existed; production couldn't start (no photo driver); Replit Publish doesn't copy triggers, functions or grants.
- **Built:**
  - Replit App Storage photo driver;
  - start-up environment check that exits on unsafe settings;
  - `https` required in production; HSTS in every production build;
  - `typecheck` runs `next typegen`; `next start -H 0.0.0.0`;
  - `.replit`; expanded `.env.example`; `*.dump` ignored;
  - test-harness fix for undici unhandled errors.
- **Docs:** `README.md`, `docs/deployment/{LOCAL_SETUP,GITHUB_WORKFLOW,REPLIT_DEPLOYMENT,BACKUP_AND_RECOVERY,RELEASE_CHECKLIST}.md`. Decision D-028.
- **Verified:** see HANDOFF (local verify, clean clone, production start on port 3100 against the fictional QA database, local backup and restore drill). **Not verified:** anything on Replit.

## Pending tasks
- **Product-owner decision on the CM milestone** (`docs/release/CENTRAL_MANAGER_RELEASE_REPORT.md` §13), including:
  - RB-3: release before the Lab Associate module, or hide ship, transfer and deactivate;
  - proposed fixes: F-08 (deactivated Lab Associate), Labs Sort, H1–H4, unused endpoints;
  - confirmation of the encoded defaults Q-09, Q-20, Q-24 and Q-33.
- **Deployment review by the product owner.** Then, only with authorization: commit and push the deployment changes, import into Replit, run the Replit-side checklist (`docs/deployment/RELEASE_CHECKLIST.md`).
- **Make the GitHub repository private** (product owner).
- **QA phase to finish:** browser E2E and performance runs, TEST_RESULTS, BUG_REPORT, PERFORMANCE_REPORT (needs port 3000 free).
- **Release blockers:** S2 backups (TD-04) with a restore drill; production photo store (TD-03); confirm Replit supports the restricted role (TD-05) and the proxy hop count (`TRUSTED_PROXY_HOPS`).
- **Decide on H1–H4** (open UI/UX issues; fixes are small and listed in the audit).
- **Integration review by the product owner.** Next (not started): security review, QA conversion of the E2E scripts, deployment readiness (TD-03 photo driver before first deployment).
- **API and authentication review by the product owner.** Next phase (not started): frontend integration (switch `src/data-access` and the `/cm` page guard to the real services and API).
- Production photo storage (TD-03) before first deployment; a PostgreSQL server to run `db:migrate`, `bootstrap:cm` and the real-PostgreSQL suites.
- **Backend review by the product owner.** API routes and wiring the frontend to the services are the next phase (not started).
- **Database review by the product owner.** A PostgreSQL server for running `db:migrate`/`db:seed` and the concurrency suite (Docker Desktop is installed but not running).
- **Frontend review by the product owner.** Approval of D-022 and the CA-xx contract additions.
- Product-owner review of `docs/product/*`.
- Product-owner answers to the B0 questions: Q-01, Q-02, Q-03, Q-04, Q-06, Q-14, Q-20, Q-22, Q-24, Q-28, Q-44 (and Q-11 for the account model).

## Blockers
| Blocker | Blocks |
|---|---|
| B0 questions above | Phase 00 domain model and schema |
| Q-18 (first CM account) | M2.1 staff sign-in |
| Q-02 / Q-16 (Flagged resolution) | M2.5 Problems actions; finishing a lab deactivation with flagged hand-backs |
| Q-11 (NxtWave SSO spec, external) | Student module only |
| S2 backups (TD-04): Replit PITR/scheduled backups, photo backup script, restore test on Replit | Release |
| Replit-side verification (first publish order, protections in production, TD-05, proxy hops) | Release |
| No local PostgreSQL | Running migrations and DB tests locally (needed from M2.1) |

## Dependencies
- Phase 00 architecture depends on answers to the B0 questions, or on explicit product-owner approval to design for configurable alternatives.

## Test results (2026-12-01, `npm run verify` on Windows, Node 25.7)
- See HANDOFF for the exact output: format check ✔, lint ✔, typecheck ✔, unit tests 12/12 ✔, `next build` ✔.
- **Not run:** `npm run db:migrate` (no PostgreSQL available locally; no migrations exist yet), `test:db`, `test:e2e`, CI on GitHub (nothing pushed).
- Document checks run: requirement, question, edge-case and transition counts were checked with grep against the files. Every Q-ID referenced in `docs/product/*` is defined (Q-26 and Q-45 are intentionally retired, merged into Q-04 and Q-16).

## History
| Date | Phase | Outcome |
|---|---|---|
| 2026-12-01 | Initialization | Complete, awaiting review |
| 2026-12-01 | Product Analysis | Complete, awaiting review |
