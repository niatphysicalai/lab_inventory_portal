# Database Schema

PostgreSQL (D-009), defined in Drizzle (`src/server/db/schema/*.ts`), migrated by committed SQL (`db/migrations/`).
Conventions: UUID primary keys (app may supply them; DB default `gen_random_uuid()`) · `timestamptz` in UTC · calendar days as `date` (IST day, TD-09) · money as **integer paise** (`bigint`) · every mutable aggregate has `version integer` (must increase on every update, enforced by trigger).

## 1. Need: Central Manager now vs shared foundation for later roles
| Table | Purpose | CM milestone | Later roles |
|---|---|---|---|
| `users` | Staff (email+password) and students (SSO identity, read-only) | **Required**: CM, LA, Instructor accounts (FR-04) | Students (FR-05) |
| `sessions` | DB-backed opaque sessions (D-015) | **Required**: staff sign-in | Students |
| `auth_attempts` | Sign-in throttling | **Required** | — |
| `labs` | Campus labs, lifecycle, LA + Instructor assignment | **Required** (FR-02, FR-03) | — |
| `items` | Catalogue entry (name, unit cost, serial/tag, extra columns, total quantity) | **Required** (FR-06, FR-07) | — |
| `allocations` | Tracking unit: quantity with exactly one status and one responsible person (D-010) | **Required** | All roles' movements |
| `history_lines` | Append-only history (FR-20) | **Required** | All |
| `photos` | Evidence metadata (object lives in photo storage) | **Required**: flag photos on hand-back receipt | Hand-over, return, audit photos |
| `shipments`, `shipment_lines` | Shipments, transfers, hand-backs; per-line receipt | **Required** (FR-08, FR-09, FR-11) | LA receipt and shipping |
| `transfer_requests`, `transfer_request_lines` | LA requests decided by the CM (FR-10/11) | **Required** (decide/read) | LA creates |
| `problems` | Flagged, audit-missing, bad-return records (FR-22) | **Required** | Raised by LA actions |
| `alerts` | Home alerts (§9) | **Required** | All roles |
| `idempotency_keys` | Duplicate-request protection (D-013) | **Required** | All |
| `checklist_versions`, `checklist_items` | Versioned global day-end checklist (FR-18) | **Required** (edit) | LA uses |
| `day_end_records` | One closed day per lab per day (FR-17) | Read (monitoring) | **LA writes** |
| `audits`, `audit_lines` | Audits on any date, two groups (FR-16) | Read (monitoring) | **LA writes** |
| `student_requests` | Borrowing requests (FR-12/13) | — (only referenced by history) | **Student, Instructor, LA** |

## 2. Enums (generated from `src/contracts/domain/enums.ts`)
`role` · `account_status` · `inventory_status` (exactly the nine PRD statuses) · `lab_lifecycle` · `request_status` · `shipment_kind` · `shipment_state` · `transfer_request_state` · `photo_step` · `photo_content_type` · `history_event_type` · `audit_group` · `audit_mark` · `problem_source` · `flag_reason`.

## 3. Tables (key columns; full definitions in the schema files)
**users**: `role`, `name`, `email` (staff; unique case-insensitive), `status` ACTIVE/DEACTIVATED + `deactivated_at`, `password_hash` (staff only; Argon2id), `must_change_password`, `sso_subject` (students; unique), `student_id`, `college_id`, `college_name`, `version`.

**labs**: `name`, `location`, `college_key` (unique case-insensitive: one lab per college), `college_name`, `lifecycle` ACTIVE/CLOSING/DEACTIVATED + `closing_started_at`/`deactivated_at`, `lab_associate_id` (unique when set: one LA per lab, one lab per LA), `instructor_id` (many labs per Instructor), `version`.

**items**: `name`, `unit_cost_paise` ≥ 0, `serial_or_tag` (unique case-insensitive; implies `total_quantity = 1`, Q-24), `extra` jsonb object, `total_quantity` > 0, `created_by_id`, `version`.

**allocations**: `item_id`, `quantity` > 0, `status`, `responsible_user_id` (the ONE holder), `lab_id`, `destination_lab_id`, `shipment_id`, `student_request_id`, `student_id`, `updated_at`, `version`. Status-shape CHECKs:
| Status | lab_id | destination_lab_id | student_id | Responsible (trigger) |
|---|---|---|---|---|
| With Central Manager | null | null | null | Central Manager |
| In transit | from-lab or null | to-lab or null (at least one; different) | — | Central Manager or Lab Associate (the sender) |
| In lab | set | null | null | Lab Associate |
| Reserved for student | set | — | — | Lab Associate |
| Handed over | set | — | set | Lab Associate (≠ student) |
| With student | set | — | set | the student (= student_id) |
| Returned | set | — | set | the student (= student_id) |
| Reserved for transfer | set (source) | set (destination) | — | Lab Associate (source) |
| Flagged | — | — | — | Central Manager or Lab Associate (the sender) |

