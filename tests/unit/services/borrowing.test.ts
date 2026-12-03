/**
 * Student borrowing with D-030 four-photo hand-over (FR-12 – FR-15, W3, W4). Instructor and Student steps run through
 * the SAME shared services with their own AuthContexts (no role switching; their screens are later modules).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { randomBytes, randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import {
  handoverPhotos,
  historyLines,
  photos,
  problems,
  studentRequests,
} from '@/server/db/schema';
import { monitoringService, shipmentsService } from '@/server/services';
import { borrowingService } from '@/server/services/borrowing/borrowing-service';
import { photosService } from '@/server/services/photos/photos-service';
import { assertDevActAllowed, runDevAct } from '@/server/dev/act-cli';
import { contextFor } from './helpers';
import {
  allocationsOf,
  createStock,
  failsWith,
  key,
  ok,
  setup,
  unitsByStatus,
  type Env,
} from './helpers';
import { expectDbError } from '../../fixtures/db-actors';

vi.setConfig({ testTimeout: 30_000 });

let env: Env;
beforeEach(async () => {
  env = await setup();
}, 60_000);
afterEach(async () => {
  await env.close();
}, 60_000);

/** Puts `quantity` units In lab at Lab A (shipped by the CM, accepted by Lab A's Lab Manager). */
async function stockInLabA(e: Env, name: string, quantity: number, serial?: string) {
  const { item, allocation } = await createStock(e, name, quantity, 10_000, serial);
  const s = ok(
    await shipmentsService.create(
      e.deps,
      e.ctx.cm,
      {
        toLabId: e.people.labA.id,
        lines: [{ allocationId: allocation.id, expectedVersion: 1, quantity }],
      },
      key(),
    ),
  );
  ok(
    await shipmentsService.receive(
      e.deps,
      e.ctx.la,
      s.id,
      {
        expectedVersion: 1,
        lines: [{ shipmentLineId: s.lines[0]!.id, quantityAccepted: quantity, quantityFlagged: 0 }],
      },
      key(),
    ),
  );
  return { item };
}

/** A photo row as if uploaded through POST /photos (bytes differ unless `sha` is given). */
async function photo(
  e: Env,
  step: 'HAND_OVER' | 'RETURN' = 'HAND_OVER',
  uploadedById = e.people.la.id,
  sha = randomBytes(32).toString('hex'),
) {
  const [row] = await e.db
    .insert(photos)
    .values({
      storageKey: `test/${randomUUID()}.jpg`,
      sha256: sha,
      contentType: 'image/jpeg',
      sizeBytes: 1000,
      step,
      uploadedById,
    })
    .returning();
  return row!.id;
}

async function fourPhotos(e: Env, uploadedById = e.people.la.id) {
  return {
    FRONT: await photo(e, 'HAND_OVER', uploadedById),
    BACK: await photo(e, 'HAND_OVER', uploadedById),
    LEFT: await photo(e, 'HAND_OVER', uploadedById),
    RIGHT: await photo(e, 'HAND_OVER', uploadedById),
  };
}

async function request(e: Env, itemId: string, quantity: number, ctx = e.ctx.student) {
  return ok(
    await borrowingService.createRequest(
      e.deps,
      ctx,
      { itemId, quantity, reason: 'Line follower robot' },
      key(),
    ),
  ).requestId;
}

const approve = (e: Env, id: string) =>
  borrowingService.approve(e.deps, e.ctx.instructor, id, {}, key());

async function approved(e: Env, itemId: string, quantity: number) {
  const id = await request(e, itemId, quantity);
  ok(await approve(e, id));
  return id;
}

const inLabA = async (e: Env, itemId: string) =>
  (await allocationsOf(e, itemId))
    .filter((a) => a.status === 'IN_LAB' && a.labId === e.people.labA.id)
    .reduce((s, a) => s + a.quantity, 0);

