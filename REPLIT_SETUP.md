# NxtWave Robotics Lab Portal — Replit Setup & Deployment Guide

This step-by-step guide walks through importing, configuring, seeding, running, and publishing the **NxtWave Robotics Lab Inventory & Operations Portal** on a shared company **Replit** account.

> **Architecture preserved:** Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · PostgreSQL 16 (Drizzle ORM + SQL integrity triggers) · Replit App Storage (`@replit/object-storage`).

---

## Before You Start — Two Golden Rules

1. **Never put real passwords, connection strings, or API keys in Git, `.replit`, or `.env.example`.**
   This GitHub repository (`niatphysicalai/lab_inventory_portal`) is **public**. Always store secrets in Replit's **Secrets** tool (Workspace Secrets for development, Deployment Secrets for the published app).
2. **Never let Replit's "Publish" step create database tables for you.**
   Replit's Publish tool compares your Development and Production PostgreSQL schemas and copies tables/columns, **but it does NOT copy PostgreSQL functions, triggers, or grants**. This portal relies on database triggers (`db/migrations/0001_integrity.sql` and `0004_lab_manager.sql`) to protect append-only item history, photographic evidence, and inventory quantity conservation.
   - Always create tables with **`npm run db:migrate`**.
   - Before every **Publish**, ensure **Production already has all migrations applied** so Replit's Publish schema-change preview is **empty**.

---

## Step 1 — Import the GitHub `main` Branch into Replit

1. Sign in to the company's shared **Replit** account.
2. Click **Create App** → **Import from GitHub**.
3. Enter the repository URL:
   ```text
   https://github.com/niatphysicalai/lab_inventory_portal
   ```
