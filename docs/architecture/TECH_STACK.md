# Technology Stack — evaluation and recommendation

Status: **Accepted 2026-12-01.** Foundation initialised and verified (see §Initialization results). Fixed by the product owner: Next.js, Tailwind CSS, Git/GitHub, Replit (D-001).
Versions are the latest on npm as of 2026-12-01 (checked with `npm view`). Exact versions get pinned in `package-lock.json` at initialization.
Criteria: **M** maintainability · **T** transactional consistency · **D** deployment complexity on Replit · **C** operational cost.

## Summary
| Concern | Choice | Version (2026-12-01) | ADR |
|---|---|---|---|
| Language | TypeScript, `strict` | **6.0.3** (TD-02 resolved; 7.0 has no classic compiler API) | D-007, D-021 |
| Framework | Next.js App Router | 16.4.x, React 19.3 | D-007 |
| Styling | Tailwind CSS | 4.3.x | D-001 |
| Backend | Modular monolith in Next.js (Route Handlers + services) | — | D-006, D-008 |
| Database | PostgreSQL (Replit-managed) | 16+ | D-009 |
| ORM / migrations | Drizzle ORM + drizzle-kit (SQL migrations), `pg` driver | 0.45.x / 0.31.x / 8.23.x | D-009 |
| Staff auth | Custom: Argon2id password hashing + DB-backed opaque sessions | `@node-rs/argon2` 2.2.x | D-015 |
| Sessions | HttpOnly cookie + hashed session token in Postgres | — | D-015 |
| Future SSO | Adapter interface; `openid-client` if OIDC, `jose` if signed-token handoff | 6.9.x / 6.2.x | D-016 (interface only) |
| API validation | Zod schemas shared by client and server | 4.6.x | D-008 |
| Photo storage | `PhotoStorage` interface; local disk only in dev and test; **production driver deferred** (Replit Object Storage or S3/R2), must be chosen before first deployment | — | D-017 (TD-03) |
| Spreadsheets | `read-excel-file` (.xlsx) + `papaparse` (.csv) behind a `StockFileParser` interface | 9.3.x / 5.7.x | D-018 |
| Unit / integration tests | Vitest; PGlite (in-process Postgres) for repository tests; real Postgres for concurrency tests | 5.1.x / 0.6.x | D-019 |
| E2E tests | Playwright | 1.65.x | D-019 |
| Lint / format | ESLint (flat config, `eslint-config-next`) + Prettier | **9.39.5** (TD-10) / 3.10.1 | D-019, D-021 |
| Package manager / runtime | npm; Node ≥ 20.9 (Next 16 engines), Node 22 LTS on Replit | — | D-020 |

## Evaluations

### TypeScript
TypeScript in `strict` mode with `noUncheckedIndexedAccess`. **TD-02:** TypeScript 7.0 (the native Go port) is `latest` on npm, but it's new and Next's build integration with it hasn't been checked here. Initialization will try 7.0.x and fall back to 6.0.3 (the last JS-based compiler) if `next build` or ESLint's TypeScript parser fails. The choice is recorded either way.

### Next.js App Router architecture
| Option | M | T | D | C | Verdict |
|---|---|---|---|---|---|
| **Server Components for reads + Route Handlers (`/api/v1`) for all mutations** | High: one explicit HTTP contract, testable | Service-level tx | Single app | Low | **Chosen** |
| Server Actions for mutations | Medium: implicit endpoints, harder to version, test and contract-check across agents | Same | Same | Low | Rejected as primary. They can be added later as thin wrappers over services if UX needs them. |
| Pages Router | Legacy | — | — | — | Rejected |
Reason: the brief needs **explicit API contracts** that independent agents can build against. Route Handlers give stable URLs, status codes and schemas, and can be tested without the UI.

### Backend implementation
| Option | Verdict |
|---|---|
| **Inside Next.js (Route Handlers → services → repositories)** | **Chosen.** One deployable on Replit, shared types, single-process transactions. |
| Separate Node API (NestJS, Fastify) | Rejected. Two deployables, CORS and auth duplication, no requirement for it. |
| Microservices | Rejected. Distributed transactions would break the "one holder, one status" guarantee for no gain. |

