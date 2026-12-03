# Backup and Recovery

PRD §11 requires that history and photos are never lost. CLAUDE.md §6 adds that history and photos can never be edited or deleted. This document covers how production data is backed up and restored, and what isn't guaranteed.

**Status (2026-12-02):** procedures written. The database backup and restore was **verified locally** (§6). Nothing has been verified on Replit yet: there's no access. **Release blocker S2 / TD-04 stays open** until the Replit items in §7 are done.

## 1. What must be protected
| Data | Where (production) | Can the app change it? |
|---|---|---|
| History, problems, day-end records, checklist versions | Replit production PostgreSQL | Insert only. Database triggers refuse UPDATE, DELETE and TRUNCATE |
| Inventory, labs, people, requests | Replit production PostgreSQL | Yes, through status rules. Never deleted |
| Photo metadata | Replit production PostgreSQL (`photos` table) | Insert only |
| Photo files | Replit App Storage bucket, `photos/` prefix | Write-once. The app has no overwrite or delete |
| Code and migrations | GitHub (`main`) | Through reviewed commits |

## 2. Database backups
Replit's production database has two built-in layers ([Replit: Data recovery](https://docs.replit.com/features/data-and-storage/data-recovery)), plus a third that we add:
1. **Point-in-time restore (PITR).** On by default, with a 7-day window. Paid plans can extend it to 28 days. Replit's pages disagree slightly on which plan gets what: **confirm in the Database tool.**
   - Restoring **replaces** the live production data with its state at the chosen moment.
   - It doesn't touch code. Rolling back code doesn't touch data.
2. **Scheduled daily backups.** **Off by default.** Turn them on in Database tool → Production. One full snapshot a day while the database is active.
3. **Our own logical dump** (portable, outside Replit). Weekly, before every migration, and before any restore:
   ```bash
   # Replit Shell. Paste the production connection string for this command only.
   pg_dump --format=custom --no-owner --file=lab-portal-$(date +%Y%m%d-%H%M).dump '<production connection string>'
   sha256sum lab-portal-*.dump > lab-portal-dumps.sha256
   ```
   - Download the dump and its checksum from the Files pane, then **move both off Replit** to the organisation's storage. Access should be limited to the product owner or IT.
   - **Don't keep dumps in the repository or the workspace**: they contain staff names and emails. `*.dump` is git-ignored.

**Recommended:**
- **(a)** daily scheduled backups **on**;
- **(b)** the longest PITR window the plan allows;
- **(c)** a weekly logical dump plus one before every migration, kept for at least 90 days.

The retention period is a product-owner decision (Q-13).

## 3. Photo backups
App Storage has **no object versioning, lifecycle or retention lock** ([Replit: App Storage](https://docs.replit.com/cloud-services/storage-and-databases/object-storage)).
- **What's protected:** the app never deletes or overwrites a photo.
- **What isn't:** anyone who owns the Replit App can still delete objects in the App Storage tool. Limit who owns or administers the Replit App.

Backup procedure:
1. **Copy:** at least weekly, and before any risky operation, copy every object under `photos/` to storage outside Replit.
2. **Manifest:** record each object's name and SHA-256 hash.
3. **Check:** the number of objects should equal `select count(*) from photos;`.

The copy is done from the Replit Shell with the App Storage SDK (`@replit/object-storage`: `list()` and `downloadAsBytes()`). A one-off script for this has **not been written or tested yet**. It's listed in `RELEASE_CHECKLIST.md` and must be done before go-live (S2).

Photo keys in the database are relative (`yyyy/mm/dd/<uuid>.<ext>`), so restored photos stay linked to their history as long as they're put back under the same names.

## 4. Restore procedures
**Never test a restore against production.** Practise on a scratch database. A real production restore needs product-owner approval, because it replaces live data.

| Situation | Procedure |
|---|---|
| Wrong data written by mistake (e.g. a bad import) | **Don't restore.** History is append-only by design: correct forward with a new action (e.g. stock correction), which itself leaves a history line |
| Data damaged or lost | 1. Take a fresh logical dump of the current state first (§2.3). 2. Use PITR to just before the damage (Database tool → Production → restore). 3. Run the checks in §6. 4. Tell the Central Manager which actions after that time must be redone |
| Production database lost entirely | 1. Create a new, empty production database. 2. `pg_restore --no-owner -d '<new connection string>' <latest dump>`. 3. Run `MIGRATION_DATABASE_URL='<new connection string>' npm run db:migrate` (applies any newer migrations and the grants). 4. Run the checks in §6 |
| Photos deleted from App Storage | Upload them again from the photo backup under the **same object names** (`photos/<key>`). Check: the count equals `photos` rows, and the hashes match the manifest |

## 5. Migration recovery and deployment rollback
- **Migrations are forward-only** (`docs/database/MIGRATION_GUIDE.md`). A failed migration runs in a transaction and leaves the database unchanged. Fix it in a new migration.
- **Before every migration:** take a logical dump (§2.3).
- **If a migration succeeded but is wrong:** write a new corrective migration. Restore (§4) only if data was damaged, and only with approval.
- **Code rollback on Replit:**
  - use Publishing → previous deployment / rollback, or `git revert` the change, push and Publish again;
  - **code rollback doesn't roll back the database**;
  - a code version older than the database schema works only if the migration was additive, which is the project rule.
- **Replit Publish schema changes can't be recalled once approved**, so the schema-change list at Publish must be empty (`REPLIT_DEPLOYMENT.md` §5).

## 6. Verification
**Done locally, 2026-12-02**, on the fictional QA database `lab_portal_qa` (PostgreSQL 17, Docker):

| Step | Result |
|---|---|
| `pg_dump -Fc` of the QA database | 161 KB dump created |
| `pg_restore` into a new empty database | Exit 0 |
| Compare source and restored: history lines, photo rows, items, total units | 1035 / 224 / 145 / 6067 on **both** |
| MD5 over every history line (id, event, quantity) | `5878b651…` on **both** |
| Protection triggers present after restore | 49 / 49 |
| Migration journal after restore | 3 / 3 |
| UPDATE on a restored history line | Refused: `APPEND_ONLY: UPDATE on history_lines is not allowed` |

The scratch database and dump were deleted afterwards.

**Check after any restore**, on the restored database:
```sql
select count(*) from history_lines;                       -- not lower than the backup's
select count(*) from photos;                              -- equals the number of objects under photos/
select count(*) from pg_trigger where not tgisinternal;   -- equals development
select count(*) from drizzle.__drizzle_migrations;        -- equals files in db/migrations
```

## 7. Still to do on Replit (release blocker S2)
- [ ] Confirm the PRODUCTION PITR window on the plan; extend it if possible.
- [ ] Turn on scheduled daily backups.
- [ ] Take and download the first logical dump, and restore it into a scratch database (not production). Run the checks in §6.
- [ ] Write and test the photo copy script; run the first photo backup and check counts and hashes.
- [ ] Product owner: decide retention and where off-Replit backups are kept (Q-13).
- [ ] Limit who owns or administers the Replit App and the GitHub repository.
