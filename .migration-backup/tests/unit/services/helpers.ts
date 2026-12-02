/**
 * Test-only setup for service tests: a fresh PGlite database with every migration, real people and labs,
 * and real AuthContexts built from the permissions contract. Nothing here ships in production code.
 * Other roles' steps (Lab Associate, Instructor, Student) run through the SAME services and state machine
 * with their own contexts — there is no role switching or bypass (SYSTEM_ARCHITECTURE §8).
 */
import { expect } from 'vitest';
import { randomUUID } from 'node:crypto';
import type { AuthContext } from '@/contracts/auth/context';
import { ROLE_PERMISSIONS } from '@/contracts/auth/permissions';
import type { Role } from '@/contracts/domain/enums';
import { studentRequests } from '@/server/db/schema';
import { allocationsRepository, type AllocationRow } from '@/server/repositories';
import type { CommandResult, ServiceDeps } from '@/server/services';
import { stockService } from '@/server/services';
import { actorOf } from '@/server/services/shared/context';
import { lockLabs, newCorrelationId, transition } from '@/server/services/shared/transition';
import { createTestDb } from '../../fixtures/test-db';
import { insertActors } from '../../fixtures/db-actors';

/** 2026-12-02 12:00 IST. */
export const NOW = new Date('2026-12-02T06:30:00.000Z');

export function contextFor(
  user: { id: string; role: Role; name: string },
  scope: AuthContext['labScope'],
): AuthContext {
  return {
    userId: user.id,
    role: user.role,
    name: user.name,
    sessionId: `test-${user.id}`,
    labScope: scope,
    permissions: new Set(ROLE_PERMISSIONS[user.role]),
    requestId: `req-${randomUUID()}`,
  };
}

export async function setup() {
  const { db, close } = await createTestDb();
  const people = await insertActors(db);
  let now = NOW;
  const logs: unknown[] = [];
  const deps: ServiceDeps = { db, clock: () => now, log: (e) => logs.push(e) };
  const ctx = {
    cm: contextFor(people.cm, { kind: 'ALL' }),
    la: contextFor(people.la, { kind: 'LABS', labIds: [people.labA.id] }),
    la2: contextFor(people.la2, { kind: 'LABS', labIds: [people.labB.id] }),
    instructor: contextFor(people.instructor, {
      kind: 'LABS',
      labIds: [people.labA.id, people.labB.id],
    }),
    student: contextFor(people.student, {
      kind: 'STUDENT_LAB',
      labId: people.labA.id,
      labActive: true,
    }),
  };
  return {
    db,
    deps,
    people,
    ctx,
    logs,
    close,
    setNow: (d: Date) => {
      now = d;
    },
  };
}

export type Env = Awaited<ReturnType<typeof setup>>;

export const key = () => randomUUID();

export function ok<T>(
  r: CommandResult<T> | { ok: true; data: T } | { ok: false; error: unknown },
): T {
  if (!r.ok)
    throw new Error(`Expected success, got ${JSON.stringify((r as { error: unknown }).error)}`);
  return r.data;
}

export function failsWith<T>(r: CommandResult<T>, code: string) {
  expect(r.ok, `expected ${code}`).toBe(false);
  if (!r.ok) expect(r.error.code).toBe(code);
  return r.ok ? undefined : r.error;
}

/** Creates one item With Central Manager through the real stock service. */
export async function createStock(
  env: Env,
  name: string,
  quantity: number,
  unitCostPaise = 10_000,
  serialOrTag?: string,
) {
  const item = ok(
    await stockService.createItem(
      env.deps,
      env.ctx.cm,
      { name, quantity, unitCostPaise, ...(serialOrTag ? { serialOrTag } : {}) },
      key(),
    ),
  );
  const [allocation] = await allocationsRepository.listByItem(env.db, item.id);
  return { item, allocation: allocation! };
}

export async function allocationsOf(env: Env, itemId: string): Promise<AllocationRow[]> {
  return allocationsRepository.listByItem(env.db, itemId);
}

export async function unitsByStatus(env: Env, itemId: string) {
  return allocationsRepository.quantitiesByStatus(env.db, itemId);
}

/**
 * Puts In lab stock with a student through the real state machine (T-06 Instructor, T-09 LA with a photo,
 * T-10 Student). Borrowing services are a later milestone; this fixture calls the shared engine directly.
 */
export async function lendToStudent(
  env: Env,
  allocationId: string,
  quantity: number,
  until: 'RESERVED_FOR_STUDENT' | 'HANDED_OVER' | 'WITH_STUDENT',
) {
  const { db, people, ctx } = env;
  const alloc = (await allocationsRepository.findById(db, allocationId))!;
  const [request] = await db
    .insert(studentRequests)
    .values({
      studentId: people.student.id,
      labId: alloc.labId!,
      itemId: alloc.itemId,
      quantity,
      reason: 'Project work',
      status: 'APPROVED',
      instructorId: people.instructor.id,
      decidedAt: NOW,
    })
    .returning();
  const photoId = await insertPhoto(env, 'HAND_OVER');
  return db.transaction(async (tx) => {
    const labs = await lockLabs(tx, [alloc.labId!], 'share');
    const lab = labs.get(alloc.labId!)!;
    const reserved = await transition(tx, {
      action: 'APPROVE_FOR_STUDENT',
      actor: actorOf(ctx.instructor),
      allocationId,
      quantity,
      sourceLab: lab,
      studentRequest: { id: request!.id, studentId: people.student.id, labId: lab.id },
      correlationId: newCorrelationId(),
      now: NOW,
    });
    if (until === 'RESERVED_FOR_STUDENT') return reserved.moved;
    const handed = await transition(tx, {
      action: 'HAND_OVER',
      actor: actorOf(ctx.la),
      allocationId: reserved.moved.id,
      evidence: { photoId },
      sourceLab: lab,
      correlationId: newCorrelationId(),
      now: NOW,
    });
    if (until === 'HANDED_OVER') return handed.moved;
    const withStudent = await transition(tx, {
      action: 'STUDENT_ACCEPT',
      actor: actorOf(ctx.student),
      allocationId: handed.moved.id,
      sourceLab: lab,
      correlationId: newCorrelationId(),
      now: NOW,
    });
    return withStudent.moved;
  });
}

export async function insertPhoto(env: Env, step: 'FLAG' | 'HAND_OVER' | 'RETURN' | 'AUDIT') {
  const { photos } = await import('@/server/db/schema');
  const [row] = await env.db
    .insert(photos)
    .values({
      storageKey: `test/${randomUUID()}.jpg`,
      sha256: 'a'.repeat(64),
      contentType: 'image/jpeg',
      sizeBytes: 1000,
      step,
      uploadedById: env.people.la.id,
    })
    .returning();
  return row!.id;
}
