# System Architecture

Status: **Accepted 2026-12-01** (ADRs D-006 – D-021 in `docs/DECISIONS.md`).
Inputs: `CLAUDE.md`, the PRD, `docs/product/*` (product analysis phase).
Companion docs: `TECH_STACK.md`, `FOLDER_STRUCTURE.md`, `DATA_MODEL.md`, `API_CONTRACTS.md`, `AUTHENTICATION.md`, `DEPLOYMENT_ARCHITECTURE.md`, `AGENT_FILE_OWNERSHIP.md`.

## 1. Architectural style — modular monolith (D-006)
One Next.js application, one deployable, one PostgreSQL database, one object-storage bucket.

**Why not a separate backend or microservices:** none of the PRD requirements calls for one. The scale is about 40 labs and one CM, with no live updates (§2) and no external consumers. The hardest requirements are **transactional**: one holder and one status, first action wins, an append-only history line in the same commit (§4, §10, §11). A single process with a single database transaction per command is the simplest way to guarantee them. A separate service would add network hops, distributed consistency problems and a second Replit deployment, and buy nothing in return.

**Modularity inside the monolith:** code is split by **layer** (below) and, inside the domain, services and repositories, by **module**: `access` (auth, users, labs), `inventory` (items, allocations, history, photos), `movement` (shipments, transfers, hand-backs), `borrowing` (student requests), `audit` (audits, checklist, day-end), `overview` (home, problems, alerts). A module may call another module **only through its application service**, never through its repository.

## 2. Layers and dependency rule
```
 Browser
   │  (HTTPS, cookie session)
 ┌─▼──────────────────────────────────────────────────────────────┐
 │ Route-level pages  src/app/(roles)/**/page.tsx  (Server Components)│──┐
 │ Client interactions src/components/**, src/client/** ("use client")│  │ fetch /api/v1
 │ API handlers        src/app/api/v1/**/route.ts                     │◄─┘
 └──────┬─────────────────────────────┬─────────────────────────────┘
        │ getAuthContext()            │ parse with src/contracts (Zod)
 ┌──────▼──────────┐          ┌───────▼────────────────────────────┐
 │ Authentication  │          │ Application services                │
 │ src/server/auth │─────────►│ src/server/services/<module>        │
 └─────────────────┘ AuthCtx  │  • authorize (src/server/authz)     │
                              │  • open transaction                  │
                              │  • call domain rules (pure)          │
                              │  • call repositories                 │
                              │  • write history + alerts            │
                              └──┬───────────────┬───────────────┬──┘
                    ┌────────────▼───┐   ┌───────▼───────┐  ┌────▼──────────┐
                    │ Domain (pure)  │   │ Repositories  │  │ File storage  │
                    │ src/domain     │   │ src/server/   │  │ src/server/   │
                    │ no I/O         │   │ repositories  │  │ storage       │
                    └────────────────┘   └───────┬───────┘  └────┬──────────┘
                                         ┌───────▼───────┐  ┌────▼──────────┐
                                         │ PostgreSQL    │  │ Object storage│
                                         └───────────────┘  └───────────────┘
```

| Layer | Location | May depend on | Must not |
|---|---|---|---|
| UI components | `src/components/**` | `src/contracts` types, `src/client` | Import anything from `src/server` or `src/domain` |
| Route-level pages | `src/app/(roles)/**` | `src/server/services` (server-side reads, **always with an AuthContext**), components | Query repositories or the DB directly |
| Client-side interactions | `src/client/**` | `src/contracts` | Hold any authorization logic beyond hiding UI |
| API handlers | `src/app/api/v1/**/route.ts` | `src/server/http`, `src/server/services`, `src/contracts` | Contain business rules; touch repositories |
| Authentication | `src/server/auth/**` | repositories (sessions, users) | Make authorization decisions |
| Authorization | `src/server/authz/**` | `src/contracts` (roles, permissions) | Read request bodies for role or lab |
| Application services | `src/server/services/**` | domain, repositories, authz, storage | Know about HTTP |
| Domain logic | `src/domain/**` | `src/contracts` (enums only) | Perform any I/O, call Date.now() implicitly (time is passed in) |
| Repositories | `src/server/repositories/**` | `src/server/db` | Contain business rules |
| Database | `src/server/db/**`, `db/migrations/**` | — | — |
| File storage | `src/server/storage/**` | — | Expose delete or overwrite |
| Tests | `tests/**` | anything | Ship in the production bundle |

