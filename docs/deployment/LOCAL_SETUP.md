# Local Setup (VS Code + Claude Code)

## 1. Requirements
| Tool | Version | Notes |
|---|---|---|
| Node.js | 22 LTS recommended (≥ 20.9 required) | Same major version as Replit (`nodejs-22`) and CI |
| npm | Comes with Node | Use `npm ci`, never `npm install`, unless you're changing dependencies |
| PostgreSQL | 16 or newer | Docker is easiest (below). Tests don't need it: they use PGlite |
| Git | Any recent | |
| Microsoft Edge | Any | Browser scripts in `tests/e2e` and `tests/perf` |

## 2. First run
```bash
git clone https://github.com/niatphysicalai/lab_inventory_portal.git
cd lab_inventory_portal
npm ci
cp .env.example .env.local          # then edit .env.local (never commit it)
```

### Database (Docker)
```bash
docker run --name lab-portal-pg -e POSTGRES_PASSWORD=<choose one> -p 5432:5432 -d postgres:17
docker exec lab-portal-pg psql -U postgres -c "CREATE DATABASE lab_portal"
# Restricted application login (recommended, matches the security design):
docker exec lab-portal-pg psql -U postgres -c "CREATE ROLE lab_portal_app LOGIN PASSWORD '<choose another>'"
```

In `.env.local`:
```
MIGRATION_DATABASE_URL=postgres://postgres:<password>@localhost:5432/lab_portal
DATABASE_URL=postgres://lab_portal_app:<password>@localhost:5432/lab_portal
APP_ORIGIN=http://localhost:3000
PHOTO_STORAGE_DRIVER=local
LOCAL_PHOTO_DIR=./storage/photos
```

### Schema, data and server
Next.js loads `.env.local` by itself. The command-line scripts don't, so pass it with `--env-file`:
```bash
npx tsx --env-file=.env.local src/server/db/migrate.ts                 # tables, triggers, grants
ALLOW_DEV_SEED=1 npx tsx --env-file=.env.local src/server/db/seed/cli.ts seed   # 40 fictional labs (empty DB only)
npm run dev                                                             # http://localhost:3000
```
- **Seed sign-in:** the seed creates the fictional Central Manager `anjali.menon@example.org`. Set `DEV_CM_PASSWORD` in `.env.local` before seeding to choose its password. Otherwise a random one is printed once.
- **Without the seed:** for an empty database with a real CM, run `npx tsx --env-file=.env.local src/server/auth/bootstrap-cli.ts --email you@example.org --name "Your Name"`.

## 3. Everyday commands
| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run verify` | Format check, lint, typecheck, all PGlite tests, production build. **Run before every handoff** |
| `npm run typecheck` | Generates Next.js route types (`next typegen`), then `tsc --noEmit` |
| `npm test` | Unit, integration and security tests (PGlite, no server needed) |
| `npm run test:db` | Real-PostgreSQL concurrency and restricted-role tests. Needs `TEST_DATABASE_URL` pointing to a database whose name contains `test`, e.g. `TEST_DATABASE_URL=postgres://postgres:<pw>@localhost:5432/lab_portal_test` |
| `npm run build` then `npm run start` | Production build and server. `start` refuses local photo storage, which is why production can only run where App Storage exists |

## 4. Folders that must stay out of Git
`.env.local` · `node_modules/` · `.next/` · `storage/` (local photos) · `*.dump` (database backups) · `coverage/`, `test-results/`, `playwright-report/`. All are in `.gitignore`. Check with `git status` before every commit.
