# Lab Portal

This is a migration of the imported NxtWave Robotics Lab Inventory and Operations Portal, not a redesign.
Preserve the original screens, routes, labels, roles, authorization rules, and operational workflows.

## Workspace and operation

- `artifacts/lab-portal`: Vite + React frontend, served at `/`.
- `artifacts/api-server`: Express service, served at `/api`.
- `lib/db`: imported contracts, domain rules, schema, repositories, services, and API handlers.
- `.migration-backup`: original imported application, retained for reference and excluded from publishing.

Use the existing artifact-managed workflows, not a root-level development server.

## Database and storage

The development database was initially empty. Porting source does not import records from an external
Vercel database. No sample labs, people, stock, or shipments are seeded automatically.

Migrations are app-owned (`REPLIT_DATABASE_MIGRATIONS=app`). Keep this setting: the imported migrations
contain cross-row integrity and append-only triggers that must also exist in production.
The API applies committed migrations under an advisory lock before listening.
Do not replace this with `drizzle-kit push` or Publish-managed schema changes.

Photos use private App Storage. The original photo endpoints enforce authentication and permissions.
Only bytes live in App Storage; evidence metadata remains in PostgreSQL.

Set `APP_ORIGIN` explicitly if necessary. Otherwise the server uses the platform-supplied domain at runtime,
so development origins are not built into production code. Never trust the incoming Host header for CSRF.

## First account

The original first-Central-Manager bootstrap flow is preserved:

```sh
pnpm --filter @workspace/db run bootstrap:cm --email <email> --name "<name>"
```

It generates a temporary password, which must be changed at first sign-in.
Run it only with the intended database environment; development accounts are not copied to production.
The migration verification account was deactivated after testing. There is no active default login.

## Checks

```sh
pnpm --filter @workspace/db test
pnpm run typecheck
pnpm --filter @workspace/api-spec run codegen
```

The original unit, integration, and security suites are retained, with additional page-data transport checks.
Database concurrency tests are opt-in and require their own test database; never target application data.

For browser verification on a development database with no active Central Manager:

```sh
pnpm --filter @workspace/db exec tsx src/browser-test-account.ts
node artifacts/lab-portal/verify-migration.mjs
pnpm --filter @workspace/db exec tsx src/browser-test-account.ts --cleanup
```

The browser script uses system Chromium, keeps screenshots in ignored `generated-artifacts/`, and never
adds inventory. Short-lived test credentials are written only to ignored `.data/`.
