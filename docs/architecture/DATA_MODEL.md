# Data Model and Domain Contracts

Status: **Accepted 2026-12-01** (D-009, D-010, D-011).
At initialization, the TypeScript interfaces here become `src/contracts/domain/*.ts`, and the tables become `src/server/db/schema/*.ts` plus `db/migrations/*.sql`. **These are the shared contracts.** Agents may not add, rename or remove fields without an approved `docs/DECISIONS.md` entry.

Conventions: `snake_case` tables and columns, `camelCase` TS. IDs are UUID v7 (time-ordered, generated in the app). Timestamps are `timestamptz` in UTC. Money is an **integer number of paise** (`bigint`), never floats; ₹5,000 = `500000`. Every mutable aggregate row has `version integer not null default 1`.

## 1. Enumerations (`src/contracts/domain/enums.ts`)
Display labels must match the PRD **exactly**. Code values are stable identifiers that never reach the UI.

```ts
export const ROLES = ['CENTRAL_MANAGER', 'LAB_ASSOCIATE', 'INSTRUCTOR', 'STUDENT'] as const;
export type Role = typeof ROLES[number];
export const ROLE_LABEL: Record<Role, string> = {
  CENTRAL_MANAGER: 'Central Manager', LAB_ASSOCIATE: 'Lab Associate',
  INSTRUCTOR: 'Instructor', STUDENT: 'Student',
};

/** Inventory status (PRD §4). Exactly nine values. */
export const INVENTORY_STATUSES = [
  'WITH_CENTRAL_MANAGER', 'IN_TRANSIT', 'IN_LAB', 'RESERVED_FOR_STUDENT', 'HANDED_OVER',
  'WITH_STUDENT', 'RETURNED', 'RESERVED_FOR_TRANSFER', 'FLAGGED',
] as const;
export type InventoryStatus = typeof INVENTORY_STATUSES[number];
export const INVENTORY_STATUS_LABEL: Record<InventoryStatus, string> = {
  WITH_CENTRAL_MANAGER: 'With Central Manager', IN_TRANSIT: 'In transit', IN_LAB: 'In lab',
  RESERVED_FOR_STUDENT: 'Reserved for student', HANDED_OVER: 'Handed over',
  WITH_STUDENT: 'With student', RETURNED: 'Returned',
  RESERVED_FOR_TRANSFER: 'Reserved for transfer', FLAGGED: 'Flagged',
};

/** Lab lifecycle (FR-03). Separate from inventory status. */
export const LAB_LIFECYCLES = ['ACTIVE', 'CLOSING', 'DEACTIVATED'] as const;
export type LabLifecycle = typeof LAB_LIFECYCLES[number];
export const LAB_LIFECYCLE_LABEL = { ACTIVE: 'Active', CLOSING: 'Closing', DEACTIVATED: 'Deactivated' } as const;

/** Student request lifecycle (§8). "Handed over" here is NOT the inventory status. */
export const REQUEST_STATUSES = ['WAITING', 'APPROVED', 'REJECTED', 'CANCELLED', 'HANDED_OVER', 'CLOSED'] as const;
export type RequestStatus = typeof REQUEST_STATUSES[number];
// Labels: 'Waiting for approval','Approved','Rejected','Cancelled','Handed over','Closed'

export const ACCOUNT_STATUSES = ['ACTIVE', 'DEACTIVATED'] as const;
export type AccountStatus = typeof ACCOUNT_STATUSES[number];

export const SHIPMENT_KINDS = ['CENTRAL_TO_LAB', 'LAB_TO_LAB', 'LAB_HANDBACK'] as const;
export type ShipmentKind = typeof SHIPMENT_KINDS[number];
/** Technical record state; not shown with invented names (TD-08). */
export const SHIPMENT_STATES = ['RESERVED', 'IN_TRANSIT', 'COMPLETED'] as const;
export type ShipmentState = typeof SHIPMENT_STATES[number];

export const PHOTO_STEPS = ['HAND_OVER', 'RETURN', 'AUDIT', 'FLAG'] as const;   // §8 p.15
export type PhotoStep = typeof PHOTO_STEPS[number];

export const HISTORY_EVENT_TYPES = [
  'STOCK_CREATED',        // pending Q-22: whether creation is shown as a history line
  'SHIPMENT_SENT', 'ACCEPTED', 'FLAGGED',
  'TRANSFER_STARTED', 'TRANSFER_SHIPPED', 'HANDBACK_SHIPPED',
  'REQUEST_APPROVED_RESERVED', 'HANDED_OVER', 'STUDENT_ACCEPTED',
  'RETURN_STARTED', 'RETURN_ACCEPTED', 'RETURN_PROBLEM_RECORDED',
  'AUDIT_RESULT', 'STOCK_CORRECTED',
  'RESPONSIBILITY_REASSIGNED', // pending Q-12
] as const;
export type HistoryEventType = typeof HISTORY_EVENT_TYPES[number];

export const AUDIT_GROUPS = ['IN_LAB', 'WITH_STUDENT'] as const;
export const AUDIT_MARKS = ['PRESENT', 'MISSING'] as const;
export const PROBLEM_SOURCES = ['FLAGGED_ON_RECEIPT', 'AUDIT_MISSING', 'RETURN_MISSING_OR_DAMAGED'] as const;
export const FLAG_REASONS = ['MISSING', 'DAMAGED'] as const;
```

