# Release Checklist: Central Manager module

Tick each item with the date and who did it. **Don't publish while any "Blocker" row is open.** The product owner signs off at the end.

## 1. Product and quality gates
| # | Item | Status (2026-12-02) |
|---|---|---|
| 1.1 | Product owner has reviewed and approved the CM module (CLAUDE.md §5) | ☐ Open |
| 1.2 | QA phase complete: browser E2E and performance runs, `TEST_RESULTS.md`, `BUG_REPORT.md`, `PERFORMANCE_REPORT.md` | ☐ **Open**: QA paused before browser and performance runs |
| 1.3 | No open Critical or High security issue (`docs/audits/SECURITY_AUDIT.md`) | ☐ **Blocker**: S2 backups |
| 1.4 | UI/UX High items H1–H4 decided (fix or accept) | ☐ Open (left out of scope by the product owner) |
| 1.5 | `npm run verify` green on the release commit | ☐ Check on the release commit |
| 1.6 | GitHub CI green on the release commit | ☐ Last pushed commit failed at typecheck; fix is ready, not pushed |
| 1.7 | `npm run test:db` green on a real PostgreSQL | ☐ Check on the release commit |

## 2. Repository and secrets
| # | Item | Status |
|---|---|---|
| 2.1 | GitHub repository is **private** | ☐ Product owner action |
| 2.2 | `git ls-files` shows no `.env*` except `.env.example`, no `*.dump`, no `storage/` | ☑ Checked 2026-12-02 |
| 2.3 | No real secret value appears in tracked files | ☑ Scanned 2026-12-02 against `.env.local` values: 0 hits |
| 2.4 | Branch protection on `main` (`GITHUB_WORKFLOW.md` §5) | ☐ |
| 2.5 | Dependency audit reviewed | ☐ 6 moderate advisories: `uuid` < 11.1.1 via `@google-cloud/storage`, a dependency of `@replit/object-storage`. Only affects callers passing their own buffer to uuid v3/v5/v6. No fix published; accept or revisit |

## 3. Replit setup (`REPLIT_DEPLOYMENT.md`)
| # | Item | Status |
|---|---|---|
| 3.1 | Product owner authorizes import, production migration and publish | ☐ |
| 3.2 | Imported from GitHub; `npm ci` succeeds in the Replit Shell | ☐ |
| 3.3 | App Storage bucket created and linked | ☐ |
| 3.4 | First publish done with an **empty** development database; then production migrated with our migrations | ☐ **Blocker**: protections depend on it |
| 3.5 | Production check: protection triggers present, migration count correct (§5 step 3) | ☐ **Blocker** |
| 3.6 | Deployment secrets set; `APP_ORIGIN` is the https deployment address; no `ALLOW_DEV_SEED` / `MIGRATION_DATABASE_URL` on the deployment | ☐ |
| 3.7 | Restricted DB login on Replit tried (TD-05): adopted, or recorded as an accepted limit | ☐ |
| 3.8 | `TRUSTED_PROXY_HOPS` confirmed (or left 0 knowingly) | ☐ |
| 3.9 | First Central Manager created with `bootstrap:cm`; one-time password handed over privately | ☐ |

## 4. Post-deploy checks (fictional test data only, unless production use is approved)
| # | Check | Expected | Status |
|---|---|---|---|
| 4.1 | Open `https://<domain>/` | Sign-in page; security headers present (`curl -I`) | ☐ |
| 4.2 | Staff sign-in as the CM; change the one-time password | Lands on CM Home | ☐ |
| 4.3 | Wrong password 6 times | Short delay message (429), not a lockout | ☐ |
| 4.4 | Every CM page in the menu opens | No error page | ☐ |
| 4.5 | Create a test lab and a test item; ship it | Visible after reload; history lines written | ☐ |
| 4.6 | Upload a photo (flag on a hand-back receipt, or the photo API) and open it | Photo displays; object appears under `photos/` in App Storage | ☐ |
| 4.7 | Restart the deployment, or wait for autoscale to scale to zero, then reload | Data, photo and session still there | ☐ |
| 4.8 | Deployment logs | Request errors appear as JSON lines with no passwords or SQL parameters | ☐ |
| 4.9 | Production SQL console: `update history_lines set quantity = quantity` | Refused: `APPEND_ONLY` | ☐ |
| 4.10 | Test records named clearly (e.g. "TEST – delete later"). They can't be deleted, only deactivated, so use a test lab and deactivate it afterwards | Noted | ☐ |

## 5. Backups (`BACKUP_AND_RECOVERY.md` §7): release blocker S2
| # | Item | Status |
|---|---|---|
| 5.1 | Production PITR window confirmed | ☐ **Blocker** |
| 5.2 | Scheduled daily backups on | ☐ **Blocker** |
| 5.3 | First logical dump taken, stored off Replit, restore-tested on a scratch database | ☐ **Blocker** (local drill passed 2026-12-02) |
| 5.4 | Photo backup script written and tested; first photo backup with matching count | ☐ **Blocker** |
| 5.5 | Retention and backup location decided (Q-13) | ☐ |

## 6. Sign-off
| Role | Name | Date | Decision |
|---|---|---|---|
| Product owner | | | |
