/** Movement module: shipments (CM→lab), lab-to-lab transfers and closing-lab hand-backs; transfer requests. */
import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { labs, users } from '@/server/db/schema/access';
import {
  centralRequestStateEnum,
  flagReasonEnum,
  shipmentKindEnum,
  shipmentStateEnum,
  transferRequestStateEnum,
} from '@/server/db/schema/enums';
import { allocations, items, photos } from '@/server/db/schema/inventory';

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

/**
 * §8 "Shipment or transfer". `transfer_request_id` gets a DEFERRABLE foreign key in 0001_integrity because
 * transfer_requests.resulting_shipment_id points back here.
 */
export const shipments = pgTable(
  'shipments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    kind: shipmentKindEnum('kind').notNull(),
    state: shipmentStateEnum('state').notNull(),
    fromLabId: uuid('from_lab_id').references(() => labs.id),
    toLabId: uuid('to_lab_id').references(() => labs.id),
    createdById: uuid('created_by_id')
      .notNull()
      .references(() => users.id),
    senderId: uuid('sender_id')
      .notNull()
      .references(() => users.id),
    transferRequestId: uuid('transfer_request_id'),
    /** D-030: the Central Manager request this LAB_TO_CENTRAL shipment fulfils (deferrable FK in 0004). */
    centralRequestId: uuid('central_request_id'),
    /** D-029: optional note written at Review (delivery instructions, transport details). Immutable after insert. */
    note: text('note'),
    createdAt: ts('created_at').notNull().defaultNow(),
    shippedAt: ts('shipped_at'),
    completedAt: ts('completed_at'),
    version: integer('version').notNull().default(1),
  },
  (t) => [
    index('shipments_kind_state_idx').on(t.kind, t.state),
    index('shipments_from_lab_idx').on(t.fromLabId),
    index('shipments_to_lab_idx').on(t.toLabId),
    check(
      'shipments_central_to_lab_shape',
      sql`${t.kind} <> 'CENTRAL_TO_LAB' or (${t.fromLabId} is null and ${t.toLabId} is not null)`,
    ),
    check(
      'shipments_lab_to_lab_shape',
      sql`${t.kind} <> 'LAB_TO_LAB' or (${t.fromLabId} is not null and ${t.toLabId} is not null and ${t.fromLabId} <> ${t.toLabId})`,
    ),
    check(
      'shipments_handback_shape',
      sql`${t.kind} <> 'LAB_HANDBACK' or (${t.fromLabId} is not null and ${t.toLabId} is null)`,
    ),
    check(
      'shipments_lab_to_central_shape',
      sql`${t.kind}::text <> 'LAB_TO_CENTRAL' or (${t.fromLabId} is not null and ${t.toLabId} is null and ${t.centralRequestId} is not null)`,
    ),
    check(
      'shipments_reserved_only_for_transfers',
      sql`${t.state} <> 'RESERVED' or ${t.kind}::text in ('LAB_TO_LAB', 'LAB_TO_CENTRAL')`,
    ),
    check(
      'shipments_shipped_when_moving',
      sql`${t.state} = 'RESERVED' or ${t.shippedAt} is not null`,
    ),
    check(
      'shipments_completed_at_matches',
      sql`(${t.state} = 'COMPLETED') = (${t.completedAt} is not null)`,
    ),
    check('shipments_version_positive', sql`${t.version} >= 1`),
    check('shipments_note_length', sql`${t.note} is null or length(${t.note}) <= 500`),
  ],
);

/** One line per allocation moved. Immutable once received (trigger). accepted + flagged ≤ sent; = sent when received. */
export const shipmentLines = pgTable(
  'shipment_lines',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    shipmentId: uuid('shipment_id')
      .notNull()
      .references(() => shipments.id),
    itemId: uuid('item_id')
      .notNull()
      .references(() => items.id),
    allocationId: uuid('allocation_id')
      .notNull()
      .references(() => allocations.id),
    quantitySent: integer('quantity_sent').notNull(),
    quantityAccepted: integer('quantity_accepted').notNull().default(0),
    quantityFlagged: integer('quantity_flagged').notNull().default(0),
    receivedById: uuid('received_by_id').references(() => users.id),
    receivedAt: ts('received_at'),
    flagReason: flagReasonEnum('flag_reason'),
    flagNote: text('flag_note'),
    flagPhotoId: uuid('flag_photo_id').references(() => photos.id),
  },
  (t) => [
    index('shipment_lines_shipment_idx').on(t.shipmentId),
    uniqueIndex('shipment_lines_allocation_unique').on(t.shipmentId, t.allocationId),
    check('shipment_lines_sent_positive', sql`${t.quantitySent} > 0`),
    check(
      'shipment_lines_counts_non_negative',
      sql`${t.quantityAccepted} >= 0 and ${t.quantityFlagged} >= 0`,
    ),
    check(
      'shipment_lines_not_over_received',
      sql`${t.quantityAccepted} + ${t.quantityFlagged} <= ${t.quantitySent}`,
    ),
    check(
      'shipment_lines_received_complete',
      sql`(${t.receivedAt} is null and ${t.quantityAccepted} = 0 and ${t.quantityFlagged} = 0 and ${t.receivedById} is null)
          or (${t.receivedAt} is not null and ${t.receivedById} is not null and ${t.quantityAccepted} + ${t.quantityFlagged} = ${t.quantitySent})`,
    ),
    check(
      'shipment_lines_flag_explained',
      sql`${t.quantityFlagged} = 0 or (${t.flagReason} is not null and length(trim(coalesce(${t.flagNote}, ''))) > 0)`,
    ),
  ],
);