describe('Example 2: a student borrows 5 sensors', () => {
  it('request → approve → four-photo hand-over → student accepts, with responsibility moving only on acceptance', async () => {
    const { item } = await stockInLabA(env, 'IR line sensor', 20);
    expect(await inLabA(env, item.id)).toBe(20);

    // Student asks for 5 with a reason: nothing is reserved yet (FR-12).
    const id = await request(env, item.id, 5);
    expect(await inLabA(env, item.id)).toBe(20);

    // Instructor approves: exactly 5 become Reserved for student; the Lab Manager stays responsible.
    ok(await approve(env, id));
    expect(await unitsByStatus(env, item.id)).toEqual({ IN_LAB: 15, RESERVED_FOR_STUDENT: 5 });
    const [reserved] = (await allocationsOf(env, item.id)).filter(
      (a) => a.status === 'RESERVED_FOR_STUDENT',
    );
    expect(reserved).toMatchObject({
      responsibleUserId: env.people.la.id,
      studentId: env.people.student.id,
      studentRequestId: id,
    });

    // Not available to others: another student can't ask for more than the 15 left.
    failsWith(
      await borrowingService.createRequest(
        env.deps,
        contextFor(env.people.student2, {
          kind: 'STUDENT_LAB',
          labId: env.people.labA.id,
          labActive: true,
        }),
        { itemId: item.id, quantity: 16, reason: 'Another robot' },
        key(),
      ),
      'VALIDATION_FAILED',
    );

    // The Lab Manager sees it under Ready to hand over with the details they need.
    const queue = await borrowingService.list(env.deps, env.ctx.la, { view: 'handover' });
    expect(queue.count).toBe(1);
    expect(queue.items[0]).toMatchObject({
      id,
      quantity: 5,
      reason: 'Line follower robot',
      student: { id: env.people.student.id, name: 'Test Student' },
      instructor: { id: env.people.instructor.id },
      item: { id: item.id, name: 'IR line sensor' },
    });
    expect(queue.items[0]!.approvedAt).not.toBeNull();

    // Hand over with four photos.
    const four = await fourPhotos(env);
    const result = ok(
      await borrowingService.handOver(env.deps, env.ctx.la, id, { photos: four }, key()),
    );
    expect(result).toEqual({ requestId: id, quantity: 5, status: 'HANDED_OVER' });
    expect(await unitsByStatus(env, item.id)).toEqual({ IN_LAB: 15, HANDED_OVER: 5 });
    const handed = (await allocationsOf(env, item.id)).find((a) => a.status === 'HANDED_OVER')!;
    expect(handed.responsibleUserId).toBe(env.people.la.id); // LM stays responsible until the student accepts

    // Four evidence rows, history line carries the front photo; the task leaves the queue.
    const evidence = await env.db
      .select()
      .from(handoverPhotos)
      .where(eq(handoverPhotos.studentRequestId, id));
    expect(evidence.map((p) => [p.position, p.photoId]).sort()).toEqual(
      Object.entries(four).sort(),
    );
    const lines = await env.db
      .select()
      .from(historyLines)
      .where(eq(historyLines.studentRequestId, id));
    expect(lines.map((l) => l.eventType).sort()).toEqual([
      'HANDED_OVER',
      'REQUEST_APPROVED_RESERVED',
    ]);
    expect(lines.find((l) => l.eventType === 'HANDED_OVER')!.photoId).toBe(four.FRONT);
    expect((await borrowingService.list(env.deps, env.ctx.la, { view: 'handover' })).count).toBe(0);
    const waiting = await borrowingService.list(env.deps, env.ctx.la, { view: 'awaiting' });
    expect(waiting.items.map((r) => r.id)).toEqual([id]);

    // The student accepts: With student, the student is responsible; the lab's available stock stays 15 (−5).
    ok(await borrowingService.studentAccept(env.deps, env.ctx.student, id, {}, key()));
    expect(await unitsByStatus(env, item.id)).toEqual({ IN_LAB: 15, WITH_STUDENT: 5 });
    const held = (await allocationsOf(env, item.id)).find((a) => a.status === 'WITH_STUDENT')!;
    expect(held.responsibleUserId).toBe(env.people.student.id);
    expect(await inLabA(env, item.id)).toBe(15);
    expect((await borrowingService.list(env.deps, env.ctx.la, { view: 'awaiting' })).count).toBe(0);

    // Detail shows the four photos and the history.
    const detail = (await borrowingService.detail(env.deps, env.ctx.la, id))!;
    expect(Object.keys(detail.handoverPhotos).sort()).toEqual(['BACK', 'FRONT', 'LEFT', 'RIGHT']);
    // (The test clock is fixed, so all three lines share one time; compare as a set.)
    expect(detail.history.map((h) => h.eventType).sort()).toEqual([
      'HANDED_OVER',
      'REQUEST_APPROVED_RESERVED',
      'STUDENT_ACCEPTED',
    ]);
    expect(detail.responsible).toEqual({ id: env.people.student.id, name: 'Test Student' });
    // Another lab's Lab Manager can't see it.
    expect(await borrowingService.detail(env.deps, env.ctx.la2, id)).toBeNull();
  });
});

