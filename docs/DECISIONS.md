# Decisions Log (ADR-style)

Every architectural or contract decision goes here. Shared contracts, DB schema and architecture change only through an entry approved by the orchestrator (and, where noted, by the product owner).

Template:
```
## D-NNN — Title
- Date: YYYY-MM-DD · Status: Proposed | Accepted | Superseded by D-xxx
- Decided by: product owner / orchestrator
- Context:
- Decision:
- Consequences:
```

## D-001 — Mandatory technology
- Date: 2026-12-01 · Status: **Accepted** · Decided by: product owner (engineering brief §1)
- Decision: Claude Code is the only AI dev tool. VS Code, Next.js, TypeScript (preferred), Tailwind CSS, Git, GitHub as canonical remote, Replit hosting via GitHub import, desktop browser only.
- Consequences: the repo must stay importable and runnable on Replit at all times. No other AI coding agents.

## D-002 — Central Manager first
- Date: 2026-12-01 · Status: **Accepted** · Decided by: product owner (brief §3)
- Decision: the CM module is built end to end and reviewed before the full LA, Instructor and Student modules. Shared architecture supports all four roles. Cross-role steps use domain contracts plus test fixtures, never fake role-switching.
- Consequences: how this aligns with PRD §14 is Open Question Q-01.

## D-003 — Database, ORM, backend shape, auth libraries, photo storage
- Status: **Superseded by D-006 – D-020** (Proposed, 2026-12-01)
- Note: shadcn/ui isn't adopted. The UI component approach is left to the UI/UX design phase.

## D-004 — Role naming
- Date: 2026-12-01 · Status: **Accepted** · Decided by: orchestrator (from the PRD)
- Decision: use the PRD's role names exactly: Central Manager, Lab Associate, Instructor, Student. ("Lab Operator" from an earlier session isn't used.)

## D-005 — Project initialization
- Date: 2026-12-01 · Status: **Accepted**
- Decision: local git repo initialised on `main`, with no remote and no commits yet. Subagents defined in `.claude/agents/`. Coordination docs in `docs/`.

---
# Architecture phase ADRs (2026-12-01) — Status: **Accepted** by the product owner on 2026-12-01
Details are in `docs/architecture/*`. Proposed by system-architect (main session, Opus 5.5).
Product-owner selections at approval: **D-015 custom auth confirmed** (not Better Auth). **D-017 production photo driver deferred**: only the interface and the local dev/test driver are built now; the production driver (Replit Object Storage or S3/R2) **must be chosen before the first deployment** (TD-03 is now a deployment blocker).

## D-006 — Modular monolith inside Next.js
- Context: ~40 labs; strict single-transaction invariants (one holder/status, first action wins, history in the same commit); one Replit deployment.
- Decision: one Next.js app containing UI, API (Route Handlers), services, domain and repositories, split into modules (access, inventory, movement, borrowing, audit, overview, media). No separate backend or microservices.
- Consequences: simple deployment and ACID transactions. Module boundaries are enforced by lint rules. Can be split later if a real need appears.

## D-007 — TypeScript strict + Next.js 16 App Router + React 19 + Tailwind 4
- Decision: App Router with route groups per role. Server Components for reads. TypeScript `strict` and `noUncheckedIndexedAccess`.
- Open: TD-02 (TypeScript 7.0 vs 6.0.x, settled by the build check).

## D-008 — Route Handlers under `/api/v1` are the only mutation path; Zod contracts are shared
- Decision: all writes go through versioned Route Handlers validated by Zod schemas in `src/contracts`. Server Components may call service read functions directly with an `AuthContext`. Server Actions aren't used as the primary mutation path.
- Consequences: explicit, testable contracts for independent agents. A little more client code (fetch wrapper).

## D-009 — PostgreSQL + Drizzle ORM + drizzle-kit SQL migrations + `pg`
- Alternatives: SQLite (rejected: ephemeral Replit disk), Prisma (strong, but weaker row-locking ergonomics), Kysely (more boilerplate).
- Decision: Replit-managed PostgreSQL; Drizzle for typed queries and `FOR UPDATE`; committed SQL migrations, hand-edited for triggers and CHECKs.
- Consequences: Drizzle is pre-1.0, so versions are pinned and it's wrapped in repositories.

