/**
 * Inventory module: items (catalogue), allocations (tracking unit: one status + one responsible person, D-010),
 * append-only history and photo evidence.
 */
import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { labs, users } from '@/server/db/schema/access';
import { audits } from '@/server/db/schema/audit';
import { studentRequests } from '@/server/db/schema/borrowing';
import {
  historyEventTypeEnum,
  inventoryStatusEnum,
  photoContentTypeEnum,
  photoStepEnum,
} from '@/server/db/schema/enums';
import { shipments } from '@/server/db/schema/movement';

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

/** PRD "Item". `total_quantity` must always equal the sum of its allocations (deferred trigger). */
export const items = pgTable(
  'items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    unitCostPaise: bigint('unit_cost_paise', { mode: 'number' }).notNull(),
    serialOrTag: text('serial_or_tag'),
    imageUrl: text('image_url'),
    isConsumable: boolean('is_consumable').notNull().default(false),
    extra: jsonb('extra').$type<Record<string, string>>().notNull().default({}),
    totalQuantity: integer('total_quantity').notNull(),
    createdById: uuid('created_by_id')
      .notNull()
      .references(() => users.id),
    createdAt: ts('created_at').notNull().defaultNow(),
    version: integer('version').notNull().default(1),
  },
  (t) => [
    uniqueIndex('items_serial_or_tag_unique')
      .on(sql`lower(${t.serialOrTag})`)
      .where(sql`${t.serialOrTag} is not null`),
    index('items_name_idx').on(t.name),
    check('items_name_present', sql`length(trim(${t.name})) > 0`),
    check('items_unit_cost_non_negative', sql`${t.unitCostPaise} >= 0`),
    check('items_total_quantity_positive', sql`${t.totalQuantity} > 0`),
    // A serial or tag number identifies one physical unit (Q-24 to confirm).
    check('items_serial_is_single_unit', sql`${t.serialOrTag} is null or ${t.totalQuantity} = 1`),
    check(
      'items_serial_not_blank',
      sql`${t.serialOrTag} is null or length(trim(${t.serialOrTag})) > 0`,
    ),
    check('items_extra_is_object', sql`jsonb_typeof(${t.extra}) = 'object'`),
    check('items_version_positive', sql`${t.version} >= 1`),
  ],
);

/**
 * A quantity of one item with exactly ONE status and ONE responsible person.
 * Status-shape CHECKs below; holder-role validation and quantity conservation are triggers (0001_integrity).
 */
export const allocations = pgTable(
  'allocations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    itemId: uuid('item_id')
      .notNull()
      .references(() => items.id),
    quantity: integer('quantity').notNull(),
    status: inventoryStatusEnum('status').notNull(),
    responsibleUserId: uuid('responsible_user_id')
      .notNull()
      .references(() => users.id),
    labId: uuid('lab_id').references(() => labs.id),
    destinationLabId: uuid('destination_lab_id').references(() => labs.id),
    shipmentId: uuid('shipment_id').references(() => shipments.id),
    studentRequestId: uuid('student_request_id').references(() => studentRequests.id),
    studentId: uuid('student_id').references(() => users.id),
    updatedAt: ts('updated_at').notNull().defaultNow(),
    version: integer('version').notNull().default(1),
  },
  (t) => [
    index('allocations_lab_status_idx').on(t.labId, t.status),
    index('allocations_destination_idx').on(t.destinationLabId),
    index('allocations_item_idx').on(t.itemId),
    index('allocations_responsible_idx').on(t.responsibleUserId),
    index('allocations_status_idx').on(t.status),
    index('allocations_shipment_idx').on(t.shipmentId),
    check('allocations_quantity_positive', sql`${t.quantity} > 0`),
    check('allocations_version_positive', sql`${t.version} >= 1`),
    check(
      'allocations_with_cm_shape',
      sql`${t.status} <> 'WITH_CENTRAL_MANAGER' or (${t.labId} is null and ${t.destinationLabId} is null and ${t.studentId} is null)`,
    ),
    check(
      'allocations_in_lab_shape',
      sql`${t.status} <> 'IN_LAB' or (${t.labId} is not null and ${t.destinationLabId} is null and ${t.studentId} is null)`,
    ),
    check(
      'allocations_reserved_for_student_shape',
      sql`${t.status} <> 'RESERVED_FOR_STUDENT' or ${t.labId} is not null`,
    ),
    check(
      'allocations_student_held_shape',
      sql`${t.status} not in ('HANDED_OVER', 'WITH_STUDENT', 'RETURNED') or (${t.labId} is not null and ${t.studentId} is not null)`,
    ),
    check(
      'allocations_student_responsible',
      sql`${t.status} not in ('WITH_STUDENT', 'RETURNED') or ${t.responsibleUserId} = ${t.studentId}`,
    ),
    check(
      'allocations_handed_over_lab_responsible',
      sql`${t.status} <> 'HANDED_OVER' or ${t.responsibleUserId} <> ${t.studentId}`,
    ),
    check(
      'allocations_reserved_for_transfer_shape',
      // D-030: a transfer reserves for another lab; a Central Manager request reserves for the Central Store
      // (no destination lab). Either way the allocation belongs to a shipment.
      sql`${t.status} <> 'RESERVED_FOR_TRANSFER' or (${t.labId} is not null and ${t.shipmentId} is not null)`,
    ),
    check(
      'allocations_in_transit_shape',
      sql`${t.status} <> 'IN_TRANSIT' or ((${t.labId} is not null or ${t.destinationLabId} is not null) and ${t.labId} is distinct from ${t.destinationLabId})`,
    ),
  ],
);