**history_lines** (append-only): `occurred_at`, `event_type`, `actor_id`, `item_id`, `allocation_id`, `quantity` > 0, `from_status`/`to_status` (at least one), `from_/to_responsible_id`, `from_/to_lab_id`, `note`, `photo_id`, `shipment_id`, `student_request_id`, `audit_id`, `correlation_id` (groups lines written by one command).

**photos** (append-only): `storage_key` (unique, relative key: no leading `/`, drive letter, URL scheme or `..`), `sha256` (64 hex), `content_type` jpeg/png/webp, `size_bytes` > 0, `step`, `uploaded_by_id`.

**shipments**: `kind` (CENTRAL_TO_LAB: from null → to lab · LAB_TO_LAB: lab → other lab · LAB_HANDBACK: lab → null), `state` RESERVED (transfers only)/IN_TRANSIT/COMPLETED, `shipped_at` (required unless RESERVED), `completed_at` (iff COMPLETED), `created_by_id`, `sender_id`, `transfer_request_id` (deferrable FK), `version`.

**shipment_lines**: `quantity_sent` > 0; receipt fields `quantity_accepted`, `quantity_flagged`, `received_by_id`, `received_at`; once received, accepted + flagged = sent and flagged > 0 requires `flag_reason` and `flag_note`; `flag_photo_id`. Unique (shipment, allocation). Frozen after receipt.

**transfer_requests**: `lab_id`, `requested_by_id`, `reason`, `state` WAITING/DECLINED/ACTIONED, `decision_note` (required when DECLINED), `decided_by_id`/`decided_at` (iff decided), `resulting_shipment_id`, `version`. **transfer_request_lines**: `position`, `description`, optional `item_id`, `quantity` > 0.

**student_requests**: `student_id`, `lab_id`, `item_id`, `quantity` > 0, `reason` (required), `status`, `instructor_id`, `decision_note` (required when REJECTED), `decided_at`, `version`.

**audits**: `lab_id`, `audit_date`, `started_by_id`, `submitted_by_id`/`submitted_at` (together), `version`. **audit_lines**: `allocation_id`, `item_id`, `quantity`, `group` IN_LAB/WITH_STUDENT (student_id set iff WITH_STUDENT), `mark`, `photo_id`. Unique (audit, allocation). Both frozen after submission.

**checklist_versions** (append-only): `effective_from`, `created_by_id`, `created_at`. **checklist_items** (append-only): `version_id`, `position` (unique per version), `label` (1–200 chars). The version in force on day D = the most recently created version with `effective_from ≤ D`.

**day_end_records** (append-only): `lab_id`, `day` (unique per lab), `checklist_version_id`, `ticked_item_ids uuid[]` (must equal the version's items), `closed_by_id`, `closed_at`.

**problems** (append-only): `source`, `lab_id`, `item_id`, `allocation_id`, `quantity`, `reported_by_id`, `reported_at`, `note`, `photo_id`, `history_line_id`.

**alerts**: `recipient_id`, `type`, `subject_type`, `subject_id`, `created_at` (read state pending Q-30).

**idempotency_keys**: PK (`user_id`, `key`), `request_hash`, `response_status`, `response_body`, `created_at` (purged after 24 h).

**sessions**: `id` = SHA-256 hex of the cookie token, `user_id`, `expires_at`, `last_seen_at`. **auth_attempts**: `email_key`, `ip_hash`, `succeeded`, `attempted_at`.

## 4. Indexes for the CM screens (~40 labs)
`allocations (lab_id, status)`, `(destination_lab_id)`, `(item_id)`, `(responsible_user_id)`, `(status)`, `(shipment_id)` · `history_lines (item_id, occurred_at)`, `(allocation_id)`, `(from_lab_id)`, `(to_lab_id)`, `(student_request_id)`, `(correlation_id)` · `shipments (kind, state)`, from/to lab · `transfer_requests (state, created_at)` · `problems (reported_at)`, `(lab_id, source)` · `audits (lab_id, audit_date)` · `alerts (recipient_id, created_at)` · `labs (lifecycle)`, `(instructor_id)` · `items (name)`.
Free-text search on item names (`pg_trgm`) isn't added yet: list sizes at ~40 labs don't need it. Add it when measured.