## D-010 — Allocation-based tracking unit
- Context: PRD items carry quantities that split (FR-08/09/12); invariant of one status and one holder (§8).
- Decision: `items` (catalogue: name, unit cost, serial/tag) plus `allocations` (quantity with exactly one status, one responsible user, lab context). Splits create allocations; history references allocations.
- Consequences: enforces the invariant at row level. **Doesn't decide Q-04's display questions.** Merging or showing identical allocations is a read-side concern.

## D-011 — Database-enforced immutability of history, photos, submitted audits, day-end records
- Decision: `BEFORE UPDATE OR DELETE` triggers raise an exception; repositories expose no update or delete; restricted DB role if the platform allows it (TD-05). Labs and users also have no-delete triggers.

## D-012 — One command = one transaction; optimistic versions + row locks
- Decision: each command runs in a single DB transaction. Rows are locked `FOR UPDATE` in id order, `expectedVersion` is compared (409 `ITEM_CHANGED`), the transition is applied via the pure domain table, and history, problems and alerts are written in the same transaction.

## D-013 — Mandatory idempotency keys on mutations
- Decision: an `Idempotency-Key` header is required on POST/PUT/PATCH and stored per user for 24 h in Postgres. Replays return the stored response; a reused key with a different body gets 422.

## D-014 — Permission-based authorization with server-resolved lab scope
- Decision: fixed role→permission map in `src/contracts/auth/permissions.ts`. Lab scope is resolved from the `labs` assignments at request time. Out-of-scope resources return 404. Enforced in services, not middleware.

## D-015 — Custom staff authentication: Argon2id + DB-backed opaque sessions
- Alternatives: Better Auth (re-evaluate at TD-01), Auth.js Credentials (rejected), Lucia (deprecated).
- Decision: `@node-rs/argon2`; 32-byte random session token, SHA-256 stored; HttpOnly Secure SameSite=Lax cookie; idle and absolute expiry; sessions deleted on deactivation; Origin check for CSRF; Postgres-backed sign-in throttling.
- Pending product input: Q-17 (first password and reset), Q-18 (first CM), Q-42 (policy values).

## D-016 — NxtWave SSO through an adapter interface only
- Decision: define `SsoProvider` and `SsoIdentity`; students get the same DB session mechanism. **No protocol, library or claim mapping is finalised** (TD-01, Q-11).

## D-017 — Photo storage behind a write-once interface; Replit Object Storage in production
- Decision: `PhotoStorage` (put/get/exists; no delete or overwrite); drivers `replit` (production default), `local` (dev/test only; refused in production), `s3` (fallback). Photos are served only through an authorized route.
- Open: TD-03 (Replit storage vs S3-compatible, by backup and retention needs).

## D-018 — Spreadsheet parsing: `read-excel-file` + `papaparse`, behind `StockFileParser`
- Rejected: SheetJS npm 0.18.5 (stale, advisories) and ExcelJS (no release since Dec 2024). Formats pending Q-23 / TD-06.

## D-019 — Testing and code quality: Vitest, PGlite, real-Postgres concurrency suite, Playwright, ESLint + Prettier, GitHub Actions CI
- Decision: domain unit tests; service and repository integration tests on PGlite; locking and concurrency tests on real Postgres; E2E on Playwright desktop Chromium. Layer-boundary import rules in ESLint.

## D-020 — Replit deployment: Autoscale, build runs migrations, secrets in Replit Secrets, npm + Node 22
- Decision: build `npm ci && npm run db:migrate && npm run build`; run `npm run start` on `$PORT`. Production photos never go to local disk. Backups per TD-04.

## D-021 — Foundation initialization choices
- Date: 2026-12-01 · Status: **Accepted** · Decided by: system-architect, within the approved D-006 – D-020
- Decision: TypeScript 6.0.3 (TD-02 resolved: TS 7.0 lacks the compiler API that typescript-eslint and Next need); ESLint 9.39.5 (Next's plugin set doesn't support ESLint 10 yet, TD-10); package `"type": "module"`; Prettier excludes `docs/`, `CLAUDE.md` and `.claude/` (human-maintained Markdown); runtime libraries for auth, spreadsheet parsing and photo storage are installed by their owning agents when their slice starts.
- Consequences: foundation passes format, lint, typecheck, unit tests and production build (see PHASE_STATUS).

