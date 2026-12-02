# Integrity Rules

Defence in depth. **Services** apply the business rules (src/domain, src/server/services). **Repositories** expose only safe operations. **The database** enforces the invariants below even if application code is wrong.
Errors: unique 23505 · check / rule 23514 · append-only / no-delete / frozen 23001. Messages start with a stable tag (`APPEND_ONLY`, `QUANTITY_NOT_CONSERVED`, …) for mapping to API error codes.

## 1. Invariants and how they are enforced
| Invariant (PRD / brief) | Enforcement | Test |
|---|---|---|
| Unique staff emails | unique index on `lower(email)` | constraints.test |
| Unique serial / tag numbers | unique index on `lower(serial_or_tag)` | constraints.test |
| A serial or tag number is one physical unit | CHECK `serial_or_tag is null or total_quantity = 1` (**Q-24 to confirm**) | constraints.test |
| One lab per college; one LA per lab; Instructors across labs | unique indexes; role trigger | constraints.test |
| Valid relationships | 60+ foreign keys | migrations, seed test |
| Positive quantities everywhere | CHECKs on items, allocations, lines, requests, history, problems | constraints.test |
| Accurate money | integer paise `bigint`, CHECK ≥ 0, no floats anywhere | constraints.test (₹1,234,567,890.12 round-trips exactly) |
| Only approved statuses | PostgreSQL enums generated from the contracts | seed test (all 9 present, nothing else possible) |
| Exactly one status and one holder | single columns + status-shape CHECKs + `allocations_guard` holder-role trigger | constraints.test |
| Quantities never created or lost | **deferred constraint triggers** check Σ allocations = item total **at COMMIT** | quantity test (refused commit rolls back) |
| Sender stays responsible until acceptance | In transit / Flagged holder must be the CM or an LA (the sender); services set it; acceptance moves it | PRD worked example |
| One day-end per lab per day; every item ticked | unique index + `day_end_records_guard` | constraints.test |
| Historical checklists preserved | versions and items append-only; selection by effective date + creation time | seed-and-checklist.test |
| Deactivated users and labs preserved | `NO_DELETE` triggers; `status`/`lifecycle` columns with matching timestamps | append-only.test |
| History and photos immutable | `APPEND_ONLY` triggers (UPDATE, DELETE, TRUNCATE) on history, photos, problems, day-end, checklist; repositories have no update/delete for them; optional restricted role (`db/roles/restricted-app-role.sql`) | append-only.test |
| History describes its allocation | `history_lines_guard` (same item) | append-only.test |
| Received lines and submitted audits frozen | `shipment_lines_guard`, `audits_frozen`, `audit_lines_frozen` | append-only.test |
| A person's role never changes | `users_guard` (Q-28) | constraints.test |
| Photo references survive redeploys | `storage_key` must be a relative key (no absolute path, drive, URL or `..`); the storage driver resolves it (D-017) | append-only.test |

## 2. Quantity model (D-010) — the worked example
| Step | Allocations of "Sensor" (Σ = 100) | Responsible |
|---|---|---|
| Upload 100 | 100 × With Central Manager | CM |
| Ship 30 to Lab A | 70 × With Central Manager · 30 × In transit (dest. Lab A) | CM · **CM** (sender) |
| Lab A accepts 25, flags 5 | 70 × With Central Manager · 25 × In lab (Lab A) · 5 × Flagged | CM · Lab A's LA · **CM** (sender) |
`allocationsRepository.moveQuantity` either re-places a whole allocation or splits the quantity into a new allocation, in the same transaction. Every intermediate state commits only if the per-item sum equals the item total. Serial-numbered items (quantity 1) can't be split, so a unit can never appear in two places.

## 3. Transactions, locking, concurrency (D-012)
- **One command = one transaction** (`db.transaction`). PostgreSQL default isolation READ COMMITTED is sufficient because every write goes through:
  1. **Row locks** `SELECT … FOR UPDATE` (`moveQuantity`, `lockForUpdate` in ascending id order to avoid deadlocks, `items.updateDetails`, `shipments.lockForUpdate`).
  2. **Version checks**: `UPDATE … WHERE id = ? AND version = ?`. A stale version raises `ConflictError` (`ITEM_CHANGED`). The DB also refuses any update that doesn't advance `version` (`VERSION_NOT_ADVANCED`), so no code path can skip the token.
  3. **Once-only transitions** guarded in the WHERE clause: a shipment line received only while `received_at IS NULL`, a transfer request decided only while `WAITING`, an audit submitted only while `submitted_at IS NULL`.
- **First valid action wins:** a competing command either waits for the row lock and then sees the new version (real PostgreSQL), or runs after the first (PGlite serialises). Either way it fails with `ConflictError` and its transaction rolls back completely.
- **Duplicate requests:** `idempotencyRepository.claim` inserts `(user, key, hash)` inside the command transaction. A concurrent duplicate blocks on the primary key and then gets `REPLAY` (same body) or `MISMATCH` (different body).
- **Atomic operations supported:** shipment creation (header → moves → lines → history), partial receipt (two moves + line receipt + history + problem), reservation (move to Reserved for student/transfer), transfer completion (move to In lab at the destination), staff reassignment (`reassignResponsibility` with version checks; scope Q-12), immutable history creation (`historyRepository.append` in the same transaction).

## 4. Rules deliberately NOT in the database (owned by services)
Which transitions are allowed and who may perform them (domain transition table, D-012/§5) · Instructor-only approvals · lab must be Active/Closing for a given step · the ₹5,000 audit photo rule (Q-05) · every audit line marked before submit · alert creation. These depend on authenticated context or open product questions. The DB guarantees the data can't become inconsistent while those rules live in code.
