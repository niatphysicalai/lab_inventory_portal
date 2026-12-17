import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  allocations,
  checklistItems,
  checklistVersions,
  dayEndRecords,
  items,
  labs,
  users,
} from '@/server/db/schema';
import { itemsRepository, labsRepository, usersRepository } from '@/server/repositories';
import { createTestDb, type TestDb } from '../../fixtures/test-db';
import { expectDbError, insertActors, type Actors } from '../../fixtures/db-actors';

let db: TestDb;
let close: () => Promise<void>;
let a: Actors;

beforeAll(async () => {
  ({ db, close } = await createTestDb());
  a = await insertActors(db);
}, 60_000);
afterAll(() => close());

const central = (cmId: string) => ({
  status: 'WITH_CENTRAL_MANAGER' as const,
  responsibleUserId: cmId,
  labId: null,
  destinationLabId: null,
  shipmentId: null,
  studentRequestId: null,
  studentId: null,
});

describe('uniqueness', () => {
  it('refuses a duplicate staff email, case-insensitively', async () => {
    await expectDbError(
      db.insert(users).values({ role: 'INSTRUCTOR', name: 'Copy', email: 'CM@Example.org' }),
      '23505',
    );
  });

  it('refuses a second lab for the same college, case-insensitively', async () => {
    await expectDbError(
      labsRepository.insert(db, {
        name: 'Lab A2',
        location: 'X',
        collegeKey: 'col-a',
        collegeName: 'College A',
      }),
      '23505',
    );
  });

  it('allows only one lab per Lab Manager, but an Instructor may cover many labs', async () => {
    await expectDbError(
      db
        .update(labs)
        .set({ labAssociateId: a.la.id, version: a.labB.version + 1 })
        .where(eq(labs.id, a.labB.id)),
      '23505',
    );
    expect(a.labA.instructorId).toBe(a.labB.instructorId);
  });

  it('refuses a repeated serial or tag number, case-insensitively', async () => {
    await db.transaction((tx) =>
      itemsRepository.insertWithAllocation(
        tx,
        {
          name: 'Pi',
          unitCostPaise: 845000,
          serialOrTag: 'RPI-1',
          totalQuantity: 1,
          createdById: a.cm.id,
        },
        central(a.cm.id),
      ),
    );
    await expectDbError(
      db.transaction((tx) =>
        itemsRepository.insertWithAllocation(
          tx,
          {
            name: 'Pi again',
            unitCostPaise: 845000,
            serialOrTag: 'rpi-1',
            totalQuantity: 1,
            createdById: a.cm.id,
          },
          central(a.cm.id),
        ),
      ),
      '23505',
    );
  });

  it('allows one day-end record per lab per day', async () => {
    const { version, items: list } = await db.transaction(async (tx) => {
      const [v] = await tx
        .insert(checklistVersions)
        .values({ effectiveFrom: '2026-01-01', createdById: a.cm.id })
        .returning();
      const rows = await tx
        .insert(checklistItems)
        .values([{ versionId: v!.id, position: 1, label: 'Lights off' }])
        .returning();
      return { version: v!, items: rows };
    });
    const record = {
      labId: a.labA.id,
      day: '2026-02-01',
      checklistVersionId: version.id,
      tickedItemIds: list.map((i) => i.id),
      closedById: a.la.id,
    };
    await db.insert(dayEndRecords).values(record);
    await expectDbError(db.insert(dayEndRecords).values(record), '23505');
  });
});

