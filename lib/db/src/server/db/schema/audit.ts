/** Audit module: audits + lines (FR-16), versioned day-end checklist (FR-18) and day-end records (FR-17). */
import { sql } from 'drizzle-orm';
import {
  check,
  date,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { labs, users } from '@/server/db/schema/access';
import { auditGroupEnum, auditMarkEnum } from '@/server/db/schema/enums';
import { allocations, items, photos } from '@/server/db/schema/inventory';

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

export const audits = pgTable(
  'audits',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    labId: uuid('lab_id')
      .notNull()
      .references(() => labs.id),
    auditDate: date('audit_date', { mode: 'string' }).notNull(),
    startedById: uuid('started_by_id')
      .notNull()
      .references(() => users.id),
    submittedById: uuid('submitted_by_id').references(() => users.id),
    submittedAt: ts('submitted_at'),
    version: integer('version').notNull().default(1),
  },
  (t) => [
    index('audits_lab_date_idx').on(t.labId, t.auditDate),
    check(
      'audits_submitted_fields',
      sql`(${t.submittedAt} is null) = (${t.submittedById} is null)`,
    ),
    check('audits_version_positive', sql`${t.version} >= 1`),
  ],
);

/** Lines are frozen once the audit is submitted (trigger). Mark required at submit (enforced by the service). */
export const auditLines = pgTable(
  'audit_lines',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    auditId: uuid('audit_id')
      .notNull()
      .references(() => audits.id),
    allocationId: uuid('allocation_id')
      .notNull()
      .references(() => allocations.id),
    itemId: uuid('item_id')
      .notNull()
      .references(() => items.id),
    quantity: integer('quantity').notNull(),
    group: auditGroupEnum('group').notNull(),
    studentId: uuid('student_id').references(() => users.id),
    mark: auditMarkEnum('mark'),
    photoId: uuid('photo_id').references(() => photos.id),
  },
  (t) => [
    uniqueIndex('audit_lines_allocation_unique').on(t.auditId, t.allocationId),
    check('audit_lines_quantity_positive', sql`${t.quantity} > 0`),
    check(
      'audit_lines_student_group',
      sql`(${t.group} = 'WITH_STUDENT') = (${t.studentId} is not null)`,
    ),
  ],
);

/**
 * One global checklist, versioned by effective date (FR-18). Versions and their items are append-only.
 * The version in force on day D is the most recently created version with effective_from <= D, so a second
 * save for the same future day simply adds a newer version (nothing is ever updated or deleted).
 */
export const checklistVersions = pgTable(
  'checklist_versions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    effectiveFrom: date('effective_from', { mode: 'string' }).notNull(),
    createdById: uuid('created_by_id')
      .notNull()
      .references(() => users.id),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [index('checklist_versions_effective_idx').on(t.effectiveFrom, t.createdAt)],
);

export const checklistItems = pgTable(
  'checklist_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    versionId: uuid('version_id')
      .notNull()
      .references(() => checklistVersions.id),
    position: integer('position').notNull(),
    label: text('label').notNull(),
  },
  (t) => [
    uniqueIndex('checklist_items_position_unique').on(t.versionId, t.position),
    check('checklist_items_position_positive', sql`${t.position} >= 1`),
    check('checklist_items_label_present', sql`length(trim(${t.label})) between 1 and 200`),
  ],
);

/** One per lab per day (FR-17). Append-only. Keeps the checklist version it used. */
export const dayEndRecords = pgTable(
  'day_end_records',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    labId: uuid('lab_id')
      .notNull()
      .references(() => labs.id),
    day: date('day', { mode: 'string' }).notNull(),
    checklistVersionId: uuid('checklist_version_id')
      .notNull()
      .references(() => checklistVersions.id),
    tickedItemIds: uuid('ticked_item_ids').array().notNull(),
    closedById: uuid('closed_by_id')
      .notNull()
      .references(() => users.id),
    closedAt: ts('closed_at').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('day_end_lab_day_unique').on(t.labId, t.day),
    check('day_end_has_ticks', sql`cardinality(${t.tickedItemIds}) >= 1`),
  ],
);