## 2. Entities (`src/contracts/domain/entities.ts`)

```ts
type UUID = string; type ISODateTime = string; type ISODate = string; // 'YYYY-MM-DD' (Asia/Kolkata day, TD-09)

export interface User {
  id: UUID; role: Role; name: string;
  email: string | null;            // staff: required, unique (case-insensitive). student: from SSO if provided
  status: AccountStatus;
  // staff only
  mustChangePassword?: boolean;    // pending Q-17
  // student only (FR-05, §8) — read-only, written only by the SSO adapter
  ssoSubject?: string; studentId?: string | null; collegeId?: string | null; collegeName?: string | null;
  createdAt: ISODateTime; deactivatedAt: ISODateTime | null; version: number;
}

export interface Lab {
  id: UUID; name: string; location: string;
  collegeKey: string;               // matching key to SSO college (Q-20) — unique
  collegeName: string;
  lifecycle: LabLifecycle;
  labAssociateId: UUID | null;      // one LA per lab (FR-02); unique across labs (Q-28)
  instructorId: UUID | null;        // one Instructor per lab; one Instructor → many labs (Q-44)
  createdAt: ISODateTime; closingStartedAt: ISODateTime | null; deactivatedAt: ISODateTime | null;
  version: number;
}

/** PRD "Item": catalogue entry. Quantity lives on allocations. */
export interface Item {
  id: UUID; name: string;
  unitCostPaise: number;            // integer paise; drives the ₹5,000 rule (Q-05)
  serialOrTag: string | null;       // unique when present (Q-24)
  extra: Record<string, string>;    // optional spreadsheet columns
  totalQuantity: number;            // sum of allocation quantities (maintained in tx, checked by test)
  createdById: UUID; createdAt: ISODateTime; version: number;
}

/** Tracking unit: a quantity of one item with exactly one status and one responsible person (D-010). */
export interface Allocation {
  id: UUID; itemId: UUID; quantity: number;            // > 0
  status: InventoryStatus;
  responsibleUserId: UUID;                              // the one responsible person (PRD "holder")
  labId: UUID | null;                                   // lab the allocation belongs to / is at; null when With Central Manager
  destinationLabId: UUID | null;                        // set while In transit / Reserved for transfer
  shipmentId: UUID | null;                              // set while part of an open shipment
  studentRequestId: UUID | null;                        // set while Reserved for student … Returned
  studentId: UUID | null;                               // set while Handed over / With student / Returned
  updatedAt: ISODateTime; version: number;
}

export interface HistoryLine {          // FR-20 — append-only
  id: UUID; occurredAt: ISODateTime; eventType: HistoryEventType;
  actorId: UUID;                        // who did it
  itemId: UUID; allocationId: UUID; quantity: number;
  fromStatus: InventoryStatus | null; toStatus: InventoryStatus | null;
  fromResponsibleId: UUID | null; toResponsibleId: UUID | null;   // "from whom, to whom"
  fromLabId: UUID | null; toLabId: UUID | null;
  note: string | null; photoId: UUID | null;
  shipmentId: UUID | null; studentRequestId: UUID | null; auditId: UUID | null;
  correlationId: UUID;                  // groups lines written by one command
}

export interface Photo {                // append-only; one photo per step
  id: UUID; storageKey: string; sha256: string; contentType: 'image/jpeg' | 'image/png' | 'image/webp';
  sizeBytes: number; step: PhotoStep; uploadedById: UUID; createdAt: ISODateTime;
}

export interface Shipment {             // §8 "Shipment or transfer" — covers all three kinds
  id: UUID; kind: ShipmentKind; state: ShipmentState;
  fromLabId: UUID | null;               // null = central store
  toLabId: UUID | null;                 // null = central store (hand-back)
  createdById: UUID;                    // CM for CENTRAL_TO_LAB and LAB_TO_LAB; LA for LAB_HANDBACK
  senderId: UUID;                       // responsible while in transit (CM, or source LA)
  transferRequestId: UUID | null;
  createdAt: ISODateTime; shippedAt: ISODateTime | null; completedAt: ISODateTime | null; version: number;
  lines: ShipmentLine[];
}
export interface ShipmentLine {
  id: UUID; shipmentId: UUID; itemId: UUID; allocationId: UUID;
  quantitySent: number; quantityAccepted: number; quantityFlagged: number;  // accepted + flagged ≤ sent; = sent when received
  receivedById: UUID | null; receivedAt: ISODateTime | null;
  flagReason: 'MISSING' | 'DAMAGED' | null; flagNote: string | null; flagPhotoId: UUID | null;
}

export interface TransferRequest {      // FR-10 — states pending TD-08/Q-40
  id: UUID; labId: UUID; requestedById: UUID;
  lines: { description: string; itemId: UUID | null; quantity: number }[];  // free text vs picked item: Q-08
  reason: string;
  state: 'WAITING' | 'DECLINED' | 'ACTIONED';   // technical; display names pending Q-40
  decisionNote: string | null; decidedById: UUID | null; decidedAt: ISODateTime | null;
  resultingShipmentId: UUID | null; createdAt: ISODateTime; version: number;
}

export interface StudentRequest {       // FR-12/13
  id: UUID; studentId: UUID; labId: UUID; itemId: UUID; quantity: number; reason: string;
  status: RequestStatus; instructorId: UUID | null; decisionNote: string | null;
  createdAt: ISODateTime; decidedAt: ISODateTime | null; version: number;
}

export interface Audit {                // FR-16
  id: UUID; labId: UUID; auditDate: ISODate; startedById: UUID;
  submittedById: UUID | null; submittedAt: ISODateTime | null; version: number;
}
export interface AuditLine {            // immutable once the audit is submitted
  id: UUID; auditId: UUID; allocationId: UUID; itemId: UUID; quantity: number;
  group: 'IN_LAB' | 'WITH_STUDENT'; studentId: UUID | null;
  mark: 'PRESENT' | 'MISSING' | null; photoId: UUID | null;
}

export interface ChecklistVersion {     // FR-18 — one global list, versioned by effective date
  id: UUID; effectiveFrom: ISODate; items: { id: UUID; label: string; position: number }[];
  createdById: UUID; createdAt: ISODateTime;
}
export interface DayEndRecord {         // FR-17 — one per lab per day
  id: UUID; labId: UUID; day: ISODate; checklistVersionId: UUID;
  tickedItemIds: UUID[]; closedById: UUID; closedAt: ISODateTime;
}

export interface Problem {              // FR-22 — lifecycle pending Q-02/Q-31
  id: UUID; source: 'FLAGGED_ON_RECEIPT' | 'AUDIT_MISSING' | 'RETURN_MISSING_OR_DAMAGED';
  labId: UUID | null; itemId: UUID; allocationId: UUID; quantity: number;
  reportedById: UUID; reportedAt: ISODateTime; note: string | null; photoId: UUID | null;
  historyLineId: UUID;
}

export interface Alert {                // §9 — read/dismiss behaviour pending Q-30
  id: UUID; recipientId: UUID; type: string; subjectType: string; subjectId: UUID; createdAt: ISODateTime;
}
```

