# Handoff Log

Newest entry first. Every agent and every phase ends with an entry in this format.

## Template
```
### YYYY-MM-DD — <phase/task> — <agent> (<model actually used>)
- Summary:
- Files created:
- Files modified:
- Decisions made / proposed (link DECISIONS.md):
- Tests run and actual results:
- Unresolved issues / open questions raised:
- Dependencies for next step:
- Manual verification:
- Status: Complete | Partial | Blocked
```

---

### 2026-12-03 — Lab Manager module — Orchestrator (main session, Opus 5.5) + 5 worktree subagents (Agents 1/2/5 Sonnet, Agents 3/4 Opus; all actually ran)
- **Summary:** foundation (D-030, migration 0004, transitions T-14 – T-16, permissions, `/lm` guard, role redirects, rename, dev passwords) then five parallel agents with fixed ownership; merged without conflicts; integration fixes (audit photo step, CM Requests page size).
- **Tests run and actual results:** `npm run verify` — format, lint, typecheck clean; 38 files, 397/397 tests; build OK. Live on real PostgreSQL 17 (`lab_portal_lm`): access isolation 5/5; Example 1 (CM → Hyderabad, LM accepts) 7/7; Example 3 (CM request → LM prepares/ships → CM accepts 8 / flags 2 → Problems) 14/14; Example 2 (student request → Instructor approval via dev command → four-photo handover, three photos and repeated photo refused → student accepts → return accepted) 18/18; day-end close (Pune) 4/4; audit start 1/1. Viewports 1440/1280/1024/900/800 on 14 LM + 5 CM pages: no overflow, no page errors.
- **Open for the product owner:** day-end ticks are not saved until the day is closed (Home shows 0 or N of N); no alerts for Central Manager requests, audit Missing or return problems (`ALERT_TYPES` has none — Problems page and badges still show them); Q-03 bad return keeps the item Returned with the student; request closes when the return is accepted; audit history line per audited line, ₹5,000 rule strictly "more than", audit restarts if stock moved; seeded loans predate the four-photo rule; `src/app/icon.svg` is an "L" placeholder and the logo is pending; `POST /api/v1/lm/transfer-requests` could move to `transfer-requests`; camera capture was not exercised in a real camera (file upload path verified); production photos use Replit App Storage (D-028), dev uses local disk.
- **Manual verification:** see the final report; screenshots `docs/audits/screenshots/lab-manager/`; test plan `docs/testing/LAB_MANAGER_TEST_PLAN.md`.
- **Status:** Complete. Stopped for product-owner review.

### 2026-12-03 — CM refinement — Orchestrator (main session, Opus 5.5) + 5 worktree subagents (Agents 1/4/5 Sonnet, Agents 2/3 Opus; all actually ran)
- **Summary:** CM UI/UX and workflow refinement per the product owner's brief, on `feature/cm-refinement`. Foundation (D-029, migration 0003, contracts, Combobox, fulfilment rule) first; five agents in parallel with fixed file ownership; merged without conflicts; integration fixes by the orchestrator.
- **Files created (main):** `db/migrations/0003_cm_refinement.sql`; `src/components/ui/{Combobox,NotificationBadge,Card,Tooltip,Disclosure}.tsx`; `src/domain/movement/fulfilment.ts`; `src/data-access/views-{home,stock,movement,audits}.ts`; `src/server/services/overview/dashboard-service.ts`; `src/server/services/stock/stock-groups-service.ts`; `src/server/services/movement/movement-reads-service.ts`; `src/server/repositories/read/{dashboard,audits-day-end}.ts`; routes `cm/requests/**`, `cm/day-end/**`, `cm/_home/**`, `cm/send/load-stock.ts`, `cm/stock/StockGroupsTable.tsx`; tests `fulfilment`, `dashboard`, `movement-d029`, `audits-day-end`, `stock-groups`, `shell-primitives`; screenshots `docs/audits/screenshots/cm-refinement/`.
- **Files modified (main):** contracts (shipments, transfers, labs, entities), schema (access, movement), services (shipments, transfers, shared, labs, monitoring), `src/mocks/fixtures.ts` (five campuses), dev seed, Sidebar, Table, Modal, PageHeader, ListToolbar, `globals.css`, CM layout, Home, Stock, Send, Incoming, Transfers (redirects), Audits, Labs, People, `session.ts`, e2e route strings.
- **Decisions:** D-029 (accepted by the product owner in session).
- **Tests run and actual results:**
  - `npm run verify`: format, lint, typecheck clean; 32 files, 332/332 tests; production build OK.
  - Seed on real PostgreSQL 17 (`lab_portal_refine`): 5 labs, 25 people, 46 items, 119 allocations, 297 history lines; commit-time conservation check passed.
  - Live checks through `/api/v1` + pages: 26/26 (Central Store shipment with note, idempotent repeat, request fulfilment + badge, transfer reservation and responsibility, same-campus refusal, lab creation without College ID + duplicate refusal, day-end pages).
  - Viewports 1920/1440/1366/1280/1024/900 (+800): no page-level horizontal overflow after fixes; no 404s.
  - Lab Associate ship / accept 18 / flag 2: verified by service test fixtures only (`movement-d029.test.ts`), never through the UI.
- **Unresolved / for the product owner:**
  - No hand-back in the dev seed (only a Closing lab can ship one; all five labs Active) — Incoming is empty in the demo.
  - Q-09 (must Closing labs close their day?), Q-02 (problems never resolve, so the Problems badge never decreases).
  - Removed text "how these are handled is awaiting a product decision" from the lab deactivation summary (Agent 5); the underlying question is still open.
  - Manual e2e scripts (`tests/e2e/*.mjs`) assume the old 40-lab data and screens: outdated, not run.
  - Hydration warning on the global search input comes from the browser (`caret-color` injected), not app code.
  - Dev-only Next.js indicator appears only under `next dev`.
- **Dependencies for next step:** product-owner review of the refined CM module; decision on a Closing lab in the demo data.
- **Manual verification:** migrate + seed a fresh DB (`npm run db:migrate`, `ALLOW_DEV_SEED=1 npm run db:seed`), sign in as the dev Central Manager; Send to lab → Central Store → Hyderabad → 20 Arduino Uno R4 with a note → confirm; check Stock (Arduino breakdown), Requests › Movements, Home recent activity; open Requests › Waiting › Chennai to see Central Store vs campus availability; create a lab without a College ID.
- **Status:** Complete. Stopped for product-owner review.