These boundaries are enforced with ESLint `no-restricted-imports` rules (set up during initialization) and the `server-only` package on every `src/server/**` entry point.

## 3. Request lifecycle — a mutation
1. The client component calls `POST /api/v1/...` with JSON validated against the shared Zod schema, an `Idempotency-Key` header, and `expectedVersion` for each row it intends to change.
2. The route handler wrapper (`src/server/http/handler.ts`) does, in order:
   - resolve the session → `AuthContext`, or respond 401
   - check the Origin header (CSRF)
   - parse the body with the contract schema → 422 on failure
   - look up the idempotency key → replay the stored response if found
   - call the service.
3. The service:
   - `authorize(ctx, permission, scope)` → 403/404
   - `db.transaction()`
   - lock the target rows `SELECT … FOR UPDATE`, ordered by id
   - compare versions → 409 `ITEM_CHANGED`
   - `domain.transition(...)` (pure) → 409 `TRANSITION_NOT_ALLOWED`
   - repository writes (allocation updates, version += 1)
   - insert history lines
   - insert alerts
   - commit.
4. The handler maps the result or error to the response envelope and stores the idempotency record.

Reads follow the same path without the transaction and locks. Server Components call the same service read functions directly, passing `await getAuthContext()`, so **authorization runs the same way for pages and the API**.

## 4. Consistency model
- **One command = one database transaction.** It covers the status change, the responsibility change, history, problem records and alerts (D-012).
- **Concurrency:** every mutable aggregate row has a `version` integer. Clients send the version they saw; services lock and compare. This satisfies "first action wins; the second sees the item has changed" (§10 p.17).
- **Idempotency:** an `Idempotency-Key` is required on all non-GET mutations and stored for 24 h per user (D-013). Double-clicks and retries never double-apply.
- **Immutability:** the history, photo and audit-line tables are append-only, enforced three ways: (1) no repository method to update or delete them, (2) PostgreSQL `BEFORE UPDATE OR DELETE` triggers that raise an exception, (3) where the managed DB allows it, the app role gets only `INSERT, SELECT` (D-011).
- **Photos:** stored in object storage **before** the DB transaction that references them. An unreferenced photo is harmless (kept, never deleted). A DB row never points at a missing object.

## 5. Inventory state machine
A single declarative transition table in `src/domain/inventory/transitions.ts` encodes `STATE_TRANSITIONS.md` T-01 – T-13 (actor role, from status, action, to status, responsibility rule, evidence rule). All services call `applyTransition()`; nothing else writes `allocations.status`.
**Undefined product rules aren't encoded.** There's no transition out of `Flagged` (Q-02), no cancel or recall (Q-35), no status change on an audit Missing or a bad return (Q-03). Adding them later means adding rows to the table, not refactoring.

## 6. Tracking unit — allocations (D-010)
PRD "items" carry a quantity and quantities split (FR-08, FR-09, FR-12). Each **item** (catalogue entry: name, unit cost, serial or tag) owns one or more **allocations**. An allocation is a quantity of that item with exactly **one status, one holder, one lab context**. Splitting creates a new allocation; history references allocations. A serialised item is an item with total quantity 1.
This is a technical representation that enforces the "one status, one holder" invariant. **It doesn't decide Q-04's product questions** (e.g. whether split quantities are shown merged on screen); those affect only read queries.