## 3. Tables and database-enforced invariants
| Table | Key constraints |
|---|---|
| `users` | `role` enum; `UNIQUE(lower(email)) WHERE email IS NOT NULL`; `UNIQUE(sso_subject) WHERE sso_subject IS NOT NULL`; `CHECK(role <> 'STUDENT' OR password_hash IS NULL)`; `CHECK(role = 'STUDENT' OR email IS NOT NULL)`; **no DELETE** (trigger) |
| `sessions` | `id` = SHA-256 of token (PK); `user_id` FK; `expires_at`. Deletable (not history). |
| `labs` | `UNIQUE(college_key)`; `UNIQUE(lab_associate_id) WHERE NOT NULL`; `lifecycle` enum; **no DELETE** (trigger) |
| `items` | `UNIQUE(serial_or_tag) WHERE NOT NULL`; `CHECK(unit_cost_paise >= 0)`; `CHECK(total_quantity > 0)`; no DELETE |
| `allocations` | `CHECK(quantity > 0)`; `status` enum; `responsible_user_id NOT NULL`; status-shape CHECKs, e.g. `status='IN_LAB' ⇒ lab_id NOT NULL`, `status IN ('HANDED_OVER','WITH_STUDENT','RETURNED') ⇒ student_id NOT NULL`, `status='WITH_CENTRAL_MANAGER' ⇒ lab_id IS NULL`; indexes `(lab_id,status)`, `(item_id)`, `(responsible_user_id)`; rows are never deleted. Exhausted quantity merges are by design never needed (splits only; merges TD) |
| `history_lines` | Append-only: `BEFORE UPDATE OR DELETE … RAISE EXCEPTION`; FKs to all referenced rows; index `(item_id, occurred_at)`, `(allocation_id)`, `(student_request_id)` |
| `photos` | Append-only trigger; `UNIQUE(storage_key)` |
| `shipments`, `shipment_lines` | `CHECK(quantity_accepted + quantity_flagged <= quantity_sent)`; `CHECK(quantity_sent > 0)` |
| `transfer_requests`, `student_requests` | `CHECK(quantity > 0)`; `CHECK(length(trim(reason)) > 0)` on student requests |
| `audits`, `audit_lines` | Lines immutable after `audits.submitted_at` is set (trigger); `CHECK(mark IS NOT NULL)` enforced at submit |
| `checklist_versions` | `UNIQUE(effective_from)`; never updated (new version per change) |
| `day_end_records` | `UNIQUE(lab_id, day)`; append-only |
| `problems` | Append-only; status columns deferred to Q-02/Q-31 |
| `alerts` | Insert-only for now (Q-30) |
| `idempotency_keys` | PK `(user_id, key)`; `request_hash`, `response_status`, `response_body`, `created_at`; purged after 24 h |