describe('hand-over refusals (nothing changes)', () => {
  it('needs all four photos, distinct images, the Lab Manager’s own unused photos, the right lab and an approved request', async () => {
    const { item } = await stockInLabA(env, 'Ultrasonic sensor', 10);
    const id = await approved(env, item.id, 2);
    const four = await fourPhotos(env);
    const unchanged = async () =>
      expect(await unitsByStatus(env, item.id)).toEqual({ IN_LAB: 8, RESERVED_FOR_STUDENT: 2 });

    // Three photos.
    const three = { FRONT: four.FRONT, BACK: four.BACK, LEFT: four.LEFT };
    const err = failsWith(
      await borrowingService.handOver(env.deps, env.ctx.la, id, { photos: three }, key()),
      'PHOTO_REQUIRED',
    );
    expect(err?.message).toContain('Right side');
    await unchanged();

    // The same photo id in two positions.
    failsWith(
      await borrowingService.handOver(
        env.deps,
        env.ctx.la,
        id,
        { photos: { ...four, RIGHT: four.FRONT } },
        key(),
      ),
      'VALIDATION_FAILED',
    );

    // The same image (same SHA-256) uploaded twice.
    const sha = randomBytes(32).toString('hex');
    const twinA = await photo(env, 'HAND_OVER', env.people.la.id, sha);
    const twinB = await photo(env, 'HAND_OVER', env.people.la.id, sha);
    const dup = failsWith(
      await borrowingService.handOver(
        env.deps,
        env.ctx.la,
        id,
        { photos: { ...four, LEFT: twinA, RIGHT: twinB } },
        key(),
      ),
      'VALIDATION_FAILED',
    );
    expect(dup?.message).toContain('same image');

    // A photo uploaded by another person.
    const foreign = await photo(env, 'HAND_OVER', env.people.la2.id);
    failsWith(
      await borrowingService.handOver(
        env.deps,
        env.ctx.la,
        id,
        { photos: { ...four, BACK: foreign } },
        key(),
      ),
      'VALIDATION_FAILED',
    );

    // A photo of the wrong step.
    const returnPhoto = await photo(env, 'RETURN');
    failsWith(
      await borrowingService.handOver(
        env.deps,
        env.ctx.la,
        id,
        { photos: { ...four, BACK: returnPhoto } },
        key(),
      ),
      'VALIDATION_FAILED',
    );

    // Another lab's Lab Manager: "not found".
    failsWith(
      await borrowingService.handOver(
        env.deps,
        env.ctx.la2,
        id,
        { photos: await fourPhotos(env, env.people.la2.id) },
        key(),
      ),
      'NOT_FOUND',
    );
    // Instructor and student can't hand over.
    failsWith(
      await borrowingService.handOver(env.deps, env.ctx.instructor, id, { photos: four }, key()),
      'FORBIDDEN',
    );
    await unchanged();
    expect(await env.db.select().from(handoverPhotos)).toHaveLength(0);

    // Photos reused from another request: the first hand-over succeeds, reuse on a second request is refused.
    ok(await borrowingService.handOver(env.deps, env.ctx.la, id, { photos: four }, key()));
    const second = await approved(env, item.id, 1);
    const reuse = await fourPhotos(env);
    failsWith(
      await borrowingService.handOver(
        env.deps,
        env.ctx.la,
        second,
        { photos: { ...reuse, LEFT: four.LEFT } },
        key(),
      ),
      'VALIDATION_FAILED',
    );
    // A hand-over of an already handed-over request is refused.
    failsWith(
      await borrowingService.handOver(env.deps, env.ctx.la, id, { photos: reuse }, key()),
      'ITEM_CHANGED',
    );
  });

  it('refuses a request that is not approved yet or was rejected', async () => {
    const { item } = await stockInLabA(env, 'Servo motor', 5);
    const waiting = await request(env, item.id, 1);
    failsWith(
      await borrowingService.handOver(
        env.deps,
        env.ctx.la,
        waiting,
        { photos: await fourPhotos(env) },
        key(),
      ),
      'TRANSITION_NOT_ALLOWED',
    );
    // Rejection needs a note and reserves nothing.
    failsWith(
      await borrowingService.reject(env.deps, env.ctx.instructor, waiting, { note: '  ' }, key()),
      'VALIDATION_FAILED',
    );
    ok(
      await borrowingService.reject(
        env.deps,
        env.ctx.instructor,
        waiting,
        { note: 'Please ask in class first.' },
        key(),
      ),
    );
    const [row] = await env.db
      .select()
      .from(studentRequests)
      .where(eq(studentRequests.id, waiting));
    expect(row).toMatchObject({ status: 'REJECTED', decisionNote: 'Please ask in class first.' });
    expect(await unitsByStatus(env, item.id)).toEqual({ IN_LAB: 5 });
    failsWith(
      await borrowingService.handOver(
        env.deps,
        env.ctx.la,
        waiting,
        { photos: await fourPhotos(env) },
        key(),
      ),
      'TRANSITION_NOT_ALLOWED',
    );
    // A decided request can't be approved afterwards.
    failsWith(await approve(env, waiting), 'ITEM_CHANGED');
  });
});