### 2026-12-02 — Central Manager release review — Principal Product Reviewer role (main session, Opus 5.5) + independent `final-product-reviewer` subagent (Opus 5.5, actually ran)
- **Summary:** independent review of the CM milestone against the PRD (PDF text extraction) and the code.
  - **Classification:** **Ready for sign-off with documented limitations**, as the base for the next role. **Not** a production release.
  - **Disclosure:** the reviewing session also wrote most of the implementation. The product owner decides.
- **Files created:** `docs/release/CENTRAL_MANAGER_RELEASE_REPORT.md`; `docs/reviews/final-cm-independent-review.md` (by the subagent).
- **Files modified:** `docs/PHASE_STATUS.md`, `docs/HANDOFF.md`. **No code changes.**
- **Decisions:** none made. Proposed for product-owner approval:
  - F-08: refuse sending to a lab whose Lab Associate is deactivated;
  - the Labs Sort control: implement or remove;
  - H1–H4 content fixes;
  - the unused `POST /staff/:id/reassign` and `/stock/overview`: remove or use;
  - RB-3: hide ship, transfer and deactivate until the Lab Associate module exists, or don't release before it.
- **Tests run and actual results:**
  - `npm run test:db`: 4 files, 9 tests pass.
  - Relied on runs earlier the same day: `npm run verify` 290/290 and build; clean-clone verify; concurrency stress 5×; production start; backup drill.
  - Browser E2E and performance were **not run** in QA or this phase.
  - Grep audits for mocks, bypasses, TODOs, empty handlers, silent catches and UI → route coverage (22 command endpoints, all exist).
