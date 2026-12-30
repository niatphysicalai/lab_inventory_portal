/** Borrowing module (shared foundation for the Student and Instructor milestones): student requests. */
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
import { photoPositionEnum, requestStatusEnum } from '@/server/db/schema/enums';
import { items, photos } from '@/server/db/schema/inventory';

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

/** FR-12/13. Reason required; Instructor note required on rejection. */
export const studentRequests = pgTable(
  'student_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    studentId: uuid('student_id')
      .notNull()
      .references(() => users.id),
    labId: uuid('lab_id')
      .notNull()
      .references(() => labs.id),
    itemId: uuid('item_id')
      .notNull()
      .references(() => items.id),
    quantity: integer('quantity').notNull(),
    reason: text('reason').notNull(),
    status: requestStatusEnum('status').notNull().default('WAITING'),
    instructorId: uuid('instructor_id').references(() => users.id),
    decisionNote: text('decision_note'),
    createdAt: ts('created_at').notNull().defaultNow(),
    decidedAt: ts('decided_at'),
    dueAt: ts('due_at'),
    version: integer('version').notNull().default(1),
  },
  (t) => [
    index('student_requests_lab_status_idx').on(t.labId, t.status),
    index('student_requests_student_idx').on(t.studentId),
    check('student_requests_quantity_positive', sql`${t.quantity} > 0`),
    check('student_requests_reason_present', sql`length(trim(${t.reason})) > 0`),
    check(
      'student_requests_reject_has_note',
      sql`${t.status} <> 'REJECTED' or length(trim(coalesce(${t.decisionNote}, ''))) > 0`,
    ),
    check(
      'student_requests_decided_at',
      sql`${t.status} in ('WAITING', 'CANCELLED') or ${t.decidedAt} is not null`,
    ),
    check('student_requests_version_positive', sql`${t.version} >= 1`),
  ],
);

/**
 * D-030: four handover photos (front, back, left, right) per handed-over student request. A student request is
 * one item line, so this is "four photos per item line"; a serialized item is its own request line, so each unit
 * gets its own four. Append-only (trigger in 0004): evidence is never edited or deleted.
 */
export const handoverPhotos = pgTable(
  'handover_photos',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    studentRequestId: uuid('student_request_id')
      .notNull()
      .references(() => studentRequests.id),
    photoId: uuid('photo_id')
      .notNull()
      .references(() => photos.id),
    position: photoPositionEnum('position').notNull(),
    attachedById: uuid('attached_by_id')
      .notNull()
      .references(() => users.id),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('handover_photos_request_position_unique').on(t.studentRequestId, t.position),
    uniqueIndex('handover_photos_photo_unique').on(t.photoId),
  ],
);

export const returnPhotos = pgTable(
  'return_photos',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    studentRequestId: uuid('student_request_id')
      .notNull()
      .references(() => studentRequests.id),
    photoId: uuid('photo_id')
      .notNull()
      .references(() => photos.id),
    position: photoPositionEnum('position').notNull(),
    attachedById: uuid('attached_by_id')
      .notNull()
      .references(() => users.id),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('return_photos_request_position_unique').on(t.studentRequestId, t.position),
    uniqueIndex('return_photos_photo_unique').on(t.photoId),
  ],
);