describe('concurrency: the first action wins', () => {
  it('two hand-overs of the same request: one succeeds, the other is told it changed', async () => {
    const { item } = await stockInLabA(env, 'Motor driver', 4);
    const id = await approved(env, item.id, 2);
    const [a, b] = [await fourPhotos(env), await fourPhotos(env)];
    const results = await Promise.all([
      borrowingService.handOver(env.deps, env.ctx.la, id, { photos: a }, key()),
      borrowingService.handOver(env.deps, env.ctx.la, id, { photos: b }, key()),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    const loser = results.find((r) => !r.ok);
    expect(loser && !loser.ok && loser.error.code).toBe('ITEM_CHANGED');
    expect(await unitsByStatus(env, item.id)).toEqual({ IN_LAB: 2, HANDED_OVER: 2 });
    expect(await env.db.select().from(handoverPhotos)).toHaveLength(4);
  });

  it('two approvals competing for the last units: the first wins, the second reserves nothing', async () => {
    const { item } = await stockInLabA(env, 'Raspberry Pi camera', 3);
    const first = await request(env, item.id, 2);
    const other = contextFor(env.people.student2, {
      kind: 'STUDENT_LAB',
      labId: env.people.labA.id,
      labActive: true,
    });
    const second = await request(env, item.id, 2, other);
    const results = await Promise.all([approve(env, first), approve(env, second)]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    const loser = results.find((r) => !r.ok);
    expect(loser && !loser.ok && loser.error.code).toBe('ITEM_CHANGED');
    expect(await unitsByStatus(env, item.id)).toEqual({ IN_LAB: 1, RESERVED_FOR_STUDENT: 2 });
    const statuses = (await env.db.select().from(studentRequests)).map((r) => r.status).sort();
    expect(statuses).toEqual(['APPROVED', 'WAITING']);
  });

  it('approval reserves across several In lab allocations', async () => {
    // Two deliveries of the same item make two In lab allocations at Lab A.
    const { item, allocation } = await createStock(env, 'Jumper wires', 4);
    for (const [quantity, version] of [
      [3, 1],
      [1, 2],
    ] as const) {
      const s = ok(
        await shipmentsService.create(
          env.deps,
          env.ctx.cm,
          {
            toLabId: env.people.labA.id,
            lines: [{ allocationId: allocation.id, expectedVersion: version, quantity }],
          },
          key(),
        ),
      );
      ok(
        await shipmentsService.receive(
          env.deps,
          env.ctx.la,
          s.id,
          {
            expectedVersion: 1,
            lines: [
              { shipmentLineId: s.lines[0]!.id, quantityAccepted: quantity, quantityFlagged: 0 },
            ],
          },
          key(),
        ),
      );
    }
    expect((await allocationsOf(env, item.id)).filter((a) => a.status === 'IN_LAB')).toHaveLength(
      2,
    );
    const id = await approved(env, item.id, 4);
    expect(await unitsByStatus(env, item.id)).toEqual({ RESERVED_FOR_STUDENT: 4 });
    ok(
      await borrowingService.handOver(
        env.deps,
        env.ctx.la,
        id,
        { photos: await fourPhotos(env) },
        key(),
      ),
    );
    expect(await unitsByStatus(env, item.id)).toEqual({ HANDED_OVER: 4 });
    // One history line per changed allocation, each with the front photo.
    const lines = (
      await env.db.select().from(historyLines).where(eq(historyLines.studentRequestId, id))
    ).filter((l) => l.eventType === 'HANDED_OVER');
    expect(lines).toHaveLength(2);
  });
});

describe('returns', () => {
  async function withStudent(e: Env, quantity = 2) {
    const { item } = await stockInLabA(e, 'Robot arm kit', 5);
    const id = await approved(e, item.id, quantity);
    const four = await fourPhotos(e);
    ok(await borrowingService.handOver(e.deps, e.ctx.la, id, { photos: four }, key()));
    ok(await borrowingService.studentAccept(e.deps, e.ctx.student, id, {}, key()));
    return { item, id, four };
  }

  it('student returns, Lab Manager accepts with one photo: In lab, Lab Manager responsible, request closed', async () => {
    const { item, id } = await withStudent(env);
    // Only the student who holds it can start the return.
    failsWith(
      await borrowingService.startReturn(
        env.deps,
        contextFor(env.people.student2, {
          kind: 'STUDENT_LAB',
          labId: env.people.labA.id,
          labActive: true,
        }),
        id,
        {},
        key(),
      ),
      'NOT_FOUND',
    );
    ok(await borrowingService.startReturn(env.deps, env.ctx.student, id, {}, key()));
    const returned = (await allocationsOf(env, item.id)).find((a) => a.status === 'RETURNED')!;
    expect(returned.responsibleUserId).toBe(env.people.student.id); // student stays responsible

    const list = await borrowingService.list(env.deps, env.ctx.la, { view: 'returns' });
    expect(list.items.map((r) => r.id)).toEqual([id]);
    expect(list.items[0]!.handedOverAt).not.toBeNull();
    const detail = (await borrowingService.detail(env.deps, env.ctx.la, id))!;
    expect(Object.keys(detail.handoverPhotos)).toHaveLength(4); // shown during return inspection

    // No photo → refused; a hand-over photo can't be used as the return photo.
    failsWith(
      await borrowingService.acceptReturn(env.deps, env.ctx.la, id, {}, key()),
      'VALIDATION_FAILED',
    );
    failsWith(
      await borrowingService.acceptReturn(
        env.deps,
        env.ctx.la,
        id,
        { photoId: await photo(env, 'HAND_OVER') },
        key(),
      ),
      'VALIDATION_FAILED',
    );
    const returnPhoto = await photo(env, 'RETURN');
    ok(
      await borrowingService.acceptReturn(
        env.deps,
        env.ctx.la,
        id,
        { photoId: returnPhoto, note: 'All parts present.' },
        key(),
      ),
    );
    expect(await unitsByStatus(env, item.id)).toEqual({ IN_LAB: 5 });
    const back = (await allocationsOf(env, item.id)).filter((a) => a.status === 'IN_LAB');
    expect(back.every((a) => a.responsibleUserId === env.people.la.id)).toBe(true);
    const [row] = await env.db.select().from(studentRequests).where(eq(studentRequests.id, id));
    expect(row!.status).toBe('CLOSED');
    const accepted = (
      await env.db.select().from(historyLines).where(eq(historyLines.studentRequestId, id))
    ).find((l) => l.eventType === 'RETURN_ACCEPTED')!;
    expect(accepted).toMatchObject({ photoId: returnPhoto, note: 'All parts present.' });
    expect((await borrowingService.list(env.deps, env.ctx.la, { view: 'returns' })).count).toBe(0);
  });

  it('a missing or damaged return is recorded with note and photo, shows in Problems, and does not change status (Q-03)', async () => {
    const { item, id } = await withStudent(env, 1);
    ok(await borrowingService.startReturn(env.deps, env.ctx.student, id, {}, key()));

    failsWith(
      await borrowingService.recordReturnProblem(
        env.deps,
        env.ctx.la,
        id,
        { reason: 'DAMAGED', note: ' ', photoId: await photo(env, 'RETURN') },
        key(),
      ),
      'VALIDATION_FAILED',
    );
    const evidence = await photo(env, 'RETURN');
    const r = ok(
      await borrowingService.recordReturnProblem(
        env.deps,
        env.ctx.la,
        id,
        { reason: 'DAMAGED', note: 'Gripper cracked.', photoId: evidence },
        key(),
      ),
    );
    expect(r.problemIds).toHaveLength(1);

    // Status and responsibility unchanged (Q-03 undecided): still Returned, student responsible.
    const a = (await allocationsOf(env, item.id)).find((x) => x.status === 'RETURNED')!;
    expect(a.responsibleUserId).toBe(env.people.student.id);
    const [problem] = await env.db.select().from(problems);
    expect(problem).toMatchObject({
      source: 'RETURN_MISSING_OR_DAMAGED',
      labId: env.people.labA.id,
      photoId: evidence,
      note: 'Damaged: Gripper cracked.',
    });
    const line = (
      await env.db.select().from(historyLines).where(eq(historyLines.id, problem!.historyLineId))
    )[0]!;
    expect(line).toMatchObject({
      eventType: 'RETURN_PROBLEM_RECORDED',
      fromStatus: 'RETURNED',
      toStatus: 'RETURNED',
      studentRequestId: id,
    });

    // Visible to the Central Manager on Problems.
    const cm = await monitoringService.problems(env.deps, env.ctx.cm, {});
    expect(cm.data.map((p) => p.source)).toContain('RETURN_MISSING_OR_DAMAGED');

    // Recorded once; the list marks it.
    failsWith(
      await borrowingService.recordReturnProblem(
        env.deps,
        env.ctx.la,
        id,
        { reason: 'MISSING', note: 'Again', photoId: await photo(env, 'RETURN') },
        key(),
      ),
      'ITEM_CHANGED',
    );
    const list = await borrowingService.list(env.deps, env.ctx.la, { view: 'returns' });
    expect(list.items[0]!.problemRecorded).toBe(true);
  });
});

describe('evidence is permanent', () => {
  it('handover photo rows cannot be updated or deleted (trigger)', async () => {
    const { item } = await stockInLabA(env, 'Lidar', 1, 'LID-0001');
    const id = await approved(env, item.id, 1);
    ok(
      await borrowingService.handOver(
        env.deps,
        env.ctx.la,
        id,
        { photos: await fourPhotos(env) },
        key(),
      ),
    );
    const [row] = await env.db.select().from(handoverPhotos).limit(1);
    await expectDbError(
      env.db.update(handoverPhotos).set({ position: 'BACK' }).where(eq(handoverPhotos.id, row!.id)),
      '23001',
    );
    await expectDbError(
      env.db.delete(handoverPhotos).where(eq(handoverPhotos.id, row!.id)),
      '23001',
    );
  });

  it('back and side photos are readable only in scope (handover evidence counts for photo access)', async () => {
    const { item } = await stockInLabA(env, 'Depth camera', 1, 'CAM-0001');
    const id = await approved(env, item.id, 1);
    const four = await fourPhotos(env);
    ok(await borrowingService.handOver(env.deps, env.ctx.la, id, { photos: four }, key()));
    const store = { put: async () => {}, get: async () => new Uint8Array([1, 2, 3]) };
    expect(await photosService.get(env.deps, env.ctx.instructor, store, four.BACK)).not.toBeNull();
    expect(await photosService.get(env.deps, env.ctx.cm, store, four.LEFT)).not.toBeNull();
    expect(await photosService.get(env.deps, env.ctx.la2, store, four.RIGHT)).toBeNull();
  });
});

describe('development-only command (D-030 §5)', () => {
  it('refuses production, a missing ALLOW_DEV_SEED and an https origin', () => {
    expect(() => assertDevActAllowed({ NODE_ENV: 'production', ALLOW_DEV_SEED: '1' })).toThrow();
    expect(() => assertDevActAllowed({ NODE_ENV: 'development' })).toThrow(/ALLOW_DEV_SEED/);
    expect(() =>
      assertDevActAllowed({
        NODE_ENV: 'development',
        ALLOW_DEV_SEED: '1',
        APP_ORIGIN: 'https://example.org',
      }),
    ).toThrow(/https/);
    expect(() =>
      assertDevActAllowed({ NODE_ENV: 'development', ALLOW_DEV_SEED: '1' }),
    ).not.toThrow();
  });

  it('runs the same services as the fictional student and Instructor', async () => {
    const { item } = await stockInLabA(env, 'Gear motor', 6);
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      await runDevAct(env.deps, [
        'request',
        '--student',
        'sso-1',
        '--item',
        'Gear motor',
        '--qty',
        '2',
        '--reason',
        'Demo',
      ]);
      const [req] = await env.db.select().from(studentRequests);
      expect(req).toMatchObject({
        status: 'WAITING',
        quantity: 2,
        studentId: env.people.student.id,
      });
      await runDevAct(env.deps, ['approve', req!.id]);
      expect(await unitsByStatus(env, item.id)).toEqual({ IN_LAB: 4, RESERVED_FOR_STUDENT: 2 });
      ok(
        await borrowingService.handOver(
          env.deps,
          env.ctx.la,
          req!.id,
          { photos: await fourPhotos(env) },
          key(),
        ),
      );
      await runDevAct(env.deps, ['accept', req!.id]);
      expect(await unitsByStatus(env, item.id)).toEqual({ IN_LAB: 4, WITH_STUDENT: 2 });
      await runDevAct(env.deps, ['return', req!.id]);
      expect(await unitsByStatus(env, item.id)).toEqual({ IN_LAB: 4, RETURNED: 2 });
      // An unknown Instructor email is refused.
      await expect(
        runDevAct(env.deps, ['reject', req!.id, '--as', 'nobody@example.org', '--note', 'x']),
      ).rejects.toThrow();
    } finally {
      log.mockRestore();
    }
  });
});
