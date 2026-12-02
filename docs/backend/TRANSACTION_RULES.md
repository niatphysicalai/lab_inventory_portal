# Transaction Rules

Implements D-012 (one transaction per command, optimistic versions + row locks) and D-013 (idempotency keys) in `src/server/services/shared/command.ts` and `shared/transition.ts`. The database (`docs/database/INTEGRITY_RULES.md`) enforces the same invariants a second time.

## 1. One command = one transaction
```
runCommand(deps, ctx, { name, idempotencyKey, input, guard }, work)
  guard()                                   permission + scope from the AuthContext (before any I/O)
  BEGIN
    idempotency.claim(user, key, sha256(name + input))
      REPLAY   → return the stored response (no work)        MISMATCH → IDEMPOTENCY_KEY_REUSED
      IN_PROGRESS (can't normally happen; see §3) → ITEM_CHANGED
    work(tx, now)
      parse input (Zod contract) · lock rows · compare versions · applyTransition (pure)
      repository writes · ONE history line per status/holder change · problems · alerts
    idempotency.complete(user, key, 200, response)
  COMMIT  ← deferred trigger: Σ allocations = item total for every touched item
```
Any thrown error rolls back **everything**: moves, history, problems, alerts and the idempotency claim. A corrected retry with the same key therefore runs normally (tested). The response is stored and returned as plain JSON, so a first answer and a replay are byte-identical.

## 2. Locking and lock order (deadlock-free)
| Command | Locks, in this order |
|---|---|
| Ship to lab, import with destination | target lab `FOR SHARE` → picked allocations `FOR UPDATE` (ascending id) |
| Start transfer | both labs `FOR SHARE` (ascending id) → allocations `FOR UPDATE` (ascending id) |
| Ship transfer / hand-back | shipment `FOR UPDATE` (transfer) → lab(s) → allocations |
| Receive | shipment `FOR UPDATE` + version check → labs (`FOR UPDATE` for hand-backs, because closure may change the lab; else `FOR SHARE`) → each line's allocation `FOR UPDATE` |
| Lab edit / assign / lifecycle | lab `FOR UPDATE` + version check → (reassignment) held allocations `FOR UPDATE` |
| Replace person | the person's labs `FOR UPDATE` → held allocations |

Every path follows **shipment → labs → allocations**, and rows of one kind are locked in ascending id order, so two commands can't wait on each other in a cycle. A lab `FOR SHARE` lock means a concurrent "begin deactivation" waits until an in-flight shipment to that lab commits. The shipment is then visible to the closure check.

## 3. Concurrency outcomes ("first valid action wins", §10 p.17, §11)
| Situation | Mechanism | Result for the second actor |
|---|---|---|
| Two people ship / reserve / transfer the same stock | allocation `FOR UPDATE` + `expectedVersion` | `ITEM_CHANGED` (409) with `current.version`; nothing saved |
| Two receipts of the same shipment | shipment `FOR UPDATE` + version, line `received_at IS NULL` guard, DB `ALREADY_RECEIVED` trigger | `ITEM_CHANGED` |
| Two decisions on one transfer request | `WHERE state = 'WAITING' AND version = ?` | `ITEM_CHANGED` |
| Double-click / retry (same key) | idempotency primary key: the duplicate blocks until the first commits, then reads it | Replay of the first response, `replayed: true` |
| Same key, different body | request hash mismatch | `IDEMPOTENCY_KEY_REUSED` (422) |
| Insufficient quantity | `applyTransition` quantity check (and `moveQuantity`) | `VALIDATION_FAILED`; the whole multi-line command rolls back |
| Stale page (old version) | version compare before any write | `ITEM_CHANGED` |
| Unexpected DB failure mid-command | transaction rollback | `INTERNAL` ("Nothing was saved"), logged with requestId |
| A bug that would lose or create units | deferred `QUANTITY_NOT_CONSERVED` check at COMMIT | `INTERNAL`, rolled back (tested) |

PostgreSQL READ COMMITTED is enough: every write goes through a row lock plus a version predicate, so a waiting transaction re-reads the committed row and fails its version check.

## 4. Atomic operations
- **Shipment / import with destination:** header + every pick's move (or split) + lines + history + alert. All or nothing. A bad second line undoes the first (tested).
- **Partial receipt:** accept split (new In lab allocation) + flag of the remainder + problem + line receipt + shipment state + (hand-back) lab closure, in one transaction.
- **Reservation (start transfer):** RESERVED shipment + every pick → Reserved for transfer + request ACTIONED (DEFERRABLE FK both ways) + alert.
- **Transfer completion:** receipt as above; shipment COMPLETED when the last line is received.
- **Reassignment:** lab staff change + every held allocation's holder + one RESPONSIBILITY_REASSIGNED line each.
- **History:** written in the same transaction as the change it describes; append-only (DB triggers + no repository update/delete).

## 5. Rules for new commands
1. Use `runCommand` with a stable `name`. Put permission checks in `guard`, plus any check that needs the loaded row (e.g. lab scope) at the top of `work`.
2. Parse input with the shared contract schema inside `work` (`parseInput`).
3. Lock before reading values you'll decide on. Follow the lock order in §2.
4. Change status only through `transition()`. Never update `allocations.status` directly.
5. Never use `deps.db` inside `work`; always use `tx`. PGlite has one connection, and a root query inside a transaction deadlocks (seen and fixed in a test).
6. Return plain JSON (contract shapes). It is stored for replay.

## 6. Verification
- **PGlite suites** (`tests/unit/services/*.test.ts`): sequential, so they show version conflicts, replays, rollbacks and commit-time checks.
- **Real multi-session locking** (`tests/db/services-concurrency.test.ts`): two pools racing a shipment, and a double-clicked receipt. **Written; skipped** without `TEST_DATABASE_URL` (no PostgreSQL server on this machine).
