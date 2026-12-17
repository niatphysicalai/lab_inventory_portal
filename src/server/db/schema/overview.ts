/** Overview + system: problems (FR-22), alerts (§9), idempotency keys (D-013). */
import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { labs, users } from '@/server/db/schema/access';
import { problemSourceEnum } from '@/server/db/schema/enums';
import { allocations, historyLines, items, photos } from '@/server/db/schema/inventory';

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

/** Append-only. A resolution lifecycle is pending Q-02/Q-31, so there are no status columns yet. */
export const problems = pgTable(
  'problems',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    source: problemSourceEnum('source').notNull(),
    labId: uuid('lab_id').references(() => labs.id),
    itemId: uuid('item_id')
      .notNull()
      .references(() => items.id),
    allocationId: uuid('allocation_id')
      .notNull()
      .references(() => allocations.id),
    quantity: integer('quantity').notNull(),
    reportedById: uuid('reported_by_id')
      .notNull()
      .references(() => users.id),
    reportedAt: ts('reported_at').notNull().defaultNow(),
    note: text('note'),
    photoId: uuid('photo_id').references(() => photos.id),
    historyLineId: uuid('history_line_id')
      .notNull()
      .references(() => historyLines.id),
  },
  (t) => [
    index('problems_reported_idx').on(t.reportedAt),
    index('problems_lab_source_idx').on(t.labId, t.source),
    check('problems_quantity_positive', sql`${t.quantity} > 0`),
  ],
);

/** Append-only resolutions for Problems (one resolution per problem). */
export const problemResolutions = pgTable(
  'problem_resolutions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    problemId: uuid('problem_id')
      .notNull()
      .references(() => problems.id),
    resolutionKind: text('resolution_kind').notNull(),
    note: text('note').notNull(),
    resolvedById: uuid('resolved_by_id')
      .notNull()
      .references(() => users.id),
    resolvedAt: ts('resolved_at').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('problem_resolutions_problem_unique').on(t.problemId),
    check(
      'problem_resolutions_kind_valid',
      sql`${t.resolutionKind} in ('REPAIRED', 'WRITTEN_OFF', 'DISMISSED')`,
    ),
    check('problem_resolutions_note_present', sql`length(trim(${t.note})) > 0`),
  ],
);

/** Home-screen alerts (§9). Read/dismiss behaviour pending Q-30. */
export const alerts = pgTable(
  'alerts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    recipientId: uuid('recipient_id')
      .notNull()
      .references(() => users.id),
    type: text('type').notNull(),
    subjectType: text('subject_type').notNull(),
    subjectId: uuid('subject_id').notNull(),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [index('alerts_recipient_idx').on(t.recipientId, t.createdAt)],
);

/** Duplicate-request protection (D-013): one stored response per (user, key) for 24 h. */
export const idempotencyKeys = pgTable(
  'idempotency_keys',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    key: text('key').notNull(),
    requestHash: text('request_hash').notNull(),
    responseStatus: integer('response_status'),
    responseBody: jsonb('response_body'),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.key] }),
    index('idempotency_created_idx').on(t.createdAt),
    check('idempotency_key_length', sql`length(${t.key}) between 8 and 200`),
  ],
);