/** Evidence photos (§8). Append-only. `storage_key` is a driver-independent relative key, never a URL or path. */
export const photos = pgTable(
  'photos',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    storageKey: text('storage_key').notNull(),
    sha256: text('sha256').notNull(),
    contentType: photoContentTypeEnum('content_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    step: photoStepEnum('step').notNull(),
    uploadedById: uuid('uploaded_by_id')
      .notNull()
      .references(() => users.id),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('photos_storage_key_unique').on(t.storageKey),
    check('photos_sha256_format', sql`${t.sha256} ~ '^[0-9a-f]{64}$'`),
    check('photos_size_positive', sql`${t.sizeBytes} > 0`),
    check(
      'photos_storage_key_relative',
      sql`${t.storageKey} !~ '^(/|[a-zA-Z]:|[a-zA-Z][a-zA-Z0-9+.-]*://)' and ${t.storageKey} !~ '(^|/)\\.\\.(/|$)' and length(${t.storageKey}) between 1 and 512`,
    ),
  ],
);

/** FR-20 history: one line per change of hands or status. Append-only (triggers + no repository update/delete). */
export const historyLines = pgTable(
  'history_lines',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    occurredAt: ts('occurred_at').notNull().defaultNow(),
    eventType: historyEventTypeEnum('event_type').notNull(),
    actorId: uuid('actor_id')
      .notNull()
      .references(() => users.id),
    itemId: uuid('item_id')
      .notNull()
      .references(() => items.id),
    allocationId: uuid('allocation_id')
      .notNull()
      .references(() => allocations.id),
    quantity: integer('quantity').notNull(),
    fromStatus: inventoryStatusEnum('from_status'),
    toStatus: inventoryStatusEnum('to_status'),
    fromResponsibleId: uuid('from_responsible_id').references(() => users.id),
    toResponsibleId: uuid('to_responsible_id').references(() => users.id),
    fromLabId: uuid('from_lab_id').references(() => labs.id),
    toLabId: uuid('to_lab_id').references(() => labs.id),
    note: text('note'),
    photoId: uuid('photo_id').references(() => photos.id),
    shipmentId: uuid('shipment_id').references(() => shipments.id),
    studentRequestId: uuid('student_request_id').references(() => studentRequests.id),
    auditId: uuid('audit_id').references(() => audits.id),
    correlationId: uuid('correlation_id').notNull(),
  },
  (t) => [
    index('history_item_time_idx').on(t.itemId, t.occurredAt),
    index('history_allocation_idx').on(t.allocationId),
    index('history_request_idx').on(t.studentRequestId),
    index('history_from_lab_idx').on(t.fromLabId),
    index('history_to_lab_idx').on(t.toLabId),
    index('history_correlation_idx').on(t.correlationId),
    check('history_quantity_positive', sql`${t.quantity} > 0`),
    check('history_has_a_status', sql`${t.fromStatus} is not null or ${t.toStatus} is not null`),
  ],
);
