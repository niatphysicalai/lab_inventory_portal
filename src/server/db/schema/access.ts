/** Access module: people, sessions, sign-in throttling, campus labs and staff assignment. */
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { accountStatusEnum, labLifecycleEnum, roleEnum } from '@/server/db/schema/enums';

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

/** Staff (email + password) and students (NxtWave SSO). Deactivated, never deleted (no-delete trigger). */
export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    role: roleEnum('role').notNull(),
    name: text('name').notNull(),
    email: text('email'),
    status: accountStatusEnum('status').notNull().default('ACTIVE'),
    passwordHash: text('password_hash'),
    mustChangePassword: boolean('must_change_password').notNull().default(false),
    // Student identity from NxtWave SSO (FR-05): read-only, written only by the SSO adapter.
    ssoSubject: text('sso_subject'),
    studentId: text('student_id'),
    collegeId: text('college_id'),
    collegeName: text('college_name'),
    createdAt: ts('created_at').notNull().defaultNow(),
    deactivatedAt: ts('deactivated_at'),
    version: integer('version').notNull().default(1),
  },
  (t) => [
    uniqueIndex('users_email_unique')
      .on(sql`lower(${t.email})`)
      .where(sql`${t.email} is not null`),
    uniqueIndex('users_sso_subject_unique')
      .on(t.ssoSubject)
      .where(sql`${t.ssoSubject} is not null`),
    // The PRD has one Central Manager: at most one ACTIVE at a time (security audit S10, closes a bootstrap race).
    uniqueIndex('users_one_active_central_manager')
      .on(t.role)
      .where(sql`${t.role} = 'CENTRAL_MANAGER' and ${t.status} = 'ACTIVE'`),
    index('users_role_status_idx').on(t.role, t.status),
    check('users_name_present', sql`length(trim(${t.name})) > 0`),
    check('users_staff_have_email', sql`${t.role} = 'STUDENT' or ${t.email} is not null`),
    check(
      'users_students_have_no_password',
      sql`${t.role} <> 'STUDENT' or ${t.passwordHash} is null`,
    ),
    check(
      'users_students_have_sso_subject',
      sql`${t.role} <> 'STUDENT' or ${t.ssoSubject} is not null`,
    ),
    check('users_staff_have_no_sso_subject', sql`${t.role} = 'STUDENT' or ${t.ssoSubject} is null`),
    check(
      'users_deactivated_at_matches_status',
      sql`(${t.status} = 'DEACTIVATED') = (${t.deactivatedAt} is not null)`,
    ),
    check('users_version_positive', sql`${t.version} >= 1`),
  ],
);

/** Opaque DB-backed sessions (D-015). `id` is SHA-256 of the cookie token. Deletable: sessions are not history. */
export const sessions = pgTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    createdAt: ts('created_at').notNull().defaultNow(),
    expiresAt: ts('expires_at').notNull(),
    lastSeenAt: ts('last_seen_at').notNull().defaultNow(),
    userAgentHash: text('user_agent_hash'),
  },
  (t) => [
    index('sessions_user_idx').on(t.userId),
    check('sessions_id_is_sha256', sql`${t.id} ~ '^[0-9a-f]{64}$'`),
  ],
);

/** Sign-in throttling records (AUTHENTICATION.md §2), shared across autoscale instances. */
export const authAttempts = pgTable(
  'auth_attempts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    emailKey: text('email_key').notNull(),
    ipHash: text('ip_hash').notNull(),
    succeeded: boolean('succeeded').notNull(),
    attemptedAt: ts('attempted_at').notNull().defaultNow(),
  },
  (t) => [
    index('auth_attempts_email_idx').on(t.emailKey, t.attemptedAt),
    index('auth_attempts_ip_idx').on(t.ipHash, t.attemptedAt),
  ],
);

/** Campus labs (FR-02, FR-03). One per college; one Lab Associate per lab; never deleted. */
export const labs = pgTable(
  'labs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    location: text('location').notNull(),
    /** D-029: nullable = SSO college mapping pending (College ID no longer entered on the Create lab form). */
    collegeKey: text('college_key'),
    collegeName: text('college_name').notNull(),
    lifecycle: labLifecycleEnum('lifecycle').notNull().default('ACTIVE'),
    labAssociateId: uuid('lab_associate_id').references(() => users.id),
    instructorId: uuid('instructor_id').references(() => users.id),
    createdAt: ts('created_at').notNull().defaultNow(),
    closingStartedAt: ts('closing_started_at'),
    deactivatedAt: ts('deactivated_at'),
    version: integer('version').notNull().default(1),
  },
  (t) => [
    uniqueIndex('labs_college_key_unique').on(sql`lower(${t.collegeKey})`),
    uniqueIndex('labs_lab_associate_unique')
      .on(t.labAssociateId)
      .where(sql`${t.labAssociateId} is not null`),
    index('labs_instructor_idx').on(t.instructorId),
    index('labs_lifecycle_idx').on(t.lifecycle),
    check('labs_name_present', sql`length(trim(${t.name})) > 0`),
    check(
      'labs_college_key_present',
      sql`${t.collegeKey} is null or length(trim(${t.collegeKey})) > 0`,
    ),
    check(
      'labs_deactivated_at_matches',
      sql`(${t.lifecycle} = 'DEACTIVATED') = (${t.deactivatedAt} is not null)`,
    ),
    check(
      'labs_closing_started_when_not_active',
      sql`${t.lifecycle} = 'ACTIVE' or ${t.closingStartedAt} is not null`,
    ),
    check('labs_version_positive', sql`${t.version} >= 1`),
  ],
);