## D-022 — Frontend data-access seam and mock data source (Central Manager frontend phase)
- Date: 2026-12-02 · Status: **Proposed, awaiting orchestrator / product-owner approval** · Proposed by: frontend-engineer role (main session, Opus 5.5)
- Context: the CM frontend had to be built before any backend existed, with mock data that can't be mistaken for persistence and can be swapped without rewriting screens.
- Decision (proposed):
  1. Screens depend only on `CentralManagerDataSource` (`src/data-access/types.ts`). Pages read through `getDataSource()`. Client components send commands only through `src/data-access/client.ts`.
  2. **Temporary transport:** while the mock is the only implementation, commands travel as Next.js server actions (`src/data-access/actions.ts`), each re-checking the session. This is a deliberate, temporary deviation from D-008. At integration, `client.ts` switches to the `/api/v1` HTTP client with the same signatures.
  3. The mock (`src/mocks/**`) is refused when `NODE_ENV=production`, shown with a permanent "Mock data" banner, and can't be imported by screens (ESLint).
  4. Mock-mode sign-in uses a `lip_mock_session` cookie and a fictional CM password. Real staff auth (D-015) replaces it at integration.
  5. New dependency: `lucide-react` 1.80.0 (pinned), as named in the approved design (DESIGN_TOKENS §8).
  6. Proposed contract additions CA-01 – CA-15 are listed in `docs/frontend/MOCK_DATA_CONTRACT.md` §4 for the system-architect. The approved contracts were not edited.
- Consequences: the screens are ready for integration. The backend must implement the same interface (or the architect amends it via the CA list).

## D-023 — Database foundation choices (database phase)
- Date: 2026-12-02 · Status: **Proposed, awaiting approval** · Proposed by: database-engineer role (main session, Opus 5.5)
- Decision (within D-009 – D-013):
  1. Cross-row invariants live in database triggers (`db/migrations/0001_integrity.sql`): append-only and no-delete tables, holder-role validation per status, version must advance on every update, frozen received lines and submitted audits, every checklist item ticked on day-end, history matches its allocation.
  2. **Quantity conservation is checked at COMMIT** by deferred constraint triggers (Σ allocations = item total), so splits and moves must balance inside one transaction.
  3. **Checklist versions:** a refinement of DATA_MODEL's `UNIQUE(effective_from)`. Versions stay append-only; the version in force on a day is the latest-created one with `effective_from ≤ day`, so re-saving tomorrow's list adds a version instead of updating one.
  4. **A serial or tag number means one unit** (CHECK `total_quantity = 1`). Pending confirmation under Q-24; dropping it later is a one-line additive migration.
  5. `shipments.transfer_request_id` is a DEFERRABLE foreign key (the two tables reference each other).
  6. The development seed loads the same fictional fixtures as the frontend mock (`src/mocks/fixtures.ts`), so the mock UI and a seeded database show the same world. Refused in production.
  7. Development-only Central Manager creation (`npm run db:dev-cm`). The production mechanism stays open (Q-18, TD-07).
  8. `@node-rs/argon2` 2.2.2 installed now (approved in D-015) so development accounts are hashed exactly as production will hash them.
  9. Repositories are function-style interfaces taking a `DbExecutor` (database or transaction), with no update or delete methods for append-only tables.

## D-024 — Backend services: product decisions and engineering choices (backend phase)
- Date: 2026-12-02 · Proposed by: backend-engineer role (main session, Opus 5.5)
- **Product-owner decisions, given in this session (2026-12-02), applied in code:**
  1. **Q-12 (staff replacement):** when a Lab Associate is replaced, everything they are responsible for at that lab moves to the new Lab Associate: In lab, Reserved for student, Handed over, Reserved for transfer, and In transit or Flagged where they are the sender. All at once, one transaction, one `RESPONSIBILITY_REASSIGNED` history line per allocation.
  2. **Q-27 / Q-29 (guard rails):** stock is shipped or transferred only to a lab that is Active and has a Lab Associate. Deactivating staff is allowed, with a warning listing what they still hold (not blocked).
  3. **Empty lab (FR-03):** if nothing blocks closure when the CM begins deactivation, the lab goes straight to Deactivated in the same transaction.
  4. **Q-22 (creation history):** product owner: "a single line, but when clicked it should expand and be detailed". Implemented as: each step is still its own permanent history line (no step skipped), sharing one correlation id; the history read service groups them into **one entry with a headline that expands into the detailed lines** (`stockService.historyEntries`). The expandable display is frontend work for a later phase.
