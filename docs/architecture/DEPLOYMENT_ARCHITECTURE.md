# Deployment Architecture

Status: **Accepted 2026-12-01** (D-017, D-020). Production photo driver: **deferred, must be decided before first deployment (TD-03).** **Nothing is deployed without explicit product-owner authorization.**

## 1. Flow
```
Local (VS Code + Claude Code) ──git push (authorized)──► GitHub (canonical) ──Import / pull──► Replit workspace ──Deploy (authorized)──► Replit Deployment
                                                                                   │                              │
                                                                       dev Postgres + dev bucket      production Postgres + production bucket
```
- **Local:** Node ≥ 20.9 (Node 22 LTS recommended; the dev machine currently has Node 25.7, which is compatible), local PostgreSQL 16+ (installed, or Docker) **or** PGlite for tests only, and the local-disk photo adapter.
- **GitHub:** source of truth. `.env*` is git-ignored, and only `.env.example` is committed. CI (GitHub Actions, added at initialization) runs lint, typecheck, unit/integration tests and build on every push.
- **Replit:** imports the GitHub repo. `.replit` and `replit.nix` (or the Replit `modules` setting) configure Node 22 and PostgreSQL.

## 2. Persistence across restarts and redeployments
| Data | Where | Survives restart or redeploy? | Notes |
|---|---|---|---|
| Relational data | Replit-managed PostgreSQL (`DATABASE_URL`) | **Yes.** Lives outside the app container. | Separate development and production databases. Verify the production DB setup and backup/PITR options on the account (TD-04, TD-05). |
| Photos | Replit Object Storage bucket (`@replit/object-storage`), or an S3-compatible bucket if TD-03 decides | **Yes** | **The app's local filesystem is NOT used in production.** Replit deployment filesystems are ephemeral and not shared between autoscale instances. Writing photos to disk would lose evidence, which breaks "photos kept with no end date" (FR-20). |
| Sessions, throttling, idempotency | PostgreSQL | Yes | No in-memory state, so it's autoscale-safe |
| Uploaded stock files | Not stored. Parsed in memory, then discarded. | n/a | Only resulting rows are persisted |
| Logs | Replit deployment logs | Retained per Replit | No PII |

At startup the app **fails fast** if `PHOTO_STORAGE_DRIVER=local` while `NODE_ENV=production`.

## 3. Environment variables (`.env.example`, validated by `src/server/config/env.ts` with Zod at boot)
| Variable | Required | Example / notes |
|---|---|---|
| `NODE_ENV` | yes | `development` / `production` / `test` |
| `DATABASE_URL` | yes | Provided by Replit Postgres. Locally: `postgres://user:pass@localhost:5432/lab_portal` |
| `TEST_DATABASE_URL` | tests only | Real Postgres for concurrency tests |
| `APP_ORIGIN` | yes | `https://<deployment-domain>`. Used for CSRF Origin checks. |
| `SESSION_IDLE_HOURS` | no | default `12` |
| `SESSION_ABSOLUTE_DAYS` | no | default `7` |
| `PHOTO_STORAGE_DRIVER` | yes | `replit` (prod) · `local` (dev/test only) · `s3` (if TD-03) |
| `REPLIT_OBJECT_STORAGE_BUCKET_ID` | when driver=replit | Bucket id (Replit injects credentials) |
| `LOCAL_PHOTO_DIR` | when driver=local | e.g. `./storage/photos` (git-ignored) |
| `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_REGION` | when driver=s3 | Replit Secrets only |
| `MAX_PHOTO_BYTES` | no | default `10485760` |
| `MAX_IMPORT_BYTES` | no | default `5242880` |
| `APP_TIMEZONE` | no | default `Asia/Kolkata` (TD-09) |
| `SSO_*` | later | Defined when TD-01 is resolved |
No secret has a default value. Secrets are set in Replit **Secrets** (Workspace and Deployment), never in `.replit`.

## 4. Commands (`package.json` scripts, created at initialization)
| Script | Command | Use |
|---|---|---|
| `dev` | `next dev` | Local and Replit workspace |
| `build` | `next build` | CI and deploy |
| `start` | `next start` | Deployment run command. Next reads the `PORT` env var that Replit provides; defaults to 3000 |
| `lint` | `eslint .` | CI |
| `format` / `format:check` | `prettier --write .` / `prettier --check .` | — |
| `typecheck` | `tsc --noEmit` | CI |
| `test` | `vitest run --project unit` | Unit + integration (PGlite) |
| `test:db` | `vitest run --project db` | Real-Postgres concurrency tests |
| `test:e2e` | `playwright test` | E2E |
| `db:generate` | `drizzle-kit generate` | Create a migration from schema changes |
| `db:migrate` | `tsx src/server/db/migrate.ts` | Apply committed SQL migrations (idempotent) |
| `verify` | format:check + lint + typecheck + test + build | Run before every handoff |
| `bootstrap:cm` | `tsx scripts/bootstrap-cm.ts` | **HOLD (Q-18)**; not created |

> **Superseded in part by D-028 (2026-12-02):** photos use Replit App Storage; migrations run before Publish, not in the build. The current procedure is in `docs/deployment/REPLIT_DEPLOYMENT.md`.

**Replit deployment configuration (original proposal; see D-028):**
- Build: `npm ci && npm run db:migrate && npm run build`
- Run: `npm run start`
- Type: **Autoscale**. The app is stateless, so it's suitable. Consider a Reserved VM if cold starts matter to Lab Associates (cost trade-off).

Migrations are forward-only, and each one is reviewed by the database-engineer and security-engineer before merge. A failed migration fails the build, so the old deployment keeps running.

## 5. Backups (§11 p.18) — TD-04 / Q-13
- **Database:** the managed Postgres provider's point-in-time restore (confirm the retention on the Replit plan), **plus** a scheduled logical dump (`pg_dump`) written to a separate backups prefix or bucket. The schedule mechanism (Replit Scheduled Deployment or GitHub Actions) is decided with Q-13.
- **Photos:** write-once keys, never deleted by the app. If Replit Object Storage lacks versioning or replication guarantees that meet the requirement, switch the driver to an S3-compatible bucket with versioning and object lock (TD-03).
- A restore drill is part of M2.6 deployment readiness.

## 6. Replit compatibility rules for all agents
- No native dependencies without prebuilt Linux x64 binaries (`@node-rs/argon2` has them).
- No reliance on local disk or in-process memory for anything persistent.
- Read `PORT` from the environment. Don't bind a fixed port in production.
- Keep `npm ci` reproducible: `package-lock.json` is committed and engines are pinned.