### Relational database
| Option | T | D | C | Verdict |
|---|---|---|---|---|
| **PostgreSQL (Replit-managed)** | Full ACID; `SELECT … FOR UPDATE`; CHECK, partial unique indexes, triggers for append-only tables; `timestamptz`; `pg_trgm` search | Built into Replit (`DATABASE_URL` provided); persists across restarts and redeploys | Included in Replit plan usage | **Chosen** |
| SQLite (file) | Single-writer; fine locally | **Replit deployment filesystems aren't persistent**, so data would be lost on redeploy | — | Rejected |
| MySQL (external) | Good | Extra vendor | Extra cost | Rejected |

### ORM and migrations
| Option | M | T | D | Verdict |
|---|---|---|---|---|
| **Drizzle ORM + drizzle-kit** | SQL-like, fully typed, small | `.for('update')` row locks, explicit transactions; custom SQL migrations for triggers and CHECKs | Pure JS, no engine binary | **Chosen.** Risk: pre-1.0 API churn, mitigated by pinning versions and wrapping it in the repository layer. |
| Prisma | Very mature, great DX | No first-class `FOR UPDATE` (raw SQL needed); triggers and CHECKs via manual SQL anyway | Generated client step at build | Strong alternative; rejected because row locking and raw-SQL constraints are central here |
| Kysely + hand-written migrations | Precise | Excellent | Light | More boilerplate (schema types by hand or codegen); rejected |
Migrations are SQL files committed in `db/migrations/`, generated by drizzle-kit and hand-edited when triggers or constraints are needed. They're applied with `npm run db:migrate`.

### Staff authentication
| Option | Verdict |
|---|---|
| **Custom minimal auth: Argon2id (`@node-rs/argon2`, prebuilt binaries) + opaque DB sessions** | **Chosen.** The requirements are narrow: no self sign-up, CM-created accounts, immediate lockout on deactivation, no email. About 300 lines of audited code, following the well-known session-token pattern (random 32-byte token → SHA-256 stored). Full control over deactivation and role loading. |
| Better Auth (1.7.x) | Capable (Drizzle adapter, generic OIDC plugin for SSO). Rejected for now: its defaults assume self sign-up, email verification and password-reset emails, all out of scope and needing to be disabled; a larger attack surface. **Re-evaluate in TD-01** if NxtWave SSO is OIDC and the plugin fits. |
| Auth.js (NextAuth) Credentials | Rejected. Credentials provider is discouraged upstream; JWT sessions make immediate deactivation harder. |
| Lucia | Deprecated as a library (now a learning resource); its pattern is what we implement. |