4. Select branch **`main`** and click **Import from GitHub**.
5. Replit automatically reads `.replit`, which configures:
   - **Runtime modules:** `nodejs-22` and `postgresql-16` (includes `psql` and `pg_dump`)
   - **Workspace Run command:** `npm run dev -- -H 0.0.0.0 -p 3000`
   - **Production Build command:** `npm ci --include=dev && npm run build`
   - **Production Start command:** `npm run start` (`next start -H 0.0.0.0`, listening on Replit's `$PORT` or `3000`, mapped to external port `80`)
   - **Deployment target:** `autoscale`
6. Open the **Shell** tab in Replit and install dependencies:
   ```bash
   npm ci
   ```

> **Note on legacy migration history:** The repository `main` branch uses the clean Next.js 16 architecture; no incompatible Vite/Express configuration from earlier Replit experiments remains.

---

## Step 2 — Create and Connect Replit PostgreSQL (Development Database)

1. In the Replit workspace left sidebar (or **Tools** menu), open **Database** (PostgreSQL).
2. Click **Create a database**.
3. Replit automatically provisions a **Development** PostgreSQL database and injects `DATABASE_URL` into your Workspace environment.
4. Confirm it is connected by running in the **Shell**:
   ```bash
   psql "$DATABASE_URL" -c "select version();"
   ```
   You should see PostgreSQL 16.x printed with no errors.

> **Important timing tip for your very first publish:**
> If you plan to publish a **Production** deployment soon (Steps 8–9), see the note in **Step 8** about creating the Production database while Development is still empty, or migrating Production **before** clicking Publish. You can still safely test everything in your Development Workspace first — just remember to run `npm run db:migrate` against the Production database before publishing so Publish's schema-diff list is empty.

---

## Step 3 — Configure Workspace Secrets

1. Open the **Secrets** tool in the Replit workspace sidebar.
2. Add the following **Workspace** environment variables:

| Secret Key                        | Value for Replit Workspace                   | Notes                                                                                                                                                                                                                     |
| --------------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `APP_ORIGIN`                      | `https://<your-workspace-domain>.replit.dev` | Exact HTTPS URL of your Replit Workspace preview (no trailing slash). Used for CSRF checks and Secure cookies. You can find it in the Webview address bar or by running `echo "https://$REPLIT_DEV_DOMAIN"` in the Shell. |
| `PHOTO_STORAGE_DRIVER`            | `replit`                                     | Uses Replit App Storage (Step 6) so photos survive restarts.                                                                                                                                                              |
| `APP_TIMEZONE`                    | `Asia/Kolkata`                               | Used for IST day-end checklists and audit dates.                                                                                                                                                                          |
| `TRUSTED_PROXY_HOPS`              | `0`                                          | Keeps per-email sign-in throttling on without trusting spoofable IP headers until Replit's proxy hop count is verified.                                                                                                   |
| `SESSION_IDLE_HOURS`              | `12`                                         | Optional (default `12`). Staff session idle timeout in hours.                                                                                                                                                             |
| `SESSION_ABSOLUTE_DAYS`           | `7`                                          | Optional (default `7`). Maximum staff session lifetime in days.                                                                                                                                                           |
| `MAX_PHOTO_BYTES`                 | `10485760`                                   | Optional (default 10 MB).                                                                                                                                                                                                 |
| `MAX_IMPORT_BYTES`                | `5242880`                                    | Optional (default 5 MB).                                                                                                                                                                                                  |
| `REPLIT_OBJECT_STORAGE_BUCKET_ID` | _(leave unset)_                              | Optional. Leave unset to use the App's default App Storage bucket (Step 6).                                                                                                                                               |

> **Do NOT save these in Replit Secrets (Workspace OR Deployment):**
>
> - `ALLOW_DEV_SEED`
> - `ALLOW_DEMO_SEED`
> - `DEV_CM_PASSWORD`
> - `MIGRATION_DATABASE_URL`
>
> Pass them **inline** on a single Shell command only when needed, so they never persist in the runtime environment.

> `DATABASE_URL` is injected automatically by Replit when you create the PostgreSQL database in Step 2 — you do not need to add it manually.

---

## Step 4 — Set Up Replit App Storage (Persistent Photos)

The portal stores **all photographic evidence** in Replit App Storage (backed by Google Cloud Storage) under the `photos/` prefix using a write-once contract (photos are never overwritten or deleted by the app):

- **Four-sided student handover photos** (`FRONT`, `BACK`, `LEFT`, `RIGHT`)
- **Student return photos**
- **High-value item audit photos**
- **Damaged / missing equipment flag photos**

Photos stored in App Storage remain **100% persistent** across Workspace restarts, Autoscale scale-to-zero events, and redeployments. (Local disk storage is intentionally refused in production.)

1. In the Replit workspace sidebar, open **App Storage** (Object Storage).
2. Click **Create new bucket** and give it a clear name (for example, `nxtwave-lab-portal-photos`).
3. Replit automatically links this bucket as the App's **default bucket**.
   - If Replit adds an `[objectStorage]` section with a `defaultBucketID` to `.replit`, that ID is **not** a secret — you may commit it to Git or keep it in Replit.
   - Alternatively, if you create a non-default bucket or share one bucket explicitly, copy its Bucket ID into the `REPLIT_OBJECT_STORAGE_BUCKET_ID` Secret.
4. Confirm `PHOTO_STORAGE_DRIVER` is set to `replit` in Secrets (Step 3).

---

## Step 5 — Run Database Migrations (Development Database)

Apply all committed SQL migrations (`db/migrations/0000` through `0004`, including integrity triggers, append-only history/photo rules, and four-sided handover photo tables):

```bash
npm run db:migrate
```

What you should see:

```text
Migrating <host>/<database> as <user>
Migrations applied.
Restricted role lab_portal_app not found: grants skipped (the app is using the owner login).
```

_(The message about `lab_portal_app` is expected on Replit PostgreSQL because Replit connects using the database owner role; all append-only and quantity-conservation triggers are still active.)_

Verify that the protection triggers and all 5 migrations are installed:

```bash
psql "$DATABASE_URL" -c "select count(*) as triggers from pg_trigger where tgname like '%append_only%' or tgname like '%no_delete%' or tgname like '%no_truncate%';"
psql "$DATABASE_URL" -c "select count(*) as migrations from drizzle.__drizzle_migrations;"
```

- `triggers` must be **greater than 0** (currently `40`).
- `migrations` must equal **`5`** (matching the 5 SQL files in `db/migrations/`).

> `npm run db:migrate` is **forward-only and idempotent** — running it again when no new migrations exist safely does nothing.

---

## Step 6 — Populate the Fictional Demonstration Dataset

For demonstrations, load the complete fictional 5-campus dataset into PostgreSQL **and** upload all 40 matching sample evidence photos into Replit App Storage in one command.

What gets seeded (all fictional, `@example.org` emails, zero real student/staff data):

- **5 active campus labs:** Hyderabad, Bengaluru, Chennai, Pune, Jaipur (plus Central Store)
- **25 fictional people:** 1 Central Manager (`anjali.menon@example.org`), 5 assigned Lab Managers (`ravi.kulkarni@example.org` — Hyderabad, `lakshmi.kumar@example.org` — Bengaluru, `arjun.pillai@example.org` — Chennai, `pooja.bose@example.org` — Pune, `imran.hegde@example.org` — Jaipur), 1 unassigned Lab Manager, 1 deactivated Lab Manager, 2 Instructors, and 15 Students (3 per campus)
- **46 robotics inventory items** (bulk components + serialized high-value units) across **all 9 inventory statuses** with balanced quantity conservation
- **Student borrowing requests, campus transfer requests, Central Manager restock requests, shipments, audits, day-end checklists (v1 & v2, 14 days of records), item history lines, problems, and alerts**
- **40 sample photographic evidence records + JPEG images** (`HAND_OVER`, `RETURN`, `AUDIT`, `FLAG`) uploaded directly into Replit App Storage

### Run the Demo Seed (Safe, One-Time, Non-Destructive)

**Option A — Auto-generate a secure one-time password (recommended):**

```bash
ALLOW_DEMO_SEED=1 npm run db:seed:demo
```

The script hashes the password with Argon2id, prints all demo staff emails, and displays the generated password **once** in the terminal. Copy and share it privately with your demo team.

**Option B — Choose your own demo password (at least 12 characters, never committed to Git):**

```bash
ALLOW_DEMO_SEED=1 DEV_CM_PASSWORD='YourStrongDemoPassword123!' npm run db:seed:demo
```

_(After running Option B, clear your terminal scrollback or use Option A so the password isn't left in shell history.)_

### Safety Guarantees Built Into the Seed Script

- **Never creates duplicates & never resets data:** If the `users` table already contains even 1 row, `db:seed:demo` immediately refuses with `The database already contains data` and exits without touching any record.
- **Never runs automatically:** Neither `npm run build` nor `npm run start` ever runs any seed script.
- **Idempotent photo backfill:** If you ran the database seed _before_ setting up Replit App Storage (Step 4), run this command once after creating your bucket to upload the 40 sample JPEGs without touching PostgreSQL:
  ```bash
  npm run db:seed:photos
  ```
  Existing photo keys are skipped automatically (write-once safe).

---

## Step 7 — Run and Verify the Application in Replit Workspace

1. Click the green **Run** button at the top of Replit (or run `npm run dev -- -H 0.0.0.0 -p 3000` in the Shell).
2. Wait until Next.js reports `Ready` on port `3000`.
3. In the Replit **Webview** pane, click the **Open in new tab** icon (top-right of Webview).
   > **Why open in a new tab?** This portal intentionally sends `X-Frame-Options: DENY` and `Content-Security-Policy: frame-ancestors 'none'` to block clickjacking attacks. Because Replit's inline Webview uses an iframe, opening the preview in its own browser tab lets it load cleanly.
4. Make sure your Workspace Secret `APP_ORIGIN` (Step 3) matches the exact `https://...replit.dev` origin in your browser's address bar (no trailing `/`). If you update `APP_ORIGIN`, click **Stop** and **Run** again.
5. **Smoke-test the running demo:**
   - Sign in as the **Central Manager** (`anjali.menon@example.org` + the password from Step 6).
   - Check **Home**, **Stock**, **Requests**, **Problems**, **Audits**, **Day-End**, **Labs**, and **People**.
   - Open **Problems** or **Audits** and click a photo thumbnail — verify the sample evidence JPEG loads cleanly from Replit App Storage.
   - Sign out and sign in as one of the **Campus Lab Managers** (printed in Step 6, e.g., Hyderabad Lab Manager).
   - Open **Hand over** or **Audits**, upload a real test photo from your camera/device, refresh the page, and confirm the photo persists.

---

## Step 8 — Configure the Production Database

Replit gives your published app its own **separate Production PostgreSQL database** (completely isolated from your Workspace Development database).

> **CRITICAL:** Remember Golden Rule #2 — **our `npm run db:migrate` must create the production tables, NOT Replit Publish.**

### First-Time Production Setup

1. Open the **Publishing** (Deployments) tool in Replit and select **Autoscale**.
2. Create / initialize the Production database:
   - In Replit's **Database** tool, switch to the **Production** tab.
   - If the Production database does not exist yet: Replit creates it on your first Publish.
     - **Cleanest path:** Before running `npm run db:migrate` on the Development database, do one initial Publish while Development is empty (so Publish copies zero tables), then migrate Production first (Step 8.3 below), then migrate Development.
     - **If Development is ALREADY migrated:** When you click Publish, Replit shows a **Database Schema Changes** preview screen. **Do NOT approve table creation there.** If Replit already created tables in an empty Production database without triggers (check with the SQL trigger query below), recreate the empty Production database before putting any real data in it.
3. Copy the **Production** `DATABASE_URL` connection string from **Database → Production → Settings / Commands** (keep it private — do NOT save it in Workspace Secrets).
4. In the Replit **Shell**, run our migrations directly against the **Production** database (single command, using `MIGRATION_DATABASE_URL` inline):
   ```bash
   MIGRATION_DATABASE_URL='<paste-production-DATABASE_URL-here>' npm run db:migrate
   ```
   Check the first line of output (`Migrating <prod-host>/<prod-db> as ...`) to confirm it targeted Production.
5. Verify the integrity triggers and migrations exist in **Production** (open **Database → Production → SQL Console**):
   ```sql
   select count(*) as triggers
   from pg_trigger
   where tgname like '%append_only%'
      or tgname like '%no_delete%'
      or tgname like '%no_truncate%';

   select count(*) as migrations
   from drizzle.__drizzle_migrations;
   ```
   - `triggers` must be **> 0** (matching Development, currently `40`).
   - `migrations` must equal **`5`**.
6. **Choose what data to put in Production (pick ONE):**
   - **For a Company Demonstration Deployment (fictional 5-campus mock dataset + sample photos):**
     ```bash
     DATABASE_URL='<paste-production-DATABASE_URL-here>' PHOTO_STORAGE_DRIVER=replit ALLOW_DEMO_SEED=1 npm run db:seed:demo
     ```
     _(If using a specific bucket ID, also include `REPLIT_OBJECT_STORAGE_BUCKET_ID='<bucket-id>'` inline.)_
   - **For Real NxtWave Production Use (clean database, NO mock data):**
     Create the first real Central Manager account (prints a one-time temporary password that must be changed on first sign-in):
     ```bash
     DATABASE_URL='<paste-production-DATABASE_URL-here>' npm run bootstrap:cm -- --email cm@nxtwave.tech --name "Central Manager Name"
     ```
     Hand the one-time password to the Central Manager privately.

---

## Step 9 — Publish the Application (Replit Autoscale)

1. Open the **Publishing** tool in Replit → choose **Autoscale**.
2. Confirm the build and run commands (pre-filled from `.replit`):
   - **Build command:** `npm ci --include=dev && npm run build`
   - **Run command:** `npm run start`
3. Open **Publishing → Secrets** (Deployment Secrets — separate from Workspace Secrets) and add:

| Deployment Secret Key             | Value                                                                                    | Required?                                     |
| --------------------------------- | ---------------------------------------------------------------------------------------- | --------------------------------------------- |
| `NODE_ENV`                        | `production`                                                                             | **Yes**                                       |
| `APP_ORIGIN`                      | `https://<your-published-app>.replit.app` (or your custom HTTPS domain, no trailing `/`) | **Yes** (app refuses `http://` in production) |
| `PHOTO_STORAGE_DRIVER`            | `replit`                                                                                 | **Yes** (app refuses `local` in production)   |
| `APP_TIMEZONE`                    | `Asia/Kolkata`                                                                           | **Yes**                                       |
| `TRUSTED_PROXY_HOPS`              | `0` _(update only after verifying Replit's `X-Forwarded-For` proxy count)_               | Recommended                                   |
| `SESSION_IDLE_HOURS`              | `12`                                                                                     | Optional (default `12`)                       |
| `SESSION_ABSOLUTE_DAYS`           | `7`                                                                                      | Optional (default `7`)                        |
| `MAX_PHOTO_BYTES`                 | `10485760`                                                                               | Optional (default 10 MB)                      |
| `MAX_IMPORT_BYTES`                | `5242880`                                                                                | Optional (default 5 MB)                       |
| `REPLIT_OBJECT_STORAGE_BUCKET_ID` | _(only if not using the default bucket)_                                                 | Optional                                      |

> `DATABASE_URL` is injected automatically by Replit for the Production database.
> **NEVER** add `ALLOW_DEV_SEED`, `ALLOW_DEMO_SEED`, `DEV_CM_PASSWORD`, or `MIGRATION_DATABASE_URL` to Deployment Secrets.

4. Click **Publish**.
5. **Check the Database Schema Changes screen during Publish:**
   - Because Step 8 already ran `npm run db:migrate` on Production, the schema-changes list **must be empty**.
   - If Replit shows pending table changes, **cancel Publish**, confirm both Development and Production have the exact same migrations applied via `npm run db:migrate`, and retry.
6. Once live, open `https://<your-published-app>.replit.app` in your browser and verify:
   - Sign in works (and cookies have `Secure` + `HttpOnly` flags).
   - Central Manager and Lab Manager pages load with your seeded/real data.
   - Existing photos load and newly uploaded photos survive a page refresh and redeployment.
   - Deployment logs show clean JSON startup output (`"event":"startup"`) with no secrets or SQL parameters.

---

## Step 10 — Updating Future Deployments Without Losing Data

### A. Code-Only Updates (UI changes, bug fixes — no new files in `db/migrations/`)

1. Merge and push your verified changes to GitHub `main`.
2. In the Replit **Shell**:
   ```bash
   git pull origin main
   npm ci
   ```
3. Open **Publishing** → click **Republish** (Publish).
4. Your Production PostgreSQL data and Replit App Storage photos are **completely untouched**.

### B. Updates That Include New Database Migrations (new `.sql` file in `db/migrations/`)

Always follow this exact order so no data is lost and no triggers are dropped:

1. **Back up Production PostgreSQL first:**
   In Replit **Database → Production**, check that a recent snapshot/backup exists, or take a manual dump from the Shell:
   ```bash
   pg_dump "$PROD_DATABASE_URL" --format=custom --file=/tmp/backup-$(date +%Y%m%d-%H%M).dump
   ```
   _(Download and store the dump safely outside Replit, then delete `/tmp/backup-*.dump`.)_
2. **Pull latest code in Replit Shell:**
   ```bash
   git pull origin main
   npm ci
   ```
3. **Migrate Production FIRST:**
   ```bash
   MIGRATION_DATABASE_URL='<paste-production-DATABASE_URL-here>' npm run db:migrate
   ```
4. **Migrate Development SECOND** (so Development and Production match exactly):
   ```bash
   npm run db:migrate
   ```
5. **Verify triggers & migration counts on Production** (same SQL query from Step 8.5).
6. **Click Republish (Publish):**
   - Confirm Replit's **Database Schema Changes** list is **empty**.
   - Complete the publish.
7. **NEVER re-run `db:seed:demo` or drop/reset Production tables** during updates. (Even if run accidentally, `db:seed:demo` refuses to modify a non-empty database.)

---

## Quick Reference — Commands & Troubleshooting

| Task                                                         | Command                                                                             |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| Install dependencies                                         | `npm ci`                                                                            |
| Apply migrations (Workspace Dev DB)                          | `npm run db:migrate`                                                                |
| Apply migrations (Production DB)                             | `MIGRATION_DATABASE_URL='<prod-url>' npm run db:migrate`                            |
| Populate demo dataset + 40 sample photos (empty DB only)     | `ALLOW_DEMO_SEED=1 npm run db:seed:demo`                                            |
| Backfill missing sample photos into App Storage (idempotent) | `npm run db:seed:photos`                                                            |
| Create first real Central Manager (clean Production DB only) | `DATABASE_URL='<prod-url>' npm run bootstrap:cm -- --email <email> --name "<Name>"` |
| Run Workspace dev server                                     | `npm run dev -- -H 0.0.0.0 -p 3000`                                                 |
| Build production bundle                                      | `npm run build`                                                                     |
| Start production server                                      | `npm run start`                                                                     |

### Common Issues

- **"Invalid environment configuration: APP_ORIGIN..." on startup:**
  Ensure `APP_ORIGIN` starts with `https://` in production and has no trailing slash (e.g., `https://nxtwave-lab-portal.replit.app`).
- **Sign-in fails with 403 / CSRF error:**
  `APP_ORIGIN` does not exactly match the URL in your browser's address bar. Update `APP_ORIGIN` in Secrets and restart/republish.
- **Seeded photos show _"This photo can't be shown right now"_:**
  Confirm Step 4 (App Storage bucket created) and `PHOTO_STORAGE_DRIVER=replit` are set, then run `npm run db:seed:photos` in the Shell.
- **Workspace Webview shows a blank/refused frame:**
  Click **Open in new tab** in the Webview toolbar (expected because of `X-Frame-Options: DENY`).
- **Additional engineering runbooks:** See [docs/deployment/REPLIT_DEPLOYMENT.md](docs/deployment/REPLIT_DEPLOYMENT.md), [docs/deployment/BACKUP_AND_RECOVERY.md](docs/deployment/BACKUP_AND_RECOVERY.md), and [docs/deployment/RELEASE_CHECKLIST.md](docs/deployment/RELEASE_CHECKLIST.md).
