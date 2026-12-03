# Replit Deployment

**Status (2026-12-02):** prepared, **not deployed**. Nothing here has been run on Replit yet: this session has no Replit access. Steps marked **(verify on Replit)** depend on Replit behaviour that is documented by Replit but not yet confirmed for this project.

**Authorization:** publish only with the product owner's explicit authorization (CLAUDE.md §10). The same applies to importing into a shared Replit account and to running migrations on the production database.

## 1. What Replit provides and what this app uses
| Need | Replit feature | This project |
|---|---|---|
| Runtime | Nix modules | `.replit`: `nodejs-22`, `postgresql-16` (client tools such as `psql` and `pg_dump`) |
| Web server | Autoscale deployment | `next start -H 0.0.0.0`, on `$PORT` (default 3000), mapped to external port 80 |
| Database | Replit PostgreSQL: a separate **development** database (workspace) and **production** database (published app) | Each gets its own `DATABASE_URL`, injected by Replit |
| Photos | **App Storage** (object storage backed by Google Cloud Storage) | `PHOTO_STORAGE_DRIVER=replit` (D-028), keys under `photos/` |
| Secrets | Replit Secrets: workspace and deployment | Every variable in `.env.example` that has a real value |
| Logs | Deployment logs | JSON lines from the app; no personal data, and no SQL parameters (security audit S7) |

**The local filesystem is never used for photos in production.** Replit says the project file system is reset when a published app restarts. The app refuses `PHOTO_STORAGE_DRIVER=local` in production.

