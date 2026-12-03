# Relationships

All foreign keys are `ON DELETE NO ACTION`. Nothing is ever deleted except sessions, auth attempts and expired idempotency keys.

```
users ─┬─< labs.lab_associate_id   (0..1 lab per Lab Associate — unique)
       ├─< labs.instructor_id      (0..n labs per Instructor)
       ├─< items.created_by_id
       ├─< allocations.responsible_user_id   (exactly one holder per allocation)
       ├─< allocations.student_id
       ├─< history_lines.actor_id / from_responsible_id / to_responsible_id
       ├─< sessions.user_id, idempotency_keys.user_id, alerts.recipient_id
       └─< photos.uploaded_by_id, shipments.created_by_id / sender_id, ...

labs ──< allocations.lab_id / destination_lab_id
     ──< shipments.from_lab_id / to_lab_id
     ──< transfer_requests.lab_id, student_requests.lab_id, audits.lab_id, day_end_records.lab_id, problems.lab_id

items ──< allocations.item_id   (Σ allocation.quantity = items.total_quantity, checked at commit)
      ──< history_lines.item_id, shipment_lines.item_id, audit_lines.item_id, problems.item_id, student_requests.item_id

allocations ──< history_lines.allocation_id, shipment_lines.allocation_id, audit_lines.allocation_id, problems.allocation_id

shipments ──< shipment_lines.shipment_id
          ──< allocations.shipment_id (while moving), history_lines.shipment_id
shipments.transfer_request_id ──> transfer_requests   (DEFERRABLE: the two reference each other)
transfer_requests.resulting_shipment_id ──> shipments
transfer_requests ──< transfer_request_lines

student_requests ──< allocations.student_request_id, history_lines.student_request_id
audits ──< audit_lines, history_lines.audit_id
checklist_versions ──< checklist_items, day_end_records.checklist_version_id
photos ──< history_lines.photo_id, shipment_lines.flag_photo_id, audit_lines.photo_id, problems.photo_id
history_lines ──< problems.history_line_id
```

## Cardinality rules (PRD)
| Rule | Enforced by |
|---|---|
| One lab per college | `labs_college_key_unique` on `lower(college_key)` |
| One Lab Associate per lab, one lab per Lab Associate | `labs.lab_associate_id` column + `labs_lab_associate_unique` |
| One Instructor may cover several labs | `labs.instructor_id` has no unique constraint |
| Assigned staff hold the right role | `labs_guard` trigger |
| One status and one holder per allocation | single `status` and NOT NULL `responsible_user_id` columns; shape CHECKs; holder-role trigger |
| One day-end record per lab per day | `day_end_lab_day_unique` |
| A checklist version's positions are unique | `checklist_items_position_unique` |
| A shipment carries an allocation once | `shipment_lines_allocation_unique` |
| An audit lists an allocation once | `audit_lines_allocation_unique` |

## Lifecycles kept separate
Inventory status (`allocations.status`), lab lifecycle (`labs.lifecycle`), student-request status (`student_requests.status`), transfer-request state and shipment state are **different columns with different enums**. "Handed over" exists in both `inventory_status` and `request_status` as separate values.
