# Data Integrity Audit — inventory and history (Central Manager module)

Date: 2026-12-02. **Method:** controlled attacks through the real `/api/v1` route files and services, on throwaway databases (PGlite) and on real PostgreSQL 17 (Docker, test and scratch databases). The product owner's development database was not used for any attack.

**"No partial change":**
- **What it checks:** after every refused attack, a whole-database fingerprint is taken and must equal the fingerprint from before.
- **What the fingerprint covers:** row counts of every table, the sum of every version column, total units, and every allocation's status and quantity.
- **Where:** `tests/security/attacks.test.ts`.

## 1. Inventory attacks
| Attack | Expected | Result | Evidence |
|---|---|---|---|
| Negative, zero, fractional, string or null quantity; more than available | Refused (422), nothing changed | PASS | attacks: quantities |
| Multi-line shipment whose second line is invalid | Whole command rolled back; first line not applied | PASS (fingerprint unchanged) | attacks |
| Duplicate inventory: the same shipment twice at once (different keys) | One 201, one 409; units sent once | PASS | attacks: double shipment |
| Same request twice with the same Idempotency-Key | One effect, one replay | PASS | `tests/integration/api/endpoints.test.ts`; real PostgreSQL `services-concurrency` |
| Double acceptance of one shipment at once | One 200, one 409; units accepted once | PASS | attacks: double acceptance; real PostgreSQL `services-concurrency` (same key) |
| Concurrent reservation of the same stock for two transfers | One 201, one 409 | PASS | attacks; `tests/unit/services/transfers.test.ts` |
| Two sessions racing for one allocation (real row locks) | Second waits, then ITEM_CHANGED; totals exact | PASS | `tests/db/concurrency.test.ts`, `services-concurrency.test.ts` |
| Invalid status transitions (e.g. transfer stock that is With Central Manager; leave Flagged; skip steps) | Refused; no change | PASS | attacks; `tests/unit/domain/transitions.test.ts` (every row × every wrong status and role) |
| Transfer of student-held or student-reserved stock | ITEM_WITH_STUDENT | PASS | `tests/unit/services/transfers.test.ts` |
| Impersonating the holder: `receivedById` / `actorId` in the body | Ignored; receiver and actor are the session's user | PASS | attacks: no impersonation |
| Unauthorized responsibility change (LA reassigns or replaces staff) | 403; fingerprint unchanged | PASS | attacks |
| Invalid staff reassignment (to a student, an Instructor for an LA, self, an unknown id) | Refused; fingerprint unchanged | PASS | attacks |
| Unauthorized stock correction (LA), or a correction touching quantity, status, holder or lab | 403 / 422; units unchanged | PASS | attacks; mass assignment |
| Deactivation with outstanding inventory | Lab stays Closing with blockers; can't be deactivated again | PASS | attacks; `cross-role.test.ts` (student-held blocks closure) |
| Second decision on a transfer request | 409 | PASS | attacks |
| Lost or created units by any code path | Commit refused by the deferred `QUANTITY_NOT_CONSERVED` check | PASS | `tests/unit/services/monitoring-and-reliability.test.ts`; DB suite |

## 2. History and evidence protection
| Requirement | Mechanism | Result |
|---|---|---|
| History can't be edited or deleted through the application | No route exports PUT, PATCH or DELETE for history, photos or problems (checked over every route file); services and repositories have no update or delete for them | PASS (attacks: route scan) |
| …nor by the application's database login | App logs in as `lab_portal_app`: only SELECT/INSERT on append-only tables, owns nothing | PASS on real PostgreSQL: UPDATE/DELETE/TRUNCATE, DISABLE/DROP TRIGGER and ALTER OWNER all refused (`tests/db/restricted-role.test.ts`; live on the dev database) |
| …nor by application bugs running as the owner | Triggers `*_append_only`, `*_no_truncate`, `*_no_delete` | PASS (`tests/integration/db/append-only.test.ts`) |
| Historical identities stay after deactivation | No delete on users; history keeps the actor id; name shown | PASS (attacks: a deactivated LA still named on history) |
| Evidence files can't be overwritten | Server-generated keys (date + UUID), write-once `wx`; no delete or overwrite API; key checks (regex, path prefix, DB CHECK) | PASS (attacks: client file names never reach storage; unsafe keys refused) |
| Evidence can't be re-used across records | Attach requires uploader = actor and no existing reference | PASS (hardening) |

**What is NOT guaranteed (honest limits):**
- **Database owners and superusers** (whoever holds `MIGRATION_DATABASE_URL`, and the hosting provider) can still disable triggers and alter history. PostgreSQL offers no protection against its owner.
- **Production login role:** whether Replit's managed PostgreSQL allows the separate restricted login is unconfirmed (TD-05).
- **Production photos:** the photo store isn't chosen (TD-03). The local development driver is write-once at the application level only; an operating-system administrator can delete or replace files.
- **Backups:** **not set up or tested** (S2, TD-04). A failure today could lose history, which contradicts PRD §11.

## 3. Backups (requirement documentation)
| Item | Status |
|---|---|
| Database: point-in-time recovery plus a scheduled logical dump | Not configured (TD-04, Q-13) |
| Photos: versioned, write-once object storage | Not chosen (TD-03) |
| Restore drill (restore to scratch; compare history row counts and photo SHA-256 values with the source) | Not possible until both exist; procedure to be written in `docs/deployment/` |
| **Release status** | **Blocking** |
