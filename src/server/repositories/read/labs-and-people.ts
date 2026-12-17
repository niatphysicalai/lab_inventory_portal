/**
 * Read models for labs, closure progress and staff (FR-02 – FR-04, FR-19, W8, W10). Read-only.
 * Added in the backend phase at backend-engineer's request (see docs/HANDOFF.md).
 */
import { and, asc, eq, ilike, inArray, or, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { InventoryStatus, LabLifecycle } from '@/contracts/domain/enums';
import { allocations, labs, studentRequests, users } from '@/server/db/schema';
import type { AllocationRow } from '@/server/repositories/inventory/allocations';
import type { DbExecutor } from '@/server/repositories/types';

export interface LabSummaryRecord {
  id: string;
  name: string;
  collegeKey: string | null;
  collegeName: string;
  location: string;
  lifecycle: LabLifecycle;
  labAssociate: { id: string; name: string } | null;
  instructor: { id: string; name: string } | null;
  itemCount: number;
  latestAuditDate: string | null;
  dayClosedToday: boolean;
  closingStartedAt: Date | null;
  deactivatedAt: Date | null;
  version: number;
}

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

/** Lab rows with staff names, units held, latest submitted audit and whether `today` is closed. */
export async function listLabSummaries(
  db: DbExecutor,
  filter: { lifecycle?: LabLifecycle; q?: string; ids?: string[] },
  today: string,
): Promise<LabSummaryRecord[]> {
  const la = alias(users, 'la');
  const ins = alias(users, 'ins');
  const conditions: (SQL | undefined)[] = [
    filter.lifecycle ? eq(labs.lifecycle, filter.lifecycle) : undefined,
    filter.q
      ? or(
          ilike(labs.name, `%${escapeLike(filter.q)}%`),
          ilike(labs.collegeName, `%${escapeLike(filter.q)}%`),
        )
      : undefined,
    filter.ids
      ? inArray(labs.id, filter.ids.length ? filter.ids : ['00000000-0000-0000-0000-000000000000'])
      : undefined,
  ];
  const where = conditions.filter((c): c is SQL => !!c);
  const rows = await db
    .select({
      lab: labs,
      laName: la.name,
      insName: ins.name,
      itemCount:
        sql<number>`coalesce((select sum(a.quantity) from allocations a where a.lab_id = "labs"."id"), 0)`.mapWith(
          Number,
        ),
      latestAuditDate: sql<
        string | null
      >`(select max(au.audit_date)::text from audits au where au.lab_id = "labs"."id" and au.submitted_at is not null)`,
      dayClosedToday: sql<boolean>`exists (select 1 from day_end_records d where d.lab_id = "labs"."id" and d.day = ${today})`,
    })
    .from(labs)
    .leftJoin(la, eq(la.id, labs.labAssociateId))
    .leftJoin(ins, eq(ins.id, labs.instructorId))
    .where(where.length ? and(...where) : undefined)
    .orderBy(asc(labs.name));
  return rows.map(({ lab, laName, insName, itemCount, latestAuditDate, dayClosedToday }) => ({
    id: lab.id,
    name: lab.name,
    collegeKey: lab.collegeKey,
    collegeName: lab.collegeName,
    location: lab.location,
    lifecycle: lab.lifecycle,
    labAssociate: lab.labAssociateId && laName ? { id: lab.labAssociateId, name: laName } : null,
    instructor: lab.instructorId && insName ? { id: lab.instructorId, name: insName } : null,
    itemCount,
    latestAuditDate,
    dayClosedToday: Boolean(dayClosedToday),
    closingStartedAt: lab.closingStartedAt,
    deactivatedAt: lab.deactivatedAt,
    version: lab.version,
  }));
}

/**
 * What still ties a lab to stock or borrowing (input to domain closureBlockers):
 * units whose lab is this lab (any status), units on their way to it, and open student requests.
 */
export async function closureState(db: DbExecutor, labId: string) {
  const held = await db
    .select({
      status: allocations.status,
      units: sql<number>`sum(${allocations.quantity})`.mapWith(Number),
    })
    .from(allocations)
    .where(eq(allocations.labId, labId))
    .groupBy(allocations.status);
  const [incoming] = await db
    .select({ units: sql<number>`coalesce(sum(${allocations.quantity}), 0)`.mapWith(Number) })
    .from(allocations)
    .where(
      and(
        eq(allocations.destinationLabId, labId),
        inArray(allocations.status, ['IN_TRANSIT', 'RESERVED_FOR_TRANSFER']),
      ),
    );
  const [open] = await db
    .select({ n: sql<number>`count(*)`.mapWith(Number) })
    .from(studentRequests)
    .where(
      and(
        eq(studentRequests.labId, labId),
        inArray(studentRequests.status, ['WAITING', 'APPROVED', 'HANDED_OVER']),
      ),
    );
  return {
    heldByStatus: Object.fromEntries(held.map((h) => [h.status, h.units])) as Partial<
      Record<InventoryStatus, number>
    >,
    incomingUnits: incoming?.units ?? 0,
    openStudentRequests: open?.n ?? 0,
  };
}

/**
 * Allocations a person is responsible for that belong to a lab (Q-12 decision 2026-12-02: everything the old
 * Lab Associate holds for that lab, in any status, including In transit or Flagged where they are the sender).
 */
export async function allocationsHeldFor(
  db: DbExecutor,
  userId: string,
  labId: string,
): Promise<AllocationRow[]> {
  return db
    .select()
    .from(allocations)
    .where(and(eq(allocations.responsibleUserId, userId), eq(allocations.labId, labId)))
    .orderBy(asc(allocations.id));
}

export async function activeCentralManagerIds(db: DbExecutor): Promise<string[]> {
  const rows = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.role, 'CENTRAL_MANAGER'), eq(users.status, 'ACTIVE')))
    .orderBy(asc(users.createdAt));
  return rows.map((r) => r.id);
}