### Session management
DB-backed opaque sessions, not JWTs, because FR-01 requires a deactivated account to lose access **immediately**. Deactivating a user deletes their session rows (sessions aren't history, so deleting them is allowed). Details are in `AUTHENTICATION.md`.

### Future NxtWave SSO
Only an interface (`SsoProvider` → `SsoIdentity`) and the student account model are defined. Library choice depends on the protocol (TD-01): `openid-client` for OIDC, `jose` for a signed-JWT handoff, a SAML library only if required. **No SSO details are finalised** (Q-11).

### API validation
**Zod 4** schemas in `src/contracts/**` are the single source of truth for request and response shapes, used by route handlers (parse), client forms (validate) and tests. Alternatives (Valibot, ArkType) are lighter but Zod has the widest ecosystem; bundle size doesn't matter for this desktop admin app.

### Photo storage
| Option | Persistence | D | C | Verdict |
|---|---|---|---|---|
| Local filesystem | **Not persistent on Replit deployments** (reset on redeploy or restart; autoscale instances don't share disk) | — | — | **Dev and test only** |
| **Replit Object Storage (App Storage, bucket-backed)** | Persistent, independent of deployments | Native SDK; credentials injected by Replit | Usage-based | **Chosen default** |
| External S3-compatible (Cloudflare R2, AWS S3) | Persistent; versioning and object-lock options | Extra account, secrets | Low (R2 has no egress fees) | Fallback if TD-03 finds Replit storage can't meet backup or retention needs |
| Postgres `bytea` | Persistent, transactional | Simple | Bloats DB and backups | Rejected |
Behind `PhotoStorage { put(key, bytes, contentType): Promise<void>; get(key): Promise<ReadableStream>; exists(key) }`. **No delete or overwrite method exists.** Keys are `photos/{yyyy}/{mm}/{uuid}`, never reused. Photos are served only through an authorized route (`GET /api/v1/photos/:id`), never through public URLs.

### Spreadsheet parsing
| Option | Verdict |
|---|---|
| **`read-excel-file` (.xlsx) + `papaparse` (.csv)** | **Chosen.** Both actively maintained (Nov 2026 releases), read-only and small. |
| SheetJS `xlsx` on npm | Rejected. The npm copy is stuck at 0.18.5 with known advisories; newer builds only on SheetJS's own CDN. |
| ExcelJS | Rejected. Last published Dec 2024. |
Parsing runs server-side only, with limits on file size (e.g. 5 MB) and rows (configurable). Parsed rows go through the same Zod row schema as the single "Add one item" form. Exact formats are pending Q-23 / TD-06.

### Testing
- **Vitest:** domain unit tests (state machine, rules) and service and repository integration tests.
- **PGlite** (in-process Postgres via WASM) for fast integration tests without Docker, using the same SQL migrations.
- **Real PostgreSQL** (`TEST_DATABASE_URL`) for concurrency and locking tests (PGlite is single-connection), run locally and in CI.
- **Playwright** for E2E browser tests on desktop Chromium.
- Coverage gate: domain ≥ 95 % lines; services ≥ 85 %.

### Replit deployment
See `DEPLOYMENT_ARCHITECTURE.md`. Summary: Autoscale (or Reserved VM) deployment of `next start`; managed Postgres; Object Storage for photos; secrets in Replit Secrets; migrations run in the deploy build step.

## Initialization results (2026-12-01)
- **Installed** (exact versions, `package-lock.json` committed later): next 16.4.6, react / react-dom 19.3.1, zod 4.6.7, drizzle-orm 0.45.4, pg 8.23.1, server-only; dev: typescript 6.0.3, tailwindcss + @tailwindcss/postcss 4.3.5, eslint 9.39.5, eslint-config-next 16.4.6, prettier 3.10.1, vitest 5.1.2, @playwright/test 1.65.1, @electric-sql/pglite 0.6.1, drizzle-kit 0.31.11, tsx 4.23.15, @types/*.
- **Deliberately not installed yet** (added by the owning agent in the phase that uses them, with orchestrator approval): `@node-rs/argon2` (integration-engineer, M2.1), `read-excel-file` and `papaparse` (integration-engineer, M2.2), the production photo-storage SDK (after TD-03), the SSO library (TD-01).
- **TD-02 evidence:** the `typescript@7.0.2` package exports only `lib/version.cjs` plus `unstable/*` entry points, with no classic compiler API. `typescript-eslint` (peer `typescript >=4.8.4 <6.1.0`) and Next's build type-check need that API, so 6.0.3 is used.
- **ESLint 9 vs 10 (TD-10):** `eslint-plugin-react`, `eslint-plugin-import` and `eslint-plugin-jsx-a11y` (bundled by `eslint-config-next` 16.4.6) declare peer `eslint ≤ 9`. npm marks ESLint 9.39.5 deprecated (end of life). Move to ESLint 10 when the Next plugin set supports it. Dev-only tool, so no runtime exposure.
- **Node engines:** Vitest 5.1.2 declares `node ^22.12 || ^24 || >=26`. The dev machine runs Node 25.7 (odd, non-LTS). Tests pass, but **Node 24 LTS or 22 LTS is recommended locally**. Replit and CI use Node 22.
- **Package type:** `"type": "module"` (ESM) so that config files load natively (no Vite CJS-loader deprecation warning).
