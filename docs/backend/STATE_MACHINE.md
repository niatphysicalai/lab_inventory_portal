# Inventory State Machine

Source of truth: `src/domain/inventory/transitions.ts` (pure, no I/O). Derived from `docs/product/STATE_TRANSITIONS.md` §2.1 and PRD §4.
**Nothing else writes `allocations.status`.** Every service calls `transition()` (`src/server/services/shared/transition.ts`), which calls `applyTransition()`. Two exceptions change no status: staff reassignment (holder only, Q-12) and stock correction (descriptive fields only).

## 1. The table
| ID | Action | Actor | From → To | Responsible after | Evidence | Lab rule |
|---|---|---|---|---|---|---|
| T-01 | `SHIP_TO_LAB` | Central Manager (holder) | With Central Manager → In transit | **CM (sender)** | — | Target Active **and** has a Lab Associate (Q-27) |
| T-02 | `ACCEPT_SHIPMENT` | LA of the destination lab | In transit → In lab | **Receiving LA** | — | Shipment kind CENTRAL_TO_LAB |
| T-03 | `ACCEPT_TRANSFER` | LA of the destination lab | In transit → In lab | **Receiving LA** | — | Kind LAB_TO_LAB |
| T-04 | `ACCEPT_HANDBACK` | Central Manager | In transit → With Central Manager | **CM** | — | Kind LAB_HANDBACK; source lab Closing |
| T-05 | `FLAG_ON_RECEIPT` | The receiver (LA; CM for hand-backs) | In transit → Flagged | **Sender (unchanged)** | Note **required**, photo optional | Any receipt kind |
| T-06 | `APPROVE_FOR_STUDENT` | Instructor of the lab | In lab → Reserved for student | LA (unchanged) | Approved request for this lab | Lab Active |
| T-07 | `START_TRANSFER` | Central Manager | In lab → Reserved for transfer | Source LA (unchanged) | — | Source Active; target Active with an LA; different labs |
| T-08 | `SHIP_HANDBACK` | LA of the lab (holder) | In lab → In transit | LA (sender) | — | Lab Closing |
| T-09 | `HAND_OVER` | LA of the lab (holder) | Reserved for student → Handed over | LA (unchanged) | **Photo required** | — |
| T-10 | `STUDENT_ACCEPT` | The student it was handed to | Handed over → With student | **Student** | — | — |
| T-11 | `START_RETURN` | The student (holder) | With student → Returned | Student (unchanged) | — | — |
| T-12 | `ACCEPT_RETURN` | LA of the lab | Returned → In lab | **LA** | **Photo required** | — |
| T-13 | `SHIP_TRANSFER` | Source LA (holder) | Reserved for transfer → In transit | Source LA (sender) | — | Kind LAB_TO_LAB |

Responsibility moves **only** on acceptance: T-02, T-03, T-04, T-10, T-12 (asserted by a unit test). Flagged keeps the sender.

## 2. What `applyTransition` validates, in order
1. **Role.** The actor's role (from the AuthContext) matches the row → else `FORBIDDEN`.
2. **Current status.** The allocation is in the row's `from` status → else `TRANSITION_NOT_ALLOWED` ("This item is *X* now…"). For `START_TRANSFER` from Reserved for student, Handed over, With student or Returned → `ITEM_WITH_STUDENT` (PRD §4 p.4).
3. **Quantity.** A whole number from 1 to the allocation's quantity → else `VALIDATION_FAILED`. A smaller number splits the allocation.
4. **Evidence.** Photo where required → `PHOTO_REQUIRED`; note where required → `NOTE_REQUIRED`.
5. **Current responsible person.** For holder actions (T-01, T-08, T-09, T-11, T-13) the actor must hold the item → `FORBIDDEN`.
6. **Shipment.** Receipt rows: the allocation belongs to this shipment and the kind matches.
7. **Lab assignment and lifecycle.** The actor is assigned to the lab, **both** in their session scope **and** on the lab row. Plus the lab rules in the table (`LAB_NOT_ACTIVE`, `LAB_NOT_CLOSING`, no Lab Associate → `TRANSITION_NOT_ALLOWED`).

It returns the new **placement** (status, responsible person, lab, destination, shipment, request, student) and the **history line**: event, quantity, from/to status, from/to responsible, from/to lab, note, photo, shipment, request. It is pure and deterministic.

## 3. What the service wrapper adds (`transition()`)
Lock the allocation `FOR UPDATE` → compare `expectedVersion` (`ITEM_CHANGED`) → `applyTransition` → `allocationsRepository.moveQuantity` (whole move or split; version + 1) → append **exactly one** history line, with the command's correlation id. Concurrency control lives here, not in the pure domain.

## 4. Deliberately absent (undefined, Q-references)
- No transition **out of Flagged** (Q-02). Flagged is terminal until the product owner defines outcomes.
- No **cancel or recall** of In transit or Reserved for transfer (Q-35).
- No status change on an **audit Missing** or a **missing/damaged return** (Q-03). These are recorded as Problems by the LA milestone.
- Adding any of these later means adding a row to the table and its tests. The engine doesn't change.

## 5. Other lifecycles (kept separate)
- **Lab** (`src/domain/labs/lifecycle.ts`): Active → Closing (CM) → Deactivated (nothing blocks) → Active (CM).
  - **Blockers:** units whose lab is this lab, in any status (Flagged hand-backs included, §10 p.17); units In transit or Reserved for transfer towards it; student requests Waiting, Approved or Handed over.
- **Transfer request:** WAITING → DECLINED (note) | ACTIONED (a transfer started). It never changes inventory by itself (FR-10).
- **Shipment record:** RESERVED (transfers only) → IN_TRANSIT → COMPLETED when every line is received.

## 6. Tests
`tests/unit/domain/transitions.test.ts` (67 tests) and `rules.test.ts` (11 tests):
- every row's valid case (status, holder, history fields);
- every other status refused;
- every other role refused;
- zero, negative, fractional and too-large quantities refused;
- wrong lab, wrong shipment, missing note or photo;
- non-holder actions;
- target-lab rules;
- student-held items can't transfer;
- purity.