- **Corrected during review:** a draft claim that H3 was fixed was wrong. The fallback exists but misses images that fail before the page becomes interactive. H3 stays open.
- **Unresolved:**
  - release blockers RB-1 to RB-5;
  - F-01 (cross-role work can't finish in production);
  - F-02 (₹5,000 rule has no contract; Q-05);
  - F-07 (encoded defaults for open questions);
  - F-09 (Q-19);
  - §11 Speed not measured.
- **Dependencies for the next step:** the product owner's explicit approval of the CM milestone before any Lab Associate development.
- **Manual verification:**
  - From `/cm`, use Find an item and confirm an item's holder is reached in 3 clicks or fewer.
  - Deactivate a test lab holding stock and see that nothing can finish or undo it.
  - Upload a `.xlsx` file and see the 415 error.
- **Status:** Complete. Stopped for product-owner sign-off.

### 2026-12-02 — Deployment readiness (Replit) — Deployment and DevOps Engineer role (main session, Opus 5.5) + one `web-fetch` subagent (read 3 Replit docs pages; actually ran)
- **Summary:** prepared the CM module for GitHub → Replit deployment. Not deployed: no Replit access, and no authorization to deploy.
  - **Audit found:**
    - the repository is public;
    - CI failed at typecheck on `043fb81`;
    - production couldn't start (no photo driver);
    - Replit Publish would create production tables **without** the protection triggers.
  - **Product owner decided** (D-028): Replit App Storage; own migrations before Publish; fix CI; the owner makes the repo private.
- **Files created:**
  - `.replit`, `README.md`;
  - `src/server/storage/replit-photo-store.ts`, `src/instrumentation.ts`, `src/instrumentation-node.ts`;
  - `tests/unit/deployment/deployment-config.test.ts`;
  - `docs/deployment/{LOCAL_SETUP,GITHUB_WORKFLOW,REPLIT_DEPLOYMENT,BACKUP_AND_RECOVERY,RELEASE_CHECKLIST}.md`.
- **Files modified:**
  - `package.json` and `package-lock.json` (`@replit/object-storage@1.0.0`; `typecheck` = `next typegen && tsc --noEmit`; `start` = `next start -H 0.0.0.0`);
  - `.env.example`, `.gitignore` (`*.dump`, `*.sql.gz`; `/storage/`, `/uploads/`, `/tmp/` anchored), `src/server/storage/photo-store.ts` (formatting only), `next.config.ts` (HSTS in production builds);
  - `src/server/config/env.ts` (bucket id; https required in production; `s3` refused), `src/server/http/runtime.ts` (replit driver), `src/server/db/migrate.ts` (prints the target, no password);
  - `tests/integration/api/api-helpers.ts` (multipart serialised first);
  - `docs/DECISIONS.md` (D-028), `docs/database/MIGRATION_GUIDE.md` §5, `docs/architecture/{DEPLOYMENT_ARCHITECTURE,SYSTEM_ARCHITECTURE}.md`, `docs/PHASE_STATUS.md`.
- **Tests run and actual results:**
  - **`npm run verify` (local, idle machine):** 26 files, 290 tests passed; build OK.
    - A first run while the machine was busy had 6 setup timeouts (the first test of 6 files: PGlite cold start > 60 s). It passed when re-run idle. Load sensitivity is recorded as a test-infrastructure risk.
    - An earlier run showed 2 unhandled `ERR_INVALID_STATE` errors (undici, test harness only). Fixed and confirmed in 2 runs.
  - **Deployment tests:** 9/9 (env validation and App Storage driver against a fake client).
  - **Production server** (`next start`, port 3100, `NODE_ENV=production`, QA database as `lab_portal_app`, driver `replit`, https origin):
    - starts, binds `0.0.0.0`, honours `PORT`, logs the start-up check;
    - sign-in page 200; security headers including HSTS; `/cm` without a session → 307 to sign-in;
    - API sign-in 200 (cookie HttpOnly, SameSite=Lax, Secure); 11 CM pages 200; home API 200; foreign Origin 403;
    - session and a created test lab survived two restarts.
  - **Photo upload off Replit:** generic 500 "Nothing was saved". `photos` row count unchanged (224). The SDK can't reach Replit's local service (127.0.0.1:1106) and logs 2 unhandled rejections; **check on Replit.**
  - **Refused start-up:** production with local photos plus an http origin → `startup.refused`, exit 1, nothing listening. Missing `DATABASE_URL` → same.
  - **Backup drill (local, QA database):** `pg_dump -Fc` and `pg_restore` into a scratch database. Counts identical (1035 history, 224 photos, 145 items, 6067 units), same history MD5, triggers 49/49, migrations 3/3, UPDATE on restored history refused. Scratch database deleted.
  - **Clean clone** of exactly the would-be commit (no `.env.local`, `node_modules`, `.next`): `npm ci` OK, then `npm run verify` OK: format, lint, typecheck (with `next typegen`), 26 files and 290 tests, build. Three runs were needed.
    - **Run 1** found that `.gitignore`'s unanchored `storage/` rule also ignored `src/server/storage/`, so the new driver file would never have been committed. The rules are now anchored to the root (`/storage/`, `/uploads/`, `/tmp/`).
    - **Run 2** found that Prettier had also been skipping that folder (it honours `.gitignore`), so `photo-store.ts` had unchecked formatting drift. It's now formatted.
    - **Run 3:** all green.
- **Unresolved:**
  - Everything Replit-side (RELEASE_CHECKLIST §3–5): first-publish order, protections in production, TD-05 restricted login, `TRUSTED_PROXY_HOPS`, App Storage on Replit.
  - **S2 backups** (PITR window, scheduled backups, photo backup script) — release blocker.
  - The repository is still public.
  - 6 moderate npm advisories (`uuid` via `@google-cloud/storage`).
  - The QA phase is paused; the UI/UX H1–H4 decisions are still open.
- **Dependencies for the next step:**
  - product-owner deployment review;
  - authorization to commit and push these changes, and later to import and publish on Replit.
- **Manual verification:** follow `docs/deployment/LOCAL_SETUP.md` on a second machine; read `REPLIT_DEPLOYMENT.md` §2 and §5 before any Publish.
- **Status:** Complete for local preparation. Partial overall (Replit-side work not possible without access and authorization).

### 2026-12-02 — Application security audit — Application Security Engineer role (main session, Opus 5.5) + independent `security-engineer` subagent (read-only review, actually ran)
- Summary: reviewed authentication, authorization, input handling, inventory integrity and history protection. Dynamic attacks ran against the real routes on throwaway databases and real PostgreSQL. All product-owner-approved fixes are applied and verified. **Not release-ready: S2 backups open.**
- Files created:
  - `tests/security/{attacks,hardening}.test.ts`;
  - `tests/db/{restricted-role.test.ts,shared-cm.ts}`;
  - `db/migrations/0002_one_active_central_manager.sql` (+ meta);
  - `docs/audits/{SECURITY_AUDIT,AUTHORIZATION_MATRIX,DATA_INTEGRITY_AUDIT}.md`.
- Files modified:
  - **Database:** `db/roles/restricted-app-role.sql` (rewritten), `src/server/db/migrate.ts` (owner login + grants), `src/server/db/schema/access.ts` (one-active-CM index), `src/server/db/seed/cli.ts` (opt-in).
  - **Auth:** `src/server/auth/sign-in.ts` (atomic, delay-based throttle; change-password limit), `src/server/repositories/access/auth-records.ts` (`lockKey`, `lastFailureAt`).
  - **HTTP:** `src/server/http/{handler,endpoints,runtime}.ts` (streamed limits, permission-before-body, trusted-proxy IP, safe cookies, safe logs, photo no-store).
  - **Services:** `src/server/services/shared/{errors,command}.ts`, `src/server/services/movement/{shared,shipments-service}.ts`, `src/server/repositories/read/photos.ts`.
  - **Config:** `src/server/config/env.ts` (`TRUSTED_PROXY_HOPS`), `src/data-access/service-source.ts` (sign-in path disabled), `next.config.ts` (headers), `vitest.config.ts` (`tests/security` included; db files run serially), `.env.example`.
  - **Tests:** `tests/db/{concurrency,services-concurrency}.test.ts` (reuse the CM), `tests/integration/api/api-helpers.ts`.
  - **Docs:** `docs/database/MIGRATION_GUIDE.md`, DECISIONS (D-027), PHASE_STATUS, this file.
  - **Local only (untracked):** `.env.local` now has `MIGRATION_DATABASE_URL` (owner) and `DATABASE_URL` (`lab_portal_app`), plus `ALLOW_DEV_SEED=1`.
  - **Development database:** migration 0002 applied as owner; role `lab_portal_app` created with grants. Your data is unchanged.
- Tests and actual results:
  - `npm run verify`: Prettier ✔, ESLint ✔, tsc ✔, Vitest **276 passed** (24 files), `next build` ✔;
  - real PostgreSQL `--project db`: **5/5** on a fresh test database and on a re-run;
  - Edge under the CSP: 11 screens plus a drawer and search, no violations;
  - live: headers present; dev server connected only as `lab_portal_app`; sign-in, Home, page and sign-out OK.
- Open: S2 backups (TD-04); TD-03 photo store; TD-05 Replit restricted role; Replit proxy hop count; nonce-based CSP (S12); dev-tool advisories (S11).
- Status: **Complete, stopped after reporting findings.**

### 2026-12-02 — UI/UX and accessibility audit — Senior UX Auditor role (main session, Opus 5.5; not independent; no subagent invoked)
- Summary: audited the integrated Central Manager app in a real browser (Edge) at 1280/1366/1440/1920. The product owner approved the accessibility, layout and efficiency fixes; the 4 High content issues (H1–H4) were left open by choice. All approved fixes were verified in a second full inspection plus targeted checks.
- Files created:
  - `src/components/ui/FieldError.tsx` (first-invalid-field focus);
  - `tests/e2e/ui-audit.mjs` (read-only inspection script);
  - `docs/audits/{UI_UX_AUDIT,ACCESSIBILITY_AUDIT,VISUAL_REGRESSION}.md`;
  - `docs/audits/screenshots/*.png` (18 evidence images).
- Files modified:
  - `src/components/ui/Field.tsx` (uses FieldError; solid accent focus ring);
  - 6 forms call `focusFirstInvalid()`: LabFormDrawer, PersonFormDrawer, AddOneItemForm, CorrectItemDrawer, SignInForm, ChangePasswordForm;
  - `items/[itemId]/page.tsx` (⅓ / ⅔ layout);
  - `labs/page.tsx`, `people/page.tsx`, `problems/page.tsx` (no-wrap cells);
  - `send/SendWizard.tsx` (summary-panel Continue, landmark label);
  - `stock/upload/UploadFileFlow.tsx` and `layout/Sidebar.tsx` (landmark labels);
  - PHASE_STATUS, this file.
  - No business logic, permissions, API contracts or services changed.
- Tests and actual results:
  - axe violations 2 → 0;
  - horizontal scroll, overflow and table sideways scroll: 0 at all viewports, before and after;
  - targeted fix checks 9/9 PASS (one failed first and was corrected);
  - `npm run verify`: Prettier ✔, ESLint ✔, tsc ✔, Vitest 250/250, build ✔.
  - **Not re-run:** the data-creating browser scripts (`cm-integration`, `cm-workflows`), because the development database was in use by the product owner during the audit.
- Open: H1–H4 (see `docs/audits/UI_UX_AUDIT.md` §2, with corrections and files); screen-reader, zoom and high-contrast passes not done.
- Status: **Complete, stopped after presenting audit results.**

### 2026-12-02 — Central Manager integration — Senior Full-Stack Integration Engineer role (main session, Opus 5.5; no subagent invoked)
- Summary: all Central Manager layers are connected. Server pages read through the application services with the session's AuthContext; browser commands go through `/api/v1`. The mock data source, temporary server actions, mock session, mock banner and mock sign-in hint are removed from the running app (fixtures stay for tests and the development seed). Verified against a real PostgreSQL 17 database in a throwaway Docker container.
- Product-owner decisions taken in this session: Docker container for the local database; mock data for tests and seed only (D-026).
- Files created: `src/data-access/service-source.ts`, `src/app/(public)/sign-in/ChangePasswordForm.tsx`, `src/components/layout/SignOutButton.tsx`, `src/app/(cm)/cm/people/_components/{TemporaryPasswordDialog,ResetPasswordButton}.tsx`, `tests/integration/api/cross-role.test.ts`, `tests/unit/frontend/http-client.test.ts`, `tests/e2e/{cm-integration,cm-workflows,cm-onboarding,cm-persistence}.mjs`, `docs/integration/{INTEGRATION_MATRIX,REMAINING_DEPENDENCIES}.md`.
- Files deleted: `src/data-access/actions.ts` (D-022 transport), `src/components/layout/MockDataBanner.tsx`.
- Files modified:
  - **Data access:** `src/data-access/{server,client,types}.ts`.
  - **Screens:**
    - sign-in page and form; CM layout; Header; PhotoInput; PhotoThumb;
    - receipt page and editor;
    - LabLifecycleButton, AssignStaffDrawer;
    - PersonFormDrawer, DeactivatePersonButton, the person page, ReplaceWizard and its page;
    - UploadFileFlow copy.
  - **Services:**
    - `monitoring-service` (Home as designed, problem link);
    - `labs-service` (history, duplicate wording) and `people-service`, `stock-service` (duplicate wording, preview row shape);
    - `shared/errors`, `auth/page-guard` (session user included).
  - **Other code:**
    - `src/server/repositories/read/movement-and-overview.ts` (problem history line id);
    - `src/server/db/client.ts` (pool error listener; database-engineer file, review requested);
    - `vitest.config.ts` (`maxWorkers: 6`; QA file, review requested);
    - `.env.example` (removed `DATA_SOURCE`);
    - tests updated for the new wording.
  - **Docs:** DECISIONS (D-026), PHASE_STATUS, this file.
- Tests and actual results:
  - `npm run verify`: Prettier ✔, ESLint ✔, tsc ✔, Vitest **250 passed** (22 files), `next build` ✔.
  - Real PostgreSQL (`vitest --project db`): **3/3 passed** (previously always skipped).
  - Browser (Microsoft Edge, dev server, real PostgreSQL, fresh seed): `cm-integration.mjs` **67/67**, `cm-workflows.mjs` **11/11**, `cm-onboarding.mjs` **7/7**, `cm-persistence.mjs` **9/9**.
  - Application restart on a production build: data and a pre-restart session survived (PASS).
  - Migrations, seed and `bootstrap:cm` all ran on real PostgreSQL for the first time (PASS; bootstrap refused a second CM).
  - Console noise in the walkthrough is only the deliberate refusals (401, 422, 409) and seeded photo records without files (404).
- Not done / open: see `docs/integration/REMAINING_DEPENDENCIES.md`: other roles' screens (cross-role steps verified by tests only), TD-03 production photo driver, open product questions shown on screens.
- Environment notes:
  - **Port 3000:** a Next.js dev server not started by this session (PID 26048) serves this project there; it was used for the browser runs and left running.
  - **My own servers:** the production server I started on port 3100 was stopped.
  - **Local database:** the Docker container `lab-portal-pg` is left running, re-seeded to the clean development data.
- Manual verification:
  - `docker start lab-portal-pg`, then `npm run db:migrate && npm run db:seed` (prints the development CM email; the password is `DEV_CM_PASSWORD` in `.env.local`);
  - `npm run dev`, then sign in at http://localhost:3000;
  - `E2E_CM_PASSWORD=… node tests/e2e/cm-integration.mjs <dir>` on a fresh seed.
- Status: **Complete, stopped for integration review.**

### 2026-12-02 — API and authentication — Senior API and Authentication Engineer role (main session, Opus 5.5; no subagent invoked)
- Summary: staff email and password authentication (Argon2id; SHA-256-hashed DB sessions; 12 h sliding idle and 7-day absolute expiry; deactivated accounts refused on every request; DB-backed sign-in throttling; sign-out; change password; one-time temporary passwords with a forced change), the operator command for the first CM, the SSO interface only, server-side authorization from the session, a CSRF Origin check, the page guard (built and tested, not yet wired), and the Central Manager `/api/v1` endpoints through one validated wrapper calling the existing services.
- Product-owner decisions taken in this session: Q-17 one-time temporary password; Q-18 operator command; Q-23 CSV now, Excel refused; page guard wired at integration. Recorded in D-025.
- Files created:
  - `src/server/auth/{password,session,sign-in,page-guard,bootstrap-cm,bootstrap-cli}.ts`, `src/server/auth/sso/{types,complete}.ts`
  - `src/server/http/{runtime,handler,endpoints,query-keys}.ts`, `src/server/storage/photo-store.ts`, `src/server/import/stock-csv.ts`, `src/server/services/photos/photos-service.ts`
  - `src/server/repositories/access/auth-records.ts`, `src/server/repositories/read/photos.ts`
  - 39 route files under `src/app/api/v1/**/route.ts`
  - `tests/integration/api/{api-helpers,auth,authorization,endpoints}.test.ts`, `docs/api/ENDPOINTS.md`
- Files modified:
  - `src/server/services/people/people-service.ts`: temporary passwords, resetPassword
  - `src/server/services/shared/command.ts`: `redactForReplay`
  - `tests/unit/services/labs-and-people.test.ts`: Q-17 expectation
  - `package.json`: script `bootstrap:cm`, no new dependency
  - `docs/architecture/API_CONTRACTS.md`: status note pointing to ENDPOINTS.md
  - `docs/DECISIONS.md` (D-025), `docs/PHASE_STATUS.md`, this file
  - **Cross-owner note:** the two repository files belong to database-engineer and need that owner's review. The frontend is **not changed** (the mock remains the data source).
- Tests and actual results: `npm run verify`: Prettier ✔, ESLint ✔ (0 problems), tsc ✔, Vitest **239 passed** (20 files; 4 real-PostgreSQL tests skipped), `next build` ✔ (39 `/api/v1` routes, all dynamic). The new API tests (27) are listed in `docs/api/ENDPOINTS.md` §11.
- Not done / open:
  - **Frontend integration (next phase):** `src/data-access` still uses the mock; the `/cm` pages still use the mock guard.
  - **Photos and SSO:** production photo driver (TD-03); SSO provider (TD-01, Q-11).
  - **Spreadsheets and Lab Associate routes:** `.xlsx` import (D-018, when Q-23 is decided); Lab Associate routes for transfer request, transfer ship and hand-back ship (M3).
  - **Not run against PostgreSQL:** `bootstrap:cm` against a real server (none on this machine; tested on PGlite through the same function).
  - **Policy values pending Q-42:** throttling numbers and password rules.
- Dependencies for next step: the frontend engineer swaps the `src/data-access` implementation to call these endpoints (or services server-side) and the `/cm` layout to `requirePageRole('CENTRAL_MANAGER')`; deployment sets `APP_ORIGIN` (https) and the photo driver.
- Manual verification: `npm run verify`; `npx vitest run tests/integration/api`; with PostgreSQL: `npm run db:migrate && npm run bootstrap:cm -- --email you@example.org --name "Your Name"`, then `npm run dev` and `curl -i -X POST http://localhost:3000/api/v1/auth/sign-in -H "Origin: http://localhost:3000" -H "Content-Type: application/json" -d '{"email":"…","password":"…"}'`.
- Status: **Complete, stopped for review.**

### 2026-12-02 — Backend services and inventory engine — Principal Backend Engineer role (main session, Opus 5.5; no subagent invoked)
- Summary: centralized, pure inventory state machine (T-01 – T-13) plus Central Manager application services: labs (create, edit, assign/replace staff with reassignment, begin/finish deactivation, reactivate, closing progress), people, stock (create, preview, atomic import, correction, search, holders, history), shipments with the shared receipt service (accept, partial, flag), transfers, hand-backs, checklist versions, monitoring reads. One transaction per command, idempotency, row locks and versions, one history line per change, §9 alerts.
- Product-owner decisions taken in this session: Q-12 all lab-held items reassigned; Q-27 Active lab with LA; Q-29 deactivation allowed with warning; empty lab finishes at once; Q-22 history as one expandable entry per command. Recorded in D-024. (`docs/product/OPEN_QUESTIONS.md` is product-analyst's file and was not edited; these answers should be reflected there.)
- Files created: `src/domain/{errors,time}.ts`, `src/domain/inventory/{transitions,history-groups}.ts`, `src/domain/labs/lifecycle.ts`, `src/domain/movement/receipt.ts`, `src/domain/stock/import-rows.ts`, `src/domain/audit/checklist.ts`, `src/server/services/index.ts`, `src/server/services/shared/{command,context,errors,mappers,transition}.ts`, `src/server/services/labs/{labs-service,closure,reassign}.ts`, `src/server/services/people/people-service.ts`, `src/server/services/stock/stock-service.ts`, `src/server/services/movement/{shared,shipments-service,transfers-service,handbacks-service}.ts`, `src/server/services/audit/checklist-service.ts`, `src/server/services/overview/monitoring-service.ts`, `src/server/alerts/alerts.ts`, `src/server/repositories/read/{index,stock-and-history,labs-and-people,movement-and-overview}.ts`, `tests/unit/domain/{transitions,rules}.test.ts`, `tests/unit/services/{helpers,stock,shipments,transfers,labs-and-people,monitoring-and-reliability,read-scope}.test.ts`, `tests/db/services-concurrency.test.ts`, `docs/backend/{SERVICES,STATE_MACHINE,TRANSACTION_RULES,ERROR_HANDLING}.md`.
- Files modified: `src/server/repositories/access/people-and-labs.ts` (+ `labsRepository.lock`), `docs/DECISIONS.md` (D-024), `docs/PHASE_STATUS.md`, this file. **Cross-owner note:** `src/server/repositories/**` belongs to database-engineer; the read models and `lock()` were added at backend's request and need that owner's review. Frontend, contracts, schema and migrations **not changed**. No dependency added.
- Tests and actual results: `npm run verify`: Prettier ✔, ESLint ✔, tsc ✔, Vitest **212 passed, 4 skipped** (19 files), `next build` ✔.
  - New domain tests (78): every transition row's valid case; every wrong status and role; quantity bounds; evidence; holder, lab and lifecycle rules; student-held items can't transfer; closure blockers; import rows; receipt; checklist; IST days; history grouping.
  - New service tests (45, PGlite):
    - the PRD worked example 100 → 70/25/5 with holders, problem, alerts and history;
    - replay and key reuse; stale version → ITEM_CHANGED; insufficient quantity rolls back a multi-line shipment;
    - target-lab rules; wrong or duplicate receipts; per-line receipt; full transfer path with responsibility only on acceptance; decline note and first decision; student-held items refused; simultaneous reservations;
    - labs and people CRUD; one LA per lab; reassignment with history; empty-lab instant deactivation; full closure via hand-back; flagged hand-back keeps the lab Closing; student blockers;
    - checklist versions from tomorrow; Home, problems, overview, day-end and audit reads;
    - forced DB failure rollback and log; commit-time conservation rollback; failed command doesn't consume its key;
    - read scoping.
  - Skipped: `tests/db/{concurrency,services-concurrency}.test.ts` (no `TEST_DATABASE_URL`).
- Issues found and fixed during the phase:
  - correlated subqueries resolved the wrong `id` when Drizzle left columns unqualified; now table-qualified (caught by a test);
  - five read services were not scoped for non-CM roles that hold the same read permission (found in review, fixed, `read-scope.test.ts` added).
- Not done / open: API route handlers and the frontend wiring (next phase); `src/server/auth` building `AuthContext` from sessions (integration); photo upload and `photoUrl` (TD-03); flagged resolution (Q-02); cancel/recall (Q-35); first password (Q-17).
- Dependencies for next step: api-engineer wraps each service in `/api/v1` handlers (`toApiError` + `ERROR_HTTP_STATUS`); integration-engineer supplies `getAuthContext()` and the photo store; a PostgreSQL server for `test:db`.
- Manual verification: `npm run verify`; `npx vitest run tests/unit/services tests/unit/domain`; with PostgreSQL: `TEST_DATABASE_URL=…_test npm run test:db`.
- Status: **Complete, stopped for review.**

### 2026-12-02 — Database foundation — Senior Database Engineer role (main session, Opus 5.5; no subagent invoked)
- Summary: approved schema implemented in Drizzle + SQL migrations; integrity enforced in the database (constraints, enums, triggers, deferred quantity conservation); repository interfaces and implementations; dev seed (40 fictional campuses) and a dev-only Central Manager; database integration tests.
- Files created: `src/server/db/schema/{enums,access,inventory,movement,borrowing,audit,overview}.ts`, `db/migrations/0000_core_schema.sql`, `db/migrations/0001_integrity.sql`, `db/migrations/meta/*`, `db/roles/restricted-app-role.sql`, `src/server/db/seed/{dev-seed,dev-accounts,cli}.ts`, `src/server/repositories/{types,index}.ts`, `src/server/repositories/{access/people-and-labs,inventory/allocations,inventory/items,inventory/history,movement/shipments,audit/records,overview/records}.ts`, `tests/fixtures/{test-db,db-actors}.ts`, `tests/integration/db/{smoke,constraints,quantity-and-transactions,append-only,seed-and-checklist}.test.ts`, `tests/db/concurrency.test.ts`, `docs/database/{SCHEMA,RELATIONSHIPS,INTEGRITY_RULES,MIGRATION_GUIDE}.md`.
- Files modified: `src/server/db/schema/index.ts`, `package.json`/`package-lock.json` (+ `@node-rs/argon2` 2.2.2; scripts `db:seed`, `db:dev-cm`), `docs/DECISIONS.md` (D-023 proposed), `docs/PHASE_STATUS.md`, this file. Frontend, contracts and PRD rules **not changed**.
- Tests and actual results: `npx vitest run tests/integration/db` → **5 files, 40 tests passed** (PGlite). Covered: migrations apply; unique email, serial, college, Lab Associate; Instructor across labs; role and holder rules; status shapes; integer-paise money; version must advance; day-end completeness and uniqueness; the PRD worked example (100 → 70/30 → 70/25/5 with correct holders); commit-time rejection of lost units; rollback of a failed shipment; first-action-wins (one succeeds, one `ConflictError`); single receipt; single decision; reassignment version check; idempotency replay and mismatch; append-only on history, photos, problems, checklist, plus truncate; no-delete on users, labs, items; frozen received lines and submitted audits; photo key relativity; full 40-lab seed passing every constraint (9 statuses, conservation exact); Argon2id-only passwords; dev CM refusals (second CM, production). `drizzle-kit generate` reports no drift; `drizzle-kit check` OK. `tests/db/concurrency.test.ts` (real multi-session locking): **skipped**, no `TEST_DATABASE_URL`.
- Not run: `npm run db:migrate` / `db:seed` / `db:dev-cm` against a PostgreSQL server. None exists on this machine; Docker Desktop is installed but not running and was not started. The same migration files and seed function are exercised by the tests.
- Open questions touched: Q-24 (serial means quantity 1, enforced and flagged), Q-12 (reassignment primitive only), Q-02/Q-31 (problems have no resolution columns), Q-30 (alerts have no read state), Q-18 (production first-CM mechanism still open).
- Dependencies for next step: backend services use these repositories plus the domain transition table; integration-engineer owns `src/server/auth/password.ts` (reuse the Argon2 parameters in `dev-accounts.ts`); a PostgreSQL instance for local runs and `test:db`.
- Manual verification: `npm test` (runs the DB suite on PGlite); with a PostgreSQL server: set `DATABASE_URL`, then `npm run db:migrate && npm run db:seed`; `TEST_DATABASE_URL=…_test npm run test:db`.
- Status: **Complete, stopped for review.**

### 2026-12-02 — Central Manager frontend — Senior Frontend Engineer role (main session, Opus 5.5; no subagent invoked)
- Summary: complete, navigable CM frontend on mock data behind a typed data-access interface; shared UI foundations; typed fictional fixtures (40 labs); frontend unit tests; browser walkthrough.
- Files created: `src/data-access/{types,views,server,actions,client}.ts`, `src/mocks/{db,fixtures,mock-source,csv}.ts`, `src/client/{format,presenters,use-command,search-params}.ts`, `src/components/ui/*`, `src/components/domain/*`, `src/components/layout/*`, `src/components/copy/labels.ts`, `src/app/(public)/sign-in/*`, `src/app/(cm)/cm/**` (21 routes + loading/error/not-found and colocated client components), `src/app/icon.svg`, `public/samples/*.csv`, `tests/unit/frontend/*` (3 files), `tests/e2e/cm-walkthrough.mjs`, `docs/frontend/IMPLEMENTATION.md`, `docs/frontend/MOCK_DATA_CONTRACT.md`.
- Files modified: `src/app/{layout.tsx,page.tsx,globals.css}`, `eslint.config.mjs` (mock and data-access import bans), `package.json`/`package-lock.json` (+ lucide-react 1.80.0), `.env.example` (+ `DATA_SOURCE`), `docs/DECISIONS.md` (D-022 proposed), `docs/architecture/AGENT_FILE_OWNERSHIP.md`, `.claude/agents/frontend-engineer.md`, `docs/PHASE_STATUS.md`, this file. `src/contracts/**` **not modified**.
- Tests and actual results: `npm run verify` → Prettier ✔, ESLint 0 problems, `tsc` ✔, Vitest 4 files **49/49** ✔, `next build` ✔ (23 routes). Browser walkthrough (Edge, 1440×900 and 1280×720): final run **58 PASS / 0 FAIL / 3 SKIP**. The skips are one-off mock flows (hand-back receipt, decline, go-ahead) that **passed in earlier runs** of the same script and had been used up in the server memory. No console errors, page errors or 5xx.
- Issues found and fixed during verification: React lint errors (render-time reassignment in the timeline, setState in an effect in the camera dialog), a type-guard narrowing bug, stretched filter selects, unclear Home wording, a missing favicon (404), a Send-wizard search that dropped chosen quantities.
- Not verified: NVDA, 200 % zoom, axe scan, real camera capture, Firefox/Chrome, `.xlsx` parsing (mock refuses it honestly).
- Environment note: the walkthrough ran against a Next.js dev server **already running on port 3000 (PID 26048, started 1 Dec 23:40)** that this session did not start; it was not stopped. Its in-memory mock data now includes test records. Restart it to reset.
- Pending product decisions surfaced in the UI (never invented): Q-02/16, Q-06, Q-07, Q-12, Q-17, Q-22, Q-27, Q-29, Q-30, Q-33, Q-40, Q-43.
- Dependencies for next step: review; approval of D-022 and CA-01 – CA-15; backend phases implement the same interface; product answers to the B0 questions.
- Manual verification: `npm run dev` → http://localhost:3000 → sign in as `anjali.menon@example.org` / `mock-password-123`. Try Home → Labs → Pune Lab (Closing); Stock → select central rows → Send to lab; Upload stock with `public/samples/stock-with-errors.csv` then `stock-valid.csv`; Incoming → Pune hand-back; Transfer requests; Checklist settings.
- Status: **Complete, stopped for frontend review.** Real backend not integrated.

### 2026-12-02 — Central Manager UX design — Senior Enterprise Product Designer role (main session, Opus 5.5; no subagent invoked)
- Summary: design system, proposed neutral visual identity (no brand assets supplied), information architecture, 13 screen specs, 23 component specs, interaction specs for 19 actions, accessibility plan, and a clickable prototype. No backend, migrations or production code.
- Research honesty: no reference mockups exist in the workspace; **no external product was opened or inspected**. Patterns are general internal-tool conventions, not copies.
- Files created: `docs/design/{DESIGN_SYSTEM,DESIGN_TOKENS,INFORMATION_ARCHITECTURE,SCREEN_SPECIFICATIONS,COMPONENT_SPECIFICATIONS,INTERACTION_PATTERNS,ACCESSIBILITY}.md`, `docs/design/prototype/central-manager.html`, `docs/design/prototype/screenshots/01–07*.png`.
- Files modified: `docs/PHASE_STATUS.md`, this file. `src/` untouched.
- Key design decisions (proposed): Inter + JetBrains Mono; neutral cool-grey surfaces with one ink-blue accent; borders over shadows; 4/6 px radii; six status tones with shape markers (never colour alone); a separate ■ marker for lab lifecycle; five-group sidebar with 11 PRD screens; "Audits and day-end" combines the two CM monitoring views; Problems is read-only with no count badge (no resolved state, Q-31); no "finish deactivation" button (the lab deactivates on the last acceptance); every state change goes through a ChangeSummary confirmation.
- Tests: contrast calculated with the WCAG formula; Playwright on Microsoft Edge, 1440×900: 20 routes rendered; flow checks: invalid upload shows "Nothing was saved" and no preview ✔; valid upload → success ✔; hand-back footer "Accept 11 · Flag 1" and flag without reason/note refused ✔; decline needs a note ✔, toast shown ✔; checklist reorder enables Save ✔; header search finds items ✔; 0 JS errors (after fixing 5 issues found during the check: toast layer, click-loss on re-render, info-dialog pending state, helper name collision, sidebar height). `npm run lint` and `format:check` still pass.
- Pending product decisions shown in the design without being implemented: Q-02/Q-16 (flagged resolution), Q-06 (closure of reservations and requests), Q-07 (correction fields), Q-12 (reassignment step), Q-17 (first-password panel), Q-20/Q-21 (college key wording, editing), Q-27 (which labs can receive), Q-30 (alert read state), Q-33 (empty checklist, closing labs' day-end), Q-40 (partial fulfilment), Q-43 (student fields), Q-46 (in-progress audits).
- Not verified: NVDA screen-reader pass, 200 % zoom pass, axe scan (planned for implementation); the prototype needs internet access for the Inter font and Lucide icons (falls back to system fonts).
- Dependencies for next step: design approval; product answers to the B0 questions before the schema; Lucide (`lucide-react`) to be added by the frontend-engineer when screens are built.
- Manual verification: open `docs/design/prototype/central-manager.html` in Edge or Chrome; start at Home; try the "Prototype controls" on Upload stock; open Pune Lab (Closing) and Incoming › Pune Lab hand-back.
- Status: **Complete, presented for approval.**

### 2026-12-01 — Architecture, step 2 (foundation initialization) — Principal System Architect role (main session, Opus 5.5; no subagent invoked)
- Product-owner approval received for D-006 – D-020. Custom auth confirmed. Production photo driver **deferred** (TD-03, must be decided before the first deployment).
- Summary: foundation scaffolded by hand (not `create-next-app`, to avoid disturbing existing files); dependencies installed and pinned; lint, format, typecheck, test and build tooling; shared contracts; server env and DB foundation; CI workflow; agent ownership synced.
- Files created: `package.json`, `package-lock.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `eslint.config.mjs`, `.prettierrc.json`, `.prettierignore`, `drizzle.config.ts`, `vitest.config.ts`, `playwright.config.ts`, `.env.example`, `.github/workflows/ci.yml`, `db/migrations/.gitkeep`, `src/app/{layout.tsx,page.tsx,globals.css}`, `src/contracts/{index.ts,domain/enums.ts,domain/entities.ts,auth/permissions.ts,auth/context.ts,api/{common,auth,labs,staff,stock,shipments,transfers,audit,overview,photos}.ts}`, `src/server/config/env.ts`, `src/server/db/{client.ts,migrate.ts,schema/index.ts}`, `tests/unit/contracts/contracts.test.ts`.
- Files modified: `CLAUDE.md` (§4 decisions, new §11 architecture and commands), `docs/DECISIONS.md` (accepted; D-021), `docs/architecture/*` (status, TD-02 resolved, TD-03 deferred, TD-10/TD-11 added, init results, start command), `docs/AGENT_RESPONSIBILITIES.md` and all 13 `.claude/agents/*.md` (ownership), `docs/PHASE_STATUS.md`, this file.
- Decisions: D-021 (TypeScript 6.0.3, ESLint 9.39.5, ESM, Prettier scope, deferred runtime libraries).
- Tests run and actual results (`npm run verify`, Node 25.7, Windows): Prettier check passed · ESLint passed (0 problems) · `tsc --noEmit` passed · Vitest 1 file, **12/12 passed** · `next build` (16.4.6, Turbopack) compiled and generated 3 static routes. ESLint boundary probe: 4/4 expected violations reported; probe files deleted.
- Not run: `db:migrate` (no local Postgres; no migrations yet), `test:db`, `test:e2e`, GitHub CI (nothing pushed or committed).
- Warnings during install: Vitest 5.1.2 engine excludes Node 25 (works; use Node 24/22 LTS, TD-11); ESLint 9.39.5 is marked EOL (TD-10); drizzle-kit pulls deprecated `@esbuild-kit/*` transitively.
- Unresolved: TD-01, TD-03, TD-04, TD-05, TD-06, TD-07, TD-08, TD-09, TD-10, TD-11; product B0 questions unchanged.
- Dependencies for next step: product-owner answers to the B0 questions before the database-engineer writes the schema; a local or remote PostgreSQL for M2 development; Node 24 LTS recommended locally.
- Manual verification: `npm ci && npm run verify`; `npm run dev` then open http://localhost:3000 (placeholder page); review `src/contracts/**` against `docs/architecture/API_CONTRACTS.md` and `DATA_MODEL.md`.
- Status: **Complete**, awaiting product-owner review. Nothing committed or pushed.

### 2026-12-01 — Architecture, step 1 (design) — Principal System Architect role (main session, Opus 5.5; no subagent invoked)
- Summary: technology evaluation and recommended stack; layered modular-monolith design; shared contracts (enums, entities, permissions, AuthContext, API catalogue, error envelope, pagination, idempotency, concurrency, transaction boundaries); deployment and persistence analysis for Replit; agent file ownership.
- Files created: `docs/architecture/` SYSTEM_ARCHITECTURE.md, TECH_STACK.md, FOLDER_STRUCTURE.md, API_CONTRACTS.md, DATA_MODEL.md, AUTHENTICATION.md, DEPLOYMENT_ARCHITECTURE.md, AGENT_FILE_OWNERSHIP.md.
- Files modified: `docs/DECISIONS.md` (D-003 superseded; D-006 – D-020 Proposed), `docs/PHASE_STATUS.md`, this file.
- Decisions: D-006 – D-020 **Proposed**. Unresolved: TD-01 – TD-09.
- Tests: none (no code). Initialization and build verification wait for approval.
- Product rules **not** encoded pending answers: Flagged exit (Q-02), bad-return and audit-Missing status (Q-03), closure of pending obligations (Q-06), correction scope (Q-07), reassignment (Q-12), credentials and first CM (Q-17/Q-18), cancel or recall (Q-35/Q-37). The affected endpoints are marked HOLD in API_CONTRACTS.
- Dependencies for next step: approval of the ADRs → initialization.
- Status: Complete (superseded by step 2 below, which is the newer entry above).

### 2026-12-01 — Product Analysis — Senior Product Analyst role (main session, Opus 5.5; no subagent invoked)
- Summary: analysed the whole approved PRD (20 pp.); extracted and categorised the Central Manager requirements; built the transition matrix, permissions, workflows, edge cases and open questions. No code, technology choices or UI design.
- Files created: `docs/product/PRD_ANALYSIS.md`, `CENTRAL_MANAGER_REQUIREMENTS.md`, `REQUIREMENTS_MATRIX.md`, `ROLE_PERMISSIONS.md`, `WORKFLOWS.md`, `STATE_TRANSITIONS.md`, `EDGE_CASES.md`, `OPEN_QUESTIONS.md`.
- Files modified: `docs/OPEN_QUESTIONS.md` (now an index of the product list; the earlier "proposed defaults" were removed so none is mistaken for a decision), `docs/REQUIREMENTS_MATRIX.md` (pointer header), `docs/AGENT_RESPONSIBILITIES.md` and `.claude/agents/product-analyst.md` (ownership now includes `docs/product/**`), `docs/PHASE_STATUS.md`, this file.
- Decisions: none. Every undefined rule is recorded as a question, not assumed.
- Tests: no code. Document consistency check (counts, Q-ID cross-references) passed.
- Unresolved: 45 open questions. 11 block Phase 00 (B0), 21 block a CM slice (B1), 5 block later roles only (B2), 8 non-blocking.
- Key findings: Flagged has no defined exit (Q-02), which also means a lab with flagged hand-backs can never finish deactivation (C-5). There's no defined way to create the first CM account (Q-18). Quantity splitting conflicts with "one status, one holder per item" until a tracking unit is decided (Q-04).
- Dependencies for next step: product-owner answers to the B0 questions; Phase 00 assignment.
- Manual verification: read `docs/product/PRD_ANALYSIS.md` first, then `CENTRAL_MANAGER_REQUIREMENTS.md` and `OPEN_QUESTIONS.md`. Spot-check page references against the PDF. Check the rebuilt tables (Q-14) in `STATE_TRANSITIONS.md` §1 and `ROLE_PERMISSIONS.md` §3.
- Status: Complete, awaiting review.

### 2026-12-01 — Initialization — main orchestrator (Opus 5.5, single session, no subagents invoked)
- Summary: inspected the workspace, read the PRD, set up project rules, coordination docs, agent definitions and a local git repo.
- Files created: `CLAUDE.md`, `.gitignore`, `.gitattributes`, `docs/PROJECT_CONTEXT.md`, `docs/DEVELOPMENT_ROADMAP.md`, `docs/PHASE_STATUS.md`, `docs/AGENT_RESPONSIBILITIES.md`, `docs/DECISIONS.md`, `docs/OPEN_QUESTIONS.md`, `docs/REQUIREMENTS_MATRIX.md`, `docs/HANDOFF.md`, `docs/reference/PRD_extracted.txt`, 13 files in `.claude/agents/`.
- Files modified: none (the repo was empty apart from the PRD).
- Decisions: D-001, D-002, D-004, D-005 accepted. D-003 pending Phase 00.
- Tests: none (no code).
- Unresolved: Q-01 to Q-17 in `OPEN_QUESTIONS.md`.
- Dependencies for next step: Phase 00 assignment from the product owner.
- Manual verification: open the files above. Run `git status` (all untracked). Run `/agents` in Claude Code to list the project agents (a restart may be needed).
- Status: Complete, awaiting review.

## Student email + password sign-in (D-031, 2026-12-07)
Branch `feature/student-password-signin`. Students sign in like staff (initial password `nxtwave`, forced change, minimum 8 characters). Migration 0005 drops the two student constraints. Student creation in production is open (Q-48). Run `npm run db:migrate` on any existing database.
