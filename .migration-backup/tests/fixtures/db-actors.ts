/** Test-only people and labs inserted straight into a test database (never used by production code). */
import { expect } from 'vitest';
import { labs, users } from '@/server/db/schema';
import { dbErrorCode } from '@/server/repositories/types';
import type { TestDb } from './test-db';

export async function insertActors(db: TestDb) {
  const [cm, la, la2, instructor, student, student2] = await db
    .insert(users)
    .values([
      { role: 'CENTRAL_MANAGER', name: 'Test CM', email: 'cm@example.org' },
      { role: 'LAB_ASSOCIATE', name: 'Test LA A', email: 'la.a@example.org' },
      { role: 'LAB_ASSOCIATE', name: 'Test LA B', email: 'la.b@example.org' },
      { role: 'INSTRUCTOR', name: 'Test Instructor', email: 'ins@example.org' },
      { role: 'STUDENT', name: 'Test Student', ssoSubject: 'sso-1', collegeId: 'COL-A' },
      { role: 'STUDENT', name: 'Test Student 2', ssoSubject: 'sso-2', collegeId: 'COL-A' },
    ])
    .returning();
  const [labA, labB] = await db
    .insert(labs)
    .values([
      {
        name: 'Lab A',
        location: 'A',
        collegeKey: 'COL-A',
        collegeName: 'College A',
        labAssociateId: la!.id,
        instructorId: instructor!.id,
      },
      {
        name: 'Lab B',
        location: 'B',
        collegeKey: 'COL-B',
        collegeName: 'College B',
        labAssociateId: la2!.id,
        instructorId: instructor!.id,
      },
    ])
    .returning();
  return {
    cm: cm!,
    la: la!,
    la2: la2!,
    instructor: instructor!,
    student: student!,
    student2: student2!,
    labA: labA!,
    labB: labB!,
  };
}

export type Actors = Awaited<ReturnType<typeof insertActors>>;

/** Asserts that a database operation fails with a given SQLSTATE (and optionally a message fragment). */
export async function expectDbError(op: Promise<unknown>, code: string, fragment?: string) {
  let caught: unknown;
  try {
    await op;
  } catch (e) {
    caught = e;
  }
  expect(caught, 'expected the database to refuse this').toBeDefined();
  expect(dbErrorCode(caught)).toBe(code);
  if (fragment) {
    const text = String(
      (caught as { cause?: { message?: string } }).cause?.message ?? (caught as Error).message,
    );
    expect(text).toContain(fragment);
  }
}
