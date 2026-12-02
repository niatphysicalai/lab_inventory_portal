# Error Handling

One mapping, `toApiError()` in `src/server/services/shared/errors.ts`, turns anything thrown inside a service into the API error body (`src/contracts/api/common.ts` `ApiErrorSchema`):
`{ code, message, action?, fieldErrors?, rowErrors?, current?, requestId }`.
Messages are plain language (PRD §7): `message` says what is wrong, `action` says what to do next. No codes, SQL or stack traces reach the person. HTTP statuses come from `ERROR_HTTP_STATUS` (the API layer applies them).

## 1. Sources and mapping
| Thrown | Code | Example message |
|---|---|---|
| `ServiceError(code, …)` (services) | as given | "This email address is already used by another person." |
| `DomainError` (pure rules) | its code: `FORBIDDEN`, `TRANSITION_NOT_ALLOWED`, `ITEM_WITH_STUDENT`, `LAB_NOT_ACTIVE`, `LAB_NOT_CLOSING`, `PHOTO_REQUIRED`, `NOTE_REQUIRED`, `VALIDATION_FAILED` (+ `rowErrors`/`fieldErrors`), `DUPLICATE`, `NOT_FOUND` | "This item is Reserved for student, so it can't be moved to another lab." |
| `ConflictError` (repositories: stale version, already decided) | `ITEM_CHANGED` + `current.version` | "Someone else changed this first, so nothing was saved." / "Refresh the page…" |
| `NotFoundError` | `NOT_FOUND` | "We couldn't find what you asked for." |
| `QuantityError` | `VALIDATION_FAILED` | "Only 4 available." |
| Zod contract failure (`parseInput`) | `VALIDATION_FAILED` + `fieldErrors[path, message]` | "Some details need fixing." |
| PG 23505 unique violation | `DUPLICATE` with a per-constraint message (email, college, LA already assigned, serial/tag, day already closed) | "This college already has a lab." |
| PG 23001 `ALREADY_RECEIVED` / `AUDIT_SUBMITTED` | `ITEM_CHANGED` | "This was already done by someone else…" |
| PG 23514 `VERSION_NOT_ADVANCED` | `ITEM_CHANGED` | |
| PG 23503 foreign key | `NOT_FOUND` | "Something this refers to no longer exists." |
| Anything else, including DB guards that indicate a defect (`QUANTITY_NOT_CONSERVED`, `WRONG_HOLDER`, `APPEND_ONLY`) and unexpected exceptions | `INTERNAL` | "Something went wrong on our side. Nothing was saved." Logged at `error` with `requestId`, command name and the error message (no personal data) |
| Missing/oversized `Idempotency-Key` | `BAD_REQUEST` | |
| Same key, different body | `IDEMPOTENCY_KEY_REUSED` | |

## 2. Authorization errors
- **Missing permission:** `FORBIDDEN`, raised in `guard`, before any transaction or read.
- **Resource outside the caller's lab scope:** `NOT_FOUND`, never `FORBIDDEN`, so other labs' data can't be probed (D-014). Reads return `null` or an empty list.
- **Role matches but not the assigned person** (e.g. another lab's Lab Associate on a receipt): the domain raises `FORBIDDEN`, or the scope check raises `NOT_FOUND` first.

## 3. Guarantees
- **Nothing partial.** Every error inside a command rolls back the whole transaction (`docs/backend/TRANSACTION_RULES.md`). Imports report **every** row problem at once (`rowErrors` sorted by row) and save nothing.
- **Conflicts are reported, never merged.** The second actor gets `ITEM_CHANGED` and the current version, so the screen can refresh.
- **Logging** (`deps.log`): `INTERNAL` failures at `error`; idempotent replays at `info`. Student names and other personal data are never logged.

## 4. Tests
- Every code above appears in at least one service test (`tests/unit/services/*.test.ts`).
- The reliability suite:
  - forces an unexpected exception after a write and asserts rollback, `INTERNAL` and a log entry;
  - forces a commit-time quantity violation and asserts rollback;
  - checks that a failed command doesn't consume its key;
  - checks the missing-key and unauthorised-command paths.