describe('checks and role rules', () => {
  it('rejects zero or negative quantities and negative money', async () => {
    await expectDbError(
      db
        .insert(items)
        .values({ name: 'Bad', unitCostPaise: 100, totalQuantity: 0, createdById: a.cm.id }),
      '23514',
    );
    await expectDbError(
      db
        .insert(items)
        .values({ name: 'Bad', unitCostPaise: -1, totalQuantity: 1, createdById: a.cm.id }),
      '23514',
    );
  });

  it('treats a serial or tag number as one physical unit', async () => {
    await expectDbError(
      db.insert(items).values({
        name: 'Two with one serial',
        unitCostPaise: 1,
        serialOrTag: 'S-2',
        totalQuantity: 2,
        createdById: a.cm.id,
      }),
      '23514',
    );
  });

  it('stores money exactly as integer paise (no floating point)', async () => {
    const { item } = await db.transaction((tx) =>
      itemsRepository.insertWithAllocation(
        tx,
        {
          name: 'Precise',
          unitCostPaise: 123456789012,
          serialOrTag: null,
          totalQuantity: 1,
          createdById: a.cm.id,
        },
        central(a.cm.id),
      ),
    );
    expect((await itemsRepository.findById(db, item.id))?.unitCostPaise).toBe(123456789012);
  });

  it('email is optional for everyone; NIAT IDs are unique case-insensitively and never blank', async () => {
    await db.insert(users).values({
      role: 'STUDENT',
      name: 'S',
      niatId: 'N-S',
      email: 's@example.org',
      passwordHash: 'h',
    });
    // users_staff_have_email was dropped (0006): staff may have no email.
    await db.insert(users).values({ role: 'LAB_ASSOCIATE', name: 'No email', niatId: 'N-NOMAIL' });
    await db.insert(users).values({ role: 'INSTRUCTOR', name: 'No email 2', niatId: 'N-NOMAIL-2' });
    await expectDbError(
      db.insert(users).values({ role: 'INSTRUCTOR', name: 'Dup', niatId: 'n-nomail' }),
      '23505',
      'users_niat_id_unique',
    );
    await expectDbError(
      db.insert(users).values({ role: 'STUDENT', name: 'Dup', niatId: 'n-la-a' }),
      '23505',
      'users_niat_id_unique',
    );
    await expectDbError(
      db.insert(users).values({ role: 'LAB_ASSOCIATE', name: 'Blank', niatId: '   ' }),
      '23514',
      'users_niat_id_nonempty',
    );
    // A given email must still be unique.
    await expectDbError(
      db.insert(users).values({ role: 'LAB_ASSOCIATE', name: 'Dup mail', email: 'S@example.org' }),
      '23505',
      'users_email_unique',
    );
  });

  it('only lets a Lab Manager be a lab manager, and an Instructor be an instructor', async () => {
    await expectDbError(
      labsRepository
        .insert(db, { name: 'L', location: 'L', collegeKey: 'COL-X', collegeName: 'X' })
        .then((lab) =>
          labsRepository.assignStaff(db, lab.id, lab.version, {
            labAssociateId: a.instructor.id,
            instructorId: null,
          }),
        ),
      '23514',
      'WRONG_ROLE',
    );
  });

  it('never changes a person’s role', async () => {
    await expectDbError(
      db
        .update(users)
        .set({ role: 'INSTRUCTOR', version: a.la2.version + 1 })
        .where(eq(users.id, a.la2.id)),
      '23514',
      'ROLE_IMMUTABLE',
    );
  });

  it('requires a valid status shape and a holder that fits the status', async () => {
    const make = (patch: Partial<typeof allocations.$inferInsert>) =>
      db.transaction(async (tx) => {
        const [item] = await tx
          .insert(items)
          .values({ name: 'Shape', unitCostPaise: 1, totalQuantity: 1, createdById: a.cm.id })
          .returning();
        await tx
          .insert(allocations)
          .values({ itemId: item!.id, quantity: 1, ...central(a.cm.id), ...patch });
      });
    await expectDbError(make({ status: 'IN_LAB' }), '23514'); // In lab needs a lab
    await expectDbError(make({ status: 'IN_LAB', labId: a.labA.id }), '23514', 'WRONG_HOLDER'); // CM can't hold In lab
    await expectDbError(
      make({
        status: 'WITH_STUDENT',
        labId: a.labA.id,
        studentId: a.student.id,
        responsibleUserId: a.la.id,
      }),
      '23514',
    ); // student must be responsible
    await expectDbError(
      make({ status: 'WITH_CENTRAL_MANAGER', responsibleUserId: a.la.id }),
      '23514',
      'WRONG_HOLDER',
    );
    await expectDbError(
      make({
        status: 'IN_TRANSIT',
        labId: a.labA.id,
        destinationLabId: a.labA.id,
        responsibleUserId: a.la.id,
      }),
      '23514',
    ); // nowhere to go
    await make({
      status: 'WITH_STUDENT',
      labId: a.labA.id,
      studentId: a.student.id,
      responsibleUserId: a.student.id,
    }); // valid
  });

  it('requires the version to advance on every update (optimistic concurrency token)', async () => {
    await expectDbError(
      db.update(labs).set({ name: 'Same version' }).where(eq(labs.id, a.labA.id)),
      '23514',
      'VERSION_NOT_ADVANCED',
    );
  });

  it('closes a day only when every checklist item is ticked', async () => {
    const [v] = await db
      .insert(checklistVersions)
      .values({ effectiveFrom: '2026-03-01', createdById: a.cm.id })
      .returning();
    const rows = await db
      .insert(checklistItems)
      .values([
        { versionId: v!.id, position: 1, label: 'One' },
        { versionId: v!.id, position: 2, label: 'Two' },
      ])
      .returning();
    await expectDbError(
      db.insert(dayEndRecords).values({
        labId: a.labB.id,
        day: '2026-03-02',
        checklistVersionId: v!.id,
        tickedItemIds: [rows[0]!.id],
        closedById: a.la2.id,
      }),
      '23514',
      'CHECKLIST_INCOMPLETE',
    );
  });

  it('upserts students from SSO without duplicates', async () => {
    const first = await db.transaction((tx) =>
      usersRepository.upsertStudentFromSso(tx, {
        subject: 'sso-new',
        name: 'New',
        email: null,
        studentId: 'S1',
        collegeId: 'COL-B',
        collegeName: 'College B',
      }),
    );
    const again = await db.transaction((tx) =>
      usersRepository.upsertStudentFromSso(tx, {
        subject: 'sso-new',
        name: 'New Name',
        email: null,
        studentId: 'S1',
        collegeId: 'COL-B',
        collegeName: 'College B',
      }),
    );
    expect(again.id).toBe(first.id);
    expect(again.name).toBe('New Name');
  });
});