/** FR-10 transfer request header. Line shape pending Q-08 (free text with an optional item reference). */
export const transferRequests = pgTable(
  'transfer_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    labId: uuid('lab_id')
      .notNull()
      .references(() => labs.id),
    requestedById: uuid('requested_by_id')
      .notNull()
      .references(() => users.id),
    reason: text('reason').notNull(),
    state: transferRequestStateEnum('state').notNull().default('WAITING'),
    decisionNote: text('decision_note'),
    decidedById: uuid('decided_by_id').references(() => users.id),
    decidedAt: ts('decided_at'),
    resultingShipmentId: uuid('resulting_shipment_id').references(() => shipments.id),
    createdAt: ts('created_at').notNull().defaultNow(),
    version: integer('version').notNull().default(1),
  },
  (t) => [
    index('transfer_requests_state_idx').on(t.state, t.createdAt),
    index('transfer_requests_lab_idx').on(t.labId),
    check('transfer_requests_reason_present', sql`length(trim(${t.reason})) > 0`),
    check(
      'transfer_requests_decided_fields',
      sql`(${t.state} = 'WAITING') = (${t.decidedAt} is null and ${t.decidedById} is null)`,
    ),
    check(
      'transfer_requests_decline_has_note',
      sql`${t.state} <> 'DECLINED' or length(trim(coalesce(${t.decisionNote}, ''))) > 0`,
    ),
    check('transfer_requests_version_positive', sql`${t.version} >= 1`),
  ],
);

export const transferRequestLines = pgTable(
  'transfer_request_lines',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    transferRequestId: uuid('transfer_request_id')
      .notNull()
      .references(() => transferRequests.id),
    position: integer('position').notNull(),
    description: text('description').notNull(),
    itemId: uuid('item_id').references(() => items.id),
    quantity: integer('quantity').notNull(),
  },
  (t) => [
    uniqueIndex('transfer_request_lines_position_unique').on(t.transferRequestId, t.position),
    check('transfer_request_lines_quantity_positive', sql`${t.quantity} > 0`),
    check('transfer_request_lines_description_present', sql`length(trim(${t.description})) > 0`),
  ],
);

/**
 * D-030: the Central Manager asks one campus for items to come to the Central Store. Asking moves nothing.
 * The campus Lab Manager prepares what is available (all, or fewer with `shortfall_note`) — that creates the
 * LAB_TO_CENTRAL shipment and marks the request ACTIONED in the same transaction. Progress after that is the
 * shipment's state.
 */
export const centralRequests = pgTable(
  'central_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    labId: uuid('lab_id')
      .notNull()
      .references(() => labs.id),
    requestedById: uuid('requested_by_id')
      .notNull()
      .references(() => users.id),
    reason: text('reason').notNull(),
    instructions: text('instructions'),
    state: centralRequestStateEnum('state').notNull().default('WAITING'),
    /** Required when the Lab Manager prepares fewer units than asked for. */
    shortfallNote: text('shortfall_note'),
    actionedById: uuid('actioned_by_id').references(() => users.id),
    actionedAt: ts('actioned_at'),
    resultingShipmentId: uuid('resulting_shipment_id').references(() => shipments.id),
    createdAt: ts('created_at').notNull().defaultNow(),
    version: integer('version').notNull().default(1),
  },
  (t) => [
    index('central_requests_lab_state_idx').on(t.labId, t.state),
    check('central_requests_reason_present', sql`length(trim(${t.reason})) > 0`),
    check('central_requests_reason_length', sql`length(${t.reason}) <= 500`),
    check(
      'central_requests_instructions_length',
      sql`${t.instructions} is null or length(${t.instructions}) <= 500`,
    ),
    check(
      'central_requests_actioned_fields',
      sql`(${t.state} = 'ACTIONED') = (${t.actionedById} is not null and ${t.actionedAt} is not null and ${t.resultingShipmentId} is not null)`,
    ),
    check('central_requests_version_positive', sql`${t.version} >= 1`),
  ],
);

export const centralRequestLines = pgTable(
  'central_request_lines',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    centralRequestId: uuid('central_request_id')
      .notNull()
      .references(() => centralRequests.id),
    itemId: uuid('item_id')
      .notNull()
      .references(() => items.id),
    quantity: integer('quantity').notNull(),
  },
  (t) => [
    uniqueIndex('central_request_lines_item_unique').on(t.centralRequestId, t.itemId),
    check('central_request_lines_quantity_positive', sql`${t.quantity} > 0`),
  ],
);