- **Engineering choices — Status: Proposed, awaiting approval:**
  5. Services are plain function objects taking `(deps, ctx, …)`. `deps` injects db, clock and logger; there is no global state. Commands run through `runCommand` (one transaction, idempotency claim inside it, response stored as JSON for replay).
  6. Every status change goes through `transition()` → pure `applyTransition()`; nothing else writes `allocations.status`.
  7. Lock order: shipment → labs → allocations, ascending id within a kind. Lab rows are locked `FOR SHARE` by movement commands so a concurrent lifecycle change waits.
  8. A stock correction writes one `STOCK_CORRECTED` history line attached to the item's largest allocation (status unchanged; quantity = item total), because history lines require an allocation.
  9. Read models live in `src/server/repositories/read/*` (database-engineer's area, added at backend's request; review requested).
  10. `labsRepository.lock()` was added for lab row locks (same).
  11. Read scoping for permissions that several roles hold: lab staff see only their lab's shipments, audits and history lines; a student sees only their own lines and log. Campus-wide Home is CM-only.
  12. The CM Home's "labs not closed today" counts Active labs only (Q-09 still open).

## D-025 — API and authentication: product decisions and engineering choices (API phase)
- Date: 2026-12-02 · Proposed by: API and authentication engineer role (main session, Opus 5.5)
- **Product-owner decisions, given in this session (2026-12-02), applied in code:**
  1. **Q-17 first password:** when the CM creates a Lab Associate or Instructor (or resets one), the portal shows a random one-time temporary password **once**. The person must change it at first sign-in; until then only session, change-password and sign-out work. Replays never repeat the password (it isn't stored in the idempotency table). `POST /staff/:id/reset-password` is built.
  2. **Q-18 / TD-07 first Central Manager:** operator command `npm run bootstrap:cm -- --email … --name …`, not reachable over HTTP. Refuses if an active CM exists; prints a temporary password once; forces a change at first sign-in.
  3. **Q-23 / TD-06 stock file format:** CSV now (no new dependency). `.xlsx`/`.xls` are refused with `415` and "Save as CSV". `.xlsx` support later follows D-018 (read-excel-file) when the format is decided.
  4. **Page guard:** `requirePageRole` is built and tested now. The `/cm` pages switch from the mock guard to it in the frontend-integration phase.
- **Engineering choices — Status: Proposed, awaiting approval:**
  5. One route wrapper (`src/server/http/handler.ts`) does CSRF, session, AuthContext, the temporary-password gate, id/query/body validation and size limits. Handlers call exactly one service. Route files under `src/app/api/v1` are thin re-exports.
  6. CSRF: a missing `Origin` on a non-GET request is refused as well as a foreign one (non-browser clients must send it).
  7. Unknown query keys → 422; non-UUID path ids → 404.
  8. Photo upload checks the real image type from the file bytes. Photos are readable by the CM, by the uploader, and by staff of labs whose records reference the photo. Production photo storage stays TD-03: until it is chosen, uploads in production fail clearly.
  9. Added endpoints beyond §9 for screens that already exist: `GET /labs/options` (CA-01), `GET /labs/:id/closing`, `GET /stock/overview`, `POST /stock/imports/preview` (CA-10), `GET /items/:id/history?grouped=true` (Q-22 decision). `POST /staff/:id/reassign` maps to staff replacement (Q-12 decision).
  10. Lab Associate routes for the shared operations (`POST /transfer-requests`, `/transfers/:id/ship`, `/labs/:id/handbacks`) are not exposed until M3; their services exist. `POST /shipments/:id/receive` is exposed because the CM receives hand-backs through it; the service enforces who may receive what.
  11. A session cookie `Max-Age` equals the absolute limit (7 days); the server enforces the 12-hour sliding idle limit.

## D-026 — Central Manager integration: product decisions and engineering choices (integration phase)
- Date: 2026-12-02 · Proposed by: full-stack integration engineer role (main session, Opus 5.5)
- **Product-owner decisions, given in this session (2026-12-02), applied:**
  1. **Local real database:** a throwaway Docker container `lab-portal-pg` (postgres:17). Credentials are only in the untracked `.env.local`; nothing is committed.
  2. **Mock data:** tests and the development seed only. The running app always uses the real database: no `DATA_SOURCE` switch, no fallback. The mock banner and sign-in hint are removed.
- **Engineering choices — Status: Proposed, awaiting approval:**
  3. **D-022 retired:** the temporary server-action transport is deleted. Browser commands use `/api/v1` through `src/data-access/client.ts` (D-008), with the same function signatures, so screens are unchanged. Server pages read through the services with the session's AuthContext (`src/data-access/service-source.ts`).
  4. **After a command:** a successful command triggers `router.refresh()` (already in the screens), so data is re-read from the database. No sockets or polling.
  5. **Page guard:** the `/cm` pages now use the real session guard (D-025 item 4). A temporary password leads to a "Set a new password" step on the sign-in page.
  6. **Screen changes, limited to integration needs:**
     - **people:** a one-time password dialog after adding a person, and a "New temporary password" button (Q-17);
     - **header:** the sign-out button became a client button;
     - **photos:** the photo input uploads the real file; the photo thumbnail says when an image can't be shown;
     - **hand-back:** the receipt editor stays mounted to keep its result;
     - **copy:** updated where Q-12, Q-17, Q-22 and Q-29 are now decided, and the empty-lab deactivation message.
  7. **Services aligned with the approved design:**
     - **Home:** pending-work links and detail lines (S-01);
     - **Problems:** the problem link goes to the item's history entry;
     - **Duplicates:** messages and field errors as in SCREEN_SPECIFICATIONS;
     - **Lab history:** `labsService.history` added.
  8. **Database pool:** an `error` listener so a dropped idle connection can't crash the server.
  9. **Test runner:** Vitest `maxWorkers: 6`.

## D-027 — Security hardening (security audit phase)
- Date: 2026-12-02 · Proposed by: application security engineer role (main session, Opus 5.5), with an independent static review by the `security-engineer` subagent · The product owner approved all four fix groups (S1, S3–S4, S5–S8, S9–S10) on 2026-12-02.
- Decisions applied:
  1. **Two database logins (S1):**
     - migrations run as the owner (`MIGRATION_DATABASE_URL`);
     - the app runs as `lab_portal_app`, with no UPDATE, DELETE or TRUNCATE on append-only tables and no ownership;
     - `db:migrate` re-applies `db/roles/restricted-app-role.sql`, which was rewritten because the old script failed.
     - Replit support is TD-05.
  2. **Sign-in throttling (S3):**
     - the client IP comes only from `TRUSTED_PROXY_HOPS` trusted proxies (default 0);
     - attempts are serialized per email with an advisory lock;
     - after 5 failures, a progressive delay of 1 to 60 s replaces the 15-minute lockout;
     - change-password allows 5 wrong attempts per 15 minutes.
     - All values are engineering defaults pending Q-42.
  3. **Request bodies (S4):** streamed with a hard byte limit; route-level `permission` checked before any body is read.
  4. **Security headers (S5):** CSP (`'unsafe-inline'` scripts still needed; a nonce-based CSP is a follow-up), X-Frame-Options DENY, Referrer-Policy same-origin, Permissions-Policy (camera self), HSTS on https.
  5. **Smaller fixes (S6–S10):**
     - a malformed cookie counts as no session;
     - logs never include error messages or query parameters (`safeErrorDetail`);
     - photos are `no-store`;
     - evidence photos must belong to the uploader and are used once;
     - dev seed needs `ALLOW_DEV_SEED=1`;
     - migration `0002`: one active Central Manager;
     - the unused server-side sign-in path is disabled.
- Open: **S2 backups (TD-04)** and the production photo store (TD-03). The module is **not release-ready** until both are done.

## D-028 — Deployment on Replit: photo store, production migrations, start-up checks (deployment-readiness phase)
- Date: 2026-12-02 · Proposed by: deployment and DevOps engineer role (main session, Opus 5.5) · Product owner decisions given 2026-12-02: photo store = **Replit App Storage**; production schema = **our own migrations on the Replit production database**; fix the CI typecheck; the product owner will make the GitHub repository private.
- Decisions applied:
  1. **TD-03 resolved: production photos in Replit App Storage.**
     - Driver `PHOTO_STORAGE_DRIVER=replit` (`src/server/storage/replit-photo-store.ts`, `@replit/object-storage@1.0.0`, exact pin);
     - keys under `photos/`; write-once; no delete;
     - the optional `REPLIT_OBJECT_STORAGE_BUCKET_ID` selects a bucket, otherwise the App's default bucket;
     - `s3` stays reserved and is refused by the config.
     - **Limit:** App Storage has no versioning or retention lock, so the Replit App's owners can delete objects; mitigated by off-Replit photo backups (`docs/deployment/BACKUP_AND_RECOVERY.md`).
  2. **Production schema comes only from this project's migrations.**
     - Replit's Publish step copies tables from development to production but **not functions, triggers or grants**, which hold the history and photo protections and the quantity check.
     - So `npm run db:migrate` is applied to production (owner connection string, one command, from the Replit Shell) **before** every Publish, and Publish's schema-change list must be empty.
     - The first publish happens with an empty development database.
     - **Supersedes D-020's plan** to migrate inside the build: Replit says the build must not change the database.
  3. **Build and start:**
     - `.replit`: Node 22, PostgreSQL 16 tools, Autoscale, build `npm ci --include=dev && npm run build`, run `npm run start` (`next start -H 0.0.0.0`, `$PORT`), port 3000 → 80.
     - `typecheck` runs `next typegen` first, so a fresh clone type-checks; this fixes the CI failure on `043fb81`.
  4. **Start-up checks:**
     - `src/instrumentation.ts` validates the environment when the server starts and **exits** on invalid settings (Next.js alone only logs and keeps serving);
     - production also requires an `https` `APP_ORIGIN`;
     - every production build sends HSTS (headers are fixed at build time, when `APP_ORIGIN` may be absent).
  5. **Test harness:** API tests serialise multipart bodies before building the Request. This avoids an undici bug that raised unhandled `ERR_INVALID_STATE` errors when the server cancels an oversized body; server code is unchanged.
- Open:
  - **TD-05:** a restricted login on Replit production; until confirmed, the app uses Replit's owner login and the triggers are the protection.
  - `TRUSTED_PROXY_HOPS` value on Replit.
  - **S2 / TD-04 backups** (release blocker).
  - Retention (Q-13).

## D-029 — Central Manager refinement: product-owner overrides and shared contracts (CM refinement phase)
- Status: **Accepted by the product owner 2026-12-02** (refinement brief + answers in session). Recorded by the orchestrator (main session, Opus 5.5).
- Product-owner overrides of the PRD / CLAUDE.md (the brief says its explicit changes supersede earlier presentation and workflow requirements):
  1. **Request fulfilment from the Central Store.** A Lab Associate's request (FR-10) may now be fulfilled either by a lab-to-lab transfer (FR-11, unchanged) **or** by a Central Store shipment (FR-08). `POST /api/v1/shipments` accepts optional `transferRequestId` + `transferRequestVersion`; the request must be Waiting and come from the receiving lab, and is marked actioned (`resulting_shipment_id`) in the same transaction. No new request state; the fulfilment source is derived from the resulting shipment's kind. Opening a request reserves nothing.
  2. **Optional movement note.** `shipments.note` (≤ 500 chars, nullable, **immutable after insert** — trigger `shipments_note_immutable`) is written at Review for both Central Store shipments and transfers, and copied to each history line's `note` for that movement. It is not a delivery-scheduling system.
  3. **College ID removed from the Create lab form.** `labs.college_key` is now nullable (null = SSO college mapping pending). Uniqueness is kept when set. "One lab per college" (FR-02) is checked by College ID when given and always by college name (case-insensitive). Student SSO matching skips labs whose mapping is pending, so no student can reach a lab without a verified mapping. Dependency: an authoritative NxtWave college mapping before student sign-in goes live (links Q-20/Q-21).
  4. **Page rename:** "Transfer requests" → "Requests" (the route `/cm/transfers` keeps working; new route `/cm/requests`).
  5. **Audits and Day-End Checklist** become two pages under Labs. Checklist settings stay under Administration.
  6. **People: the visible "Replace…" action is removed.** The reassignment service (`POST /staff/:id/reassign`, W10) is kept and reached through the person's page, so no inventory or task can end up with a deactivated person.
  7. **Development seed reduced to five fictional campus labs** (Hyderabad, Bengaluru, Chennai, Pune, Jaipur) plus the Central Store, which is not a lab. These are demonstration data, not real NxtWave campuses.
  8. **Antigravity (CLAUDE.md §4 override, limited):** may be used by the product owner for **visual review only**. It does not edit implementation files or business logic. Claude Code does not invoke it and never claims its results.
- Unchanged: the nine statuses, every transition and actor, sender responsibility until acceptance, one history line per change, immutable history and photos, no fake role switching. Other roles' steps (ship, accept, flag) are verified only through test fixtures.
- Migration: `db/migrations/0003_cm_refinement.sql`.

## D-030 — Lab Manager module: product-owner overrides and shared contracts (Lab Manager phase)
- Status: **Accepted by the product owner 2026-12-03** (iteration brief + answers in session). Recorded by the orchestrator (main session, Opus 5.5).
- The product owner states the Central Manager module is satisfactory and assigns the Lab Manager (PRD: Lab Associate) module. Instructor and Student interfaces stay out of scope; their steps are shared services verified by tests and a development-only command.
- Overrides of the PRD / CLAUDE.md:
  1. **Display name "Lab Manager"** replaces "Lab Associate" in every user-facing place (CLAUDE.md §5 override). The role code `LAB_ASSOCIATE`, database enums and API contracts are unchanged; `ROLE_LABEL` is the single display mapping.
  2. **Central Manager Home simplified**: only stock requests, transfer requests, the Central Manager's own requests to campuses, and compact exception links (labs closing, day not closed). Recent activity, Incoming, Problems and routine student activity are removed from Home (pages, badges and records remain).
  3. **Central Manager requests to a campus** (new workflow; the PRD only has the closing-lab hand-back):
     - CM selects a campus, items and quantities, a reason and optional instructions. Asking moves nothing.
     - The campus Lab Manager prepares items: **In lab → Reserved for transfer** (T-14 `PREPARE_FOR_CENTRAL`), shipment kind `LAB_TO_CENTRAL`, Lab Manager stays responsible. Then **Reserved for transfer → In transit** (T-15 `SHIP_TO_CENTRAL`), still the Lab Manager's responsibility.
     - The CM receives through the existing receipt service: **In transit → With Central Manager** (T-16 `ACCEPT_FROM_LAB`) or Flagged (T-05) with the sender responsible; flags appear in Problems.
     - **Shortfall (product-owner decision):** the Lab Manager may prepare fewer units than asked, with a required note; the request closes as "Partly sent" and the CM can send a new request. No decline and no cancel are defined.
     - Request progress (`central_requests.state` WAITING → ACTIONED, then the shipment's state) is tracked separately from item status. Ordinary requests never touch the lab lifecycle; a Closing lab still uses the hand-back.
  4. **Four handover photos** (front, back, left side, right side) replace the PRD's single handover photo. **Granularity (product-owner decision):** four photos per item line; a student request is one item line, and a serialized item is its own line, so each serialized unit gets its own four. Stored in append-only `handover_photos` (unique per request and position; a photo can be used once). The same image (same SHA-256) cannot fill two positions. The return keeps the PRD's single required photo.
  5. **Other roles before their modules exist (product-owner decision):** automated tests run the real shared services as Instructor and Student, and a **development-only terminal command** (refused in production and when `ALLOW_DEV_SEED` is not set; not reachable from any screen) can approve a request or accept/return an item as a fictional Instructor or Student for demos. No role switching in the app.
  6. **Development staff passwords:** every fictional staff account in the dev seed uses the development password, so each Lab Manager can sign in locally.
  7. **Logo:** left out for now by the product owner; the shared brand component shows the name "NxtWave" until the official asset is added to `public/`.
- Schema (migration `0004_lab_manager`): `central_requests`, `central_request_lines`, `shipments.central_request_id`, shipment kind `LAB_TO_CENTRAL`, history events `PREPARED_FOR_CENTRAL` / `SHIPPED_TO_CENTRAL`, `handover_photos`, `photo_position`; `allocations_reserved_for_transfer_shape` now requires a shipment instead of a destination lab (a Central Store request has none).
- Access: Lab Manager pages live under `/lm`; `requireLabManager()` (`src/data-access/lm-server.ts`) takes role and campus only from the session; sign-in sends each role to its own workspace.
- Unchanged: the nine statuses, sender responsible until acceptance, one history line per change, immutable history and photos, ₹5,000 audit photo rule, no fake role switching.

## D-031 — Real inventory data import; demonstration seed removed from deployments
- Status: **Directed by the product owner 2026-12-04** ("extract the data, do not commit the workbook, do not hardcode data into the repo, remove the mock data, work around blockers").
- **Privacy:** company registers are confidential and this repository is public. The importer (`npm run import:inventory`, `src/server/import/workbook/`) contains rules only; the workbook, the decisions file and the reports are read/written at run time from paths **outside** the repository (the command refuses paths inside it). Run it from a private machine against the target `DATABASE_URL` so the workbook never enters the Replit workspace.
- **Source semantics:** the register's "Qty" is the dispatched/planned quantity per campus, not verified stock (remarks and unticked acknowledgements contradict it).
- **Opening-balance technique (works around: no staff, no counts, no costs):** per product, one item is created With Central Manager (STOCK_CREATED) and each source line is moved to an opening-balance shipment **In transit** to its campus, Central Manager responsible (SHIPMENT_SENT, note = source sheet/row, acknowledgements, remarks). Nothing is claimed In lab. When each campus's Lab Manager is assigned, they confirm real counts with the normal receipt (accept / flag with the sender responsible). This creates in-transit shipments to labs that have no Lab Manager yet — a deliberate, documented exception to the Q-27 receiving rule for historical dispatches; acceptance still requires the assigned Lab Manager.
- **Unknowns are never invented:** blank or non-numeric quantities are skipped and reported; costs unknown → ₹0 with `extra.costUnknown = "true"` (correct via stock correction; until corrected, the ₹5,000 audit-photo rule cannot apply to those items); campuses without confirmed identity are created under the sheet name with the SSO college mapping pending; only formatting differences are normalised — product equivalences apply only from the private decisions file.
- **Safety:** one transaction (all or nothing); refuses no/many active Central Managers, any demonstration accounts (`@example.org`), an already-imported workbook (batch = SHA-256 prefix), existing lab names.
- **Mock data:** the deployment demonstration seed (`db:seed:demo`) is removed; `seed`, `seed-photos` and `dev-cm` stay for local development and tests only (they refuse production). Fictional fixtures remain only inside automated tests. `REPLIT_SETUP.md` now describes the real-data path.

## D-032 — Development-only fresh initialisation; Replit import handoff
- Status: **Directed by the product owner 2026-12-04** (remove the fictional data from the Replit development database; prefer a fresh initialisation over bypassing history protections; back up first; no real records deleted; no production changes).
- `npm run db:reset-dev`: read-only `--check`; reset only with `ALLOW_DEV_RESET=1` and `--confirm <database name>`, never in a Replit deployment (`REPLIT_DEPLOYMENT`) or production. It refuses unless every staff account is a demonstration account (`@example.org`), every student is a demo SSO identity (`mock-sso-…`), and no item came from a real import. It writes a backup outside the repository (pg_dump custom format; JSON export fallback), then drops and recreates the empty `public` schema and the migration journal. `npm run db:migrate` then rebuilds all tables, constraints, triggers and grants. History protections are never bypassed row by row.
- Photo objects uploaded by the old demo seed to Replit App Storage are not deleted by the reset (no longer referenced; App Storage is write-once by design).
- The real data is imported inside Replit by Replit Agent from a private package uploaded outside the workspace (`docs/deployment/REAL_DATA_IMPORT.md`); `.gitignore` blocks `.xlsx`/package files from being staged.

## D-033 — Students sign in with email + password for now (product-owner override, 2026-12-07)
- **Override of CLAUDE.md §6** ("Students sign in through NxtWave SSO"): until SSO is ready, students sign in on the same `/sign-in` page and the same `signIn` service as staff, with their email and password. Role and lab still come only from the authenticated account; throttling, the single failure message, sessions and deactivation behave exactly as for staff.
- **Initial password:** `nxtwave` for every student account, with `must_change_password = true`, so the student chooses their own password at first sign-in (same flow as staff temporary passwords). The password policy is **minimum 8 characters** for everyone (was 12; Q-42 values updated). The initial password is exempt only because it is set by the operator, not chosen through the policy.
- **Schema (migration `0005_student_password_signin`):** dropped `users_students_have_no_password` and `users_students_have_sso_subject`. `sso_subject` stays nullable and unique; `users_staff_have_no_sso_subject` stays. Email is unique across all roles, so `findStaffByEmail` became `findByEmail`.
- **How student accounts get created is NOT decided.** The Central Manager does not add students. The only creators today are the development seed (`nxtwave` password, `student.<lab>.<n>@example.org` emails) and the parked SSO adapter. See Q-48.
- **SSO parked, not deleted:** `src/server/auth/sso/` is kept unchanged for later; it is not reachable over HTTP.
