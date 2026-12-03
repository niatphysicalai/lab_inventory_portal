# NxtWave Robotics Lab Inventory Portal

A web portal for about 40 NxtWave campus robotics labs. It shows where every lab item is, its status and who is responsible for it. It runs in a desktop browser only.

**Status:** the Central Manager module is built and awaiting product-owner review. It is **not released**: see [docs/deployment/RELEASE_CHECKLIST.md](docs/deployment/RELEASE_CHECKLIST.md). The Lab Associate, Instructor and Student screens come later; the shared rules they need are already in place.

## Stack

Next.js 16 (App Router, TypeScript, Tailwind CSS 4) · PostgreSQL 16+ with Drizzle ORM · staff sign-in with email and password (Argon2id, database sessions) · Zod · Vitest, PGlite and Playwright · hosted on Replit (Autoscale, Replit PostgreSQL, Replit App Storage for photos).

## Quick start

```bash
npm ci
cp .env.example .env.local     # fill in; never commit
npx tsx --env-file=.env.local src/server/db/migrate.ts
npm run dev
```

Full steps, including a local PostgreSQL in Docker and fictional seed data, are in [docs/deployment/LOCAL_SETUP.md](docs/deployment/LOCAL_SETUP.md).

## Commands

| Command                           | Purpose                                                                          |
| --------------------------------- | -------------------------------------------------------------------------------- |
| `npm run dev`                     | Development server                                                               |
| `npm run verify`                  | Format check, lint, typecheck, tests, production build: run before every handoff |
| `npm test` / `npm run test:db`    | Tests on PGlite / on a real PostgreSQL                                           |
| `npm run build` / `npm run start` | Production build / server (`0.0.0.0`, `$PORT` or 3000)                           |
| `npm run db:migrate`              | Apply database migrations (tables, protection triggers, role grants)             |
| `npm run bootstrap:cm`            | Create the first Central Manager (one-time password)                             |

## Documentation

| Topic                                         | Where                                                                                |
| --------------------------------------------- | ------------------------------------------------------------------------------------ |
| Project rules for every contributor and agent | [CLAUDE.md](CLAUDE.md)                                                               |
| Requirements (authoritative)                  | `Lab Inventory Portal — PRD.pdf`, [docs/PROJECT_CONTEXT.md](docs/PROJECT_CONTEXT.md) |
| Architecture and decisions                    | [docs/architecture/](docs/architecture/), [docs/DECISIONS.md](docs/DECISIONS.md)     |
| API                                           | [docs/api/ENDPOINTS.md](docs/api/ENDPOINTS.md)                                       |
| Database and migrations                       | [docs/database/](docs/database/)                                                     |
| Testing                                       | [docs/testing/](docs/testing/)                                                       |
| Security and audits                           | [docs/audits/](docs/audits/)                                                         |
| GitHub workflow                               | [docs/deployment/GITHUB_WORKFLOW.md](docs/deployment/GITHUB_WORKFLOW.md)             |
| Replit deployment                             | [docs/deployment/REPLIT_DEPLOYMENT.md](docs/deployment/REPLIT_DEPLOYMENT.md)         |
| Backups and recovery                          | [docs/deployment/BACKUP_AND_RECOVERY.md](docs/deployment/BACKUP_AND_RECOVERY.md)     |
| Current phase and handoff                     | [docs/PHASE_STATUS.md](docs/PHASE_STATUS.md), [docs/HANDOFF.md](docs/HANDOFF.md)     |

## Security notes

- **Secrets:** they come only from the runtime environment: `.env.local` locally, Replit Secrets on Replit. Only `.env.example` is committed.
- **History and photos:** they can't be edited or deleted. Database triggers enforce this, and locally the restricted database login `lab_portal_app` does too.
- **Seed data:** all of it is fictional (`example.org`). Never commit real student records.