export interface StaffRecord {
  id: string;
  name: string;
  niatId: string;
  email: string | null;
  role: 'LAB_ASSOCIATE' | 'INSTRUCTOR';
  status: 'ACTIVE' | 'DEACTIVATED';
  labs: { id: string; name: string }[];
  responsibleUnits: number;
  version: number;
}

/** Lab Associates and Instructors (the people the CM manages, FR-04), with their labs and units held. */
export async function listStaff(
  db: DbExecutor,
  filter: {
    role?: 'LAB_ASSOCIATE' | 'INSTRUCTOR';
    status?: 'ACTIVE' | 'DEACTIVATED';
    q?: string;
    id?: string;
  },
): Promise<StaffRecord[]> {
  const conditions: (SQL | undefined)[] = [
    inArray(users.role, filter.role ? [filter.role] : ['LAB_ASSOCIATE', 'INSTRUCTOR']),
    filter.status ? eq(users.status, filter.status) : undefined,
    filter.id ? eq(users.id, filter.id) : undefined,
    filter.q
      ? or(
          ilike(users.name, `%${escapeLike(filter.q)}%`),
          ilike(users.niatId, `%${escapeLike(filter.q)}%`),
          ilike(users.email, `%${escapeLike(filter.q)}%`),
        )
      : undefined,
  ];
  const people = await db
    .select({
      user: users,
      // Explicit table names: Drizzle leaves columns unqualified in a single-table select.
      responsibleUnits:
        sql<number>`coalesce((select sum(a.quantity) from allocations a where a.responsible_user_id = "users"."id"), 0)`.mapWith(
          Number,
        ),
    })
    .from(users)
    .where(and(...conditions.filter((c): c is SQL => !!c)))
    .orderBy(asc(users.name));
  const ids = people.map((p) => p.user.id);
  const labRows = ids.length
    ? await db
        .select({ id: labs.id, name: labs.name, la: labs.labAssociateId, ins: labs.instructorId })
        .from(labs)
        .where(or(inArray(labs.labAssociateId, ids), inArray(labs.instructorId, ids)))
        .orderBy(asc(labs.name))
    : [];
  return people.map(({ user, responsibleUnits }) => ({
    id: user.id,
    name: user.name,
    niatId: user.niatId ?? '',
    email: user.email ?? null,
    role: user.role as 'LAB_ASSOCIATE' | 'INSTRUCTOR',
    status: user.status,
    labs: labRows
      .filter((l) => l.la === user.id || l.ins === user.id)
      .map((l) => ({ id: l.id, name: l.name })),
    responsibleUnits,
    version: user.version,
  }));
}