**Quantity conservation (all transactions):** for each item, `SUM(allocations.quantity) = items.total_quantity`. Services maintain this; an integration test asserts it after every scenario. Correction of `total_quantity` is blocked pending Q-07.

## 4. Transition contract (`src/domain/inventory/transitions.ts`)
```ts
export type TransitionAction =
  | 'SHIP_TO_LAB' | 'ACCEPT_SHIPMENT' | 'ACCEPT_TRANSFER' | 'ACCEPT_HANDBACK' | 'FLAG_ON_RECEIPT'
  | 'APPROVE_REQUEST' | 'START_TRANSFER' | 'SHIP_HANDBACK' | 'HAND_OVER' | 'STUDENT_ACCEPT'
  | 'STUDENT_RETURN' | 'ACCEPT_RETURN' | 'SHIP_TRANSFER';

export interface TransitionRule {
  id: `T-${string}`;                 // matches docs/product/STATE_TRANSITIONS.md
  action: TransitionAction;
  from: InventoryStatus; to: InventoryStatus;
  actor: Role;                        // plus a scope predicate evaluated by the service
  responsibility: 'KEEP' | 'TO_ACTOR' | 'TO_STUDENT';
  evidence: { photo: 'REQUIRED' | 'OPTIONAL' | 'NONE'; note: 'REQUIRED' | 'NONE' };
  historyEvent: HistoryEventType;
  labPrecondition?: LabLifecycle[];   // e.g. SHIP_HANDBACK requires CLOSING
}

export function applyTransition(input: {
  allocation: Pick<Allocation, 'status' | 'responsibleUserId' | 'version'>;
  action: TransitionAction; actor: { id: UUID; role: Role };
  lab?: Pick<Lab, 'lifecycle'>; evidence: { photoId?: UUID; note?: string };
  expectedVersion: number;
}): Result<{ to: InventoryStatus; responsibleUserId: UUID; rule: TransitionRule }, DomainError>;
```
Encoded rules: T-01, T-02, T-03, T-04, T-05, T-06, T-07, T-08, T-09, T-10, T-11, T-12, T-13. **Not encoded** (no product rule): anything out of `FLAGGED` (Q-02); cancel or recall (Q-35); audit or return problem status changes (Q-03).
`DomainError` codes: `TRANSITION_NOT_ALLOWED`, `ITEM_CHANGED`, `ACTOR_NOT_PERMITTED`, `PHOTO_REQUIRED`, `NOTE_REQUIRED`, `QUANTITY_INVALID`, `LAB_NOT_ACTIVE`, `LAB_NOT_CLOSING`, `ITEM_WITH_STUDENT`.

## 5. Lab lifecycle contract (`src/domain/labs/lifecycle.ts`)
`ACTIVE → CLOSING` (CM `DEACTIVATE`) · `CLOSING → DEACTIVATED` (system, inside the CM's `ACCEPT_HANDBACK` tx when `labHoldsNothing && noneWithStudent && noUnresolvedFlags`) · `DEACTIVATED → ACTIVE` (CM `REACTIVATE`). `CLOSING → ACTIVE` isn't encoded (Q-37). The `canFinishDeactivation(labSnapshot)` guard is a pure function; the conditions for pending reservations and transfers are pending Q-06.

## 6. Problems and history are derived in-transaction
`FLAG_ON_RECEIPT`, `ACCEPT_RETURN` with a problem, and an audit submit with Missing lines each write a `problems` row **in the same transaction** as the history line. Since Problems have no resolution flow (Q-02), the list shows all rows.
