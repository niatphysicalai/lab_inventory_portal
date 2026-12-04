# Real data import on Replit (D-031, D-032)

Non-sensitive operator guide. The company register is **confidential**; this repository is **public**. The workbook,
the decisions file, reports and backups never go into the repository or GitHub.

## Tools
| Command | What it does |
|---|---|
| `npm run db:reset-dev -- --check` | Read-only: lists row counts and whether the database holds only demonstration data. |
| `ALLOW_DEV_RESET=1 npm run db:reset-dev -- --confirm <db name> --backup-dir <dir outside the repo>` | Development only. Refuses deployments, production, real staff/students or imported data. Writes a backup (pg_dump, or JSON if pg_dump is missing), then re-initialises the schema empty. |
| `npm run db:migrate` | Rebuilds every table, constraint, trigger and grant (expect 5 migrations, 40 protection triggers). |
| `npm run bootstrap:cm -- --email <email> --name "<name>"` | Creates the real Central Manager; prints a one-time temporary password. |
| `npm run import:inventory -- --file <xlsx> --decisions <json> --report-dir <dir>` | Dry run: validates, plans, writes reports; nothing written. Add `--apply` to import in one transaction. |

All paths for the workbook, decisions, reports and backups must be **outside** the repository (the tools refuse
paths inside it). On Replit use a folder such as `~/nxtwave-private` (outside `~/workspace`).

## What the import creates
One lab per register sheet (SSO college mapping pending unless a confirmed college ID is in the decisions file) and
one item per product. Every unit is **In transit** from the Central Store to its campus with the Central Manager
responsible — quantities are the register's dispatched quantities, not verified counts. After a campus's Lab Manager
is created and assigned (People), they confirm real counts in **Incoming** (accept / flag missing or damaged).
Unknown unit costs import as ₹0 marked "cost unknown". Rows without a whole-number quantity are skipped and listed.

## Safety
- Import: one transaction; refuses demonstration accounts, a re-import of the same workbook (batch = SHA-256 prefix),
  existing lab names, and a database without exactly one active Central Manager.
- Reset: never runs in a deployment or production; refuses any database containing real records — including after an
  import. Production databases are never reset: use a fresh empty database instead.
- Demonstration data cannot come back: there is no deployment demo seed; the development seed refuses https origins
  (all Replit addresses) and production.

## Post-import checks (SQL console)
```sql
select count(*) labs from labs;                                  -- one per register sheet
select status, sum(quantity) from allocations group by status;   -- all IN_TRANSIT
select count(*) from items i where total_quantity <>
  (select sum(quantity) from allocations a where a.item_id = i.id); -- must be 0
select event_type, count(*) from history_lines group by 1;       -- STOCK_CREATED per item, SHIPMENT_SENT per line
select count(*) from pg_trigger where tgname like '%append_only%' or tgname like '%no_delete%'
  or tgname like '%no_truncate%';                                 -- 40
```