## 2. Important Replit behaviour this setup works around
1. **Publish changes the production database schema itself.** For a Replit-managed database, Publish compares the development and production databases and applies the difference.
   - It copies tables, columns, indexes, constraints, views, enums and sequences.
   - It **does not copy functions, triggers or grants**, and it only compares the `public` schema. Sources: [Replit: How Publish updates your production database](https://docs.replit.com/features/data-and-storage/publish-database-changes); [Replit: Development and production databases](https://docs.replit.com/cloud-services/storage-and-databases/production-databases).
   - This project's protections are triggers and functions: append-only history and photos, no deletes, and quantity conservation (`db/migrations/0001_integrity.sql`).
   - **If Publish created the production tables, those protections would be missing.**
   - **Rule (D-028):** apply this project's own migrations to the production database **before** every Publish (§5). Production then already matches development, so Publish has nothing to add.
   - Drizzle keeps its migration journal in the `drizzle` schema, which Publish doesn't compare.
2. **The build command must never change the database.** Replit says so, and `.replit` follows it: build = `npm ci --include=dev && npm run build`. This replaces the earlier plan in D-020 of migrating inside the build.
3. **App Storage has no versioning and no retention lock.** The app never overwrites or deletes photos, but whoever owns the Replit App can delete objects. Backups are covered in `BACKUP_AND_RECOVERY.md`.

## 3. Import from GitHub
1. In Replit choose **Create App → Import from GitHub** and connect the GitHub account that can read `niatphysicalai/lab_inventory_portal`. Private repositories need that connection.
2. Replit reads `.replit` (Node 22, PostgreSQL 16 tools, Run = `npm run dev`).
3. In the Shell, run `npm ci`.

## 4. Workspace setup (development database)
1. **Database tool:** create the PostgreSQL database. Replit adds `DATABASE_URL` for the workspace.
2. **App Storage tool:** create a bucket. Replit links it to the App as the default bucket. **(verify on Replit)** whether a `[objectStorage]` entry is added to `.replit`. If it is, commit it, since it holds an id and not a secret.
3. **Secrets (workspace):**
   | Name | Value |
   |---|---|
   | `APP_ORIGIN` | The workspace preview's `https://…replit.dev` address |
   | `PHOTO_STORAGE_DRIVER` | `replit` |
   | `TRUSTED_PROXY_HOPS` | `0` until Replit's proxy behaviour is confirmed (§8) |
   | `APP_TIMEZONE` | `Asia/Kolkata` |
4. **First time only: don't migrate the development database yet.** Do §5 "first publish" first. Publish copies whatever tables the development database has into production, without their triggers. An empty development database means Publish creates nothing, and our migrations then build production completely. After §5, in the Shell:
   ```bash
   npm run db:migrate                      # development database: tables + triggers + grants
   npm run bootstrap:cm -- --email <cm email> --name "<CM name>"   # prints a one-time password once
   npm run dev                             # or press Run
   ```
   For a demo with fictional data instead of a real CM, run `ALLOW_DEV_SEED=1 npm run db:seed` on an **empty** development database. Never run it on production.

## 5. First publish (and every publish that adds a migration)
**Prerequisites:** product-owner authorization, and the release checklist is complete.

1. **Production database (first time).** Replit creates the production database on the first publish. **(verify on Replit)** whether it can be created earlier from the Database tool. On the first time:
   - complete step 4 (secrets);
   - publish once **while the development database is still empty** (§4 step 4). Publish then copies no tables;
   - don't give anyone the address yet;
   - continue with step 2 against the new, empty production database.

   **If tables were already created by Publish** (step 3 shows tables but no protection triggers), stop. That production database must be recreated empty before real use. Removing it starts Replit's 7-day soft delete. This is safe only before any real data exists, and it needs product-owner approval.
2. **Apply this project's migrations to production** from the Shell. Paste the production connection string from the Settings tab for this one command; don't save it as a workspace Secret.
   ```bash
   MIGRATION_DATABASE_URL='<production connection string>' npm run db:migrate
   ```
   The command prints the target host and database before changing anything. Check that it's the production host. Migrations are forward-only and idempotent.
3. **Check that the protections exist in production.** Open Database tool → Production → SQL console:
   ```sql
   select count(*) from pg_trigger where tgname like '%append_only%' or tgname like '%no_delete%' or tgname like '%no_truncate%';
   select count(*) from drizzle.__drizzle_migrations;
   ```
   The first count must be greater than 0; compare it with the development database. The second must equal the number of files in `db/migrations/*.sql`.
4. **Deployment secrets** (Publishing → Secrets). `DATABASE_URL` is injected by Replit for production.
   | Name | Value |
   |---|---|
   | `NODE_ENV` | `production` |
   | `APP_ORIGIN` | `https://<deployment domain>`; the app refuses http in production |
   | `PHOTO_STORAGE_DRIVER` | `replit` |
   | `TRUSTED_PROXY_HOPS` | `0` (§8) |
   | `SESSION_IDLE_HOURS` / `SESSION_ABSOLUTE_DAYS` | `12` / `7` |
   | `MAX_PHOTO_BYTES` / `MAX_IMPORT_BYTES` | `10485760` / `5242880` |
   | `APP_TIMEZONE` | `Asia/Kolkata` |

   Never set `ALLOW_DEV_SEED`, `MIGRATION_DATABASE_URL` or `DEV_CM_PASSWORD` on the deployment.
5. **Publish** (Autoscale). Build: `npm ci --include=dev && npm run build`. Run: `npm run start`.
   - Replit shows the schema changes Publish wants to apply. **The list should be empty** because step 2 already applied them.
   - If it isn't empty, **cancel**: development and production differ. Migrate whichever side is behind with `npm run db:migrate`, then try again.
   - Publish can't undo an approved schema change.
6. **First Central Manager** on production, once only, from the Shell:
   ```bash
   DATABASE_URL='<production connection string>' npm run bootstrap:cm -- --email <cm email> --name "<CM name>"
   ```
   Pass the one-time password to the Central Manager privately. They must change it at first sign-in.
7. Run the post-deploy checks in `RELEASE_CHECKLIST.md` §4.

## 6. Later releases
- **Code only:** push to GitHub, then in the Replit Shell run `git pull` and `npm ci`, then Publish.
- **With a migration:**
  1. Back up first (`BACKUP_AND_RECOVERY.md` §2).
  2. Migrate **production** (§5 steps 2–3).
  3. Migrate **development** (`npm run db:migrate`).
  4. Publish. The schema-change list must be empty.

  Never let the development database get ahead of production at Publish time.
- **Rollback:** see `BACKUP_AND_RECOVERY.md` §5.

## 7. Restricted database login on Replit (TD-05, not yet confirmed)
Locally, the app connects as `lab_portal_app`, which **cannot** edit history even if the app has a bug or is compromised. On Replit, the published app receives Replit's production `DATABASE_URL`, which is the database owner.
- **Today:** the triggers still refuse every UPDATE, DELETE and TRUNCATE on history, photos and problems. But an owner login can disable a trigger, so the protection is weaker than locally.
- **To verify on Replit:**
  - Can you run `CREATE ROLE lab_portal_app LOGIN PASSWORD '…'` on the production database?
  - Can a deployment secret `DATABASE_URL` override the injected one, so the app connects as that role? (Replit's docs say roles migrate with Publish but role passwords don't.)
- **If both work:** create the role, re-run `npm run db:migrate` (it applies the grants automatically) and set the deployment's `DATABASE_URL` to the role's connection string.
- **If not:** record it in `docs/DECISIONS.md` as an accepted limit.

## 8. Values still to confirm on Replit
| Item | Why | How to confirm |
|---|---|---|
| `TRUSTED_PROXY_HOPS` | The per-IP sign-in limit needs the real client IP | Temporarily log `x-forwarded-for` on a test deployment, and set the count of proxy entries Replit appends. Until then `0` (per-email limit only) |
| Build-time `NODE_ENV` | `npm ci` would skip build tools under production | Already handled with `--include=dev` |
| Deployment domain | `APP_ORIGIN` must match exactly | Publishing pane |
| Default bucket id in `.replit` | Photo driver needs a bucket | App Storage tool |
| Production PITR window and scheduled backups | Backup requirement (PRD §11) | Database tool → Production → backups (`BACKUP_AND_RECOVERY.md`) |