## 7. Authorization model (D-014)
- **Role** comes from `users.role` and **lab scope** from assignments in the database, both loaded with the session, never from input.
- **Permissions** are named strings (`API_CONTRACTS.md` §3). Each role maps to a fixed set. Services call `authorize(ctx, 'stock.ship', { labId })`.
- **Scope rules:** CM sees all labs. LA sees the lab where `labs.lab_associate_id = user`. Instructor sees labs where `labs.instructor_id = user`. Student sees the lab whose `college_key` matches theirs, if Active.
- An out-of-scope resource returns **404**, not 403, so other labs' data can't be probed.
- The Next.js middleware (`proxy`) layer only redirects unauthenticated page requests. **It isn't a security boundary.**

## 8. Cross-role contract strategy (CM-first, D-002)
All transitions (including LA, Instructor and Student ones) are implemented in the **domain and service layers** during Milestone 2 so the CM flows are complete and testable. **Their API routes and screens for non-CM roles aren't built** until their milestone. In tests, `tests/fixtures/actors.ts` calls services directly with real LA, Instructor and Student `AuthContext`s made from seeded test users. There's no role-switching UI and no bypass flag in production code. Fixture code lives only under `tests/`.

## 9. Non-functional
| Requirement | Approach |
|---|---|
| Speed at ~40 labs (§11) | Indexed queries (lab_id, status, item name trigram for search); page-based lists with max page size 100; server-rendered pages |
| Backups (§11) | Managed Postgres point-in-time restore, plus a scheduled logical dump to object storage; storage objects are write-once (see `DEPLOYMENT_ARCHITECTURE.md`; TD-04) |
| Plain language (§7) | All user-facing error messages are produced in `src/server/http/errors.ts` from error codes; UI copy lives in `src/components/copy/` |
| Desktop only | Min-width layout; no responsive phone breakpoints required |
| No live updates | No websockets or polling; data loads per request |
| Observability | Structured JSON logs with `requestId`; no PII in logs (student names excluded) |

## 10. Unresolved technical decisions
| ID | Decision | Blocking? | Resolve by |
|---|---|---|---|
| TD-01 | NxtWave SSO protocol and adapter implementation (Q-11). Only the interface is defined now. | Student module | NxtWave spec |
| TD-02 | ~~TypeScript 7.0 vs 6.0.x~~ **Resolved: 6.0.3** (7.0 lacks the compiler API that typescript-eslint and Next need) | — | Done |
| TD-03 | Production photo driver: Replit Object Storage vs S3-compatible (R2). **Deferred by the product owner; must be decided before the first deployment.** Dev and test use the local driver. | **First deployment** | Product owner + Replit check |
| TD-04 | Backup mechanism and schedule (Q-13) | M2.6 | Product owner |
| TD-05 | Whether the managed Replit Postgres allows a separate restricted app role (privilege-based immutability) | NB (triggers suffice) | Replit check |
| TD-06 | Spreadsheet formats (Q-23): `.xlsx` and `.csv` supported by the default parser choice | M2.2 | Product owner |
| TD-07 | First CM account bootstrap mechanism (Q-18). Proposed operator CLI `npm run bootstrap:cm`, pending approval | M2.1 | Product owner |
| TD-08 | Transfer-request and problem state names (Q-31, Q-40) | M2.3/M2.5 | Product owner |
| TD-10 | Move from ESLint 9.39.5 (EOL) to ESLint 10 once `eslint-config-next`'s bundled plugins support it | NB | Dependency watch |
| TD-11 | Local Node version: dev machine has Node 25.7; Vitest 5 supports 22.12+/24/26+. Recommend Node 24 LTS locally | NB | Developer setup |
| TD-09 | Timezone handling: all timestamps stored as UTC `timestamptz`; "day" for day-end and checklist computed in `Asia/Kolkata` (needs Q-09/Q-10 confirmation) | M2.4 | Product owner |
