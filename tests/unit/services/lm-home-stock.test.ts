/**
 * Lab Manager Home, sidebar counts and lab-scoped Stock (D-030, Agent 2). Runs the real services against PGlite.
 * Other roles' steps (Instructor approval, student hand-over and return) use the shared fixtures in helpers.ts.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { centralRequestLines, centralRequests, dayEndRecords } from '@/server/db/schema';
import { checklistsRepository } from '@/server/repositories';
import { labStockService } from '@/server/services/stock/lab-stock-service';
import { lmHomeService } from '@/server/services/lm/lm-home-service';
import { shipmentsService, transfersService } from '@/server/services';
import { actorOf } from '@/server/services/shared/context';
import { lockLabs, newCorrelationId, transition } from '@/server/services/shared/transition';
import {
  NOW,
  allocationsOf,
  createStock,
  key,
  lendToStudent,
  ok,
  setup,
  type Env,
} from './helpers';

vi.setConfig({ testTimeout: 30_000 });

let env: Env;
beforeEach(async () => {
  env = await setup();
}, 60_000);
afterEach(async () => {
  await env.close();
}, 60_000);

/** Ships `quantity` of a new item from the Central Store to lab A and receives it (In lab). */
async function stockInLabA(name: string, quantity: number, total = quantity, serial?: string) {
  const { item, allocation } = await createStock(env, name, total, 10_000, serial);
  const s = ok(
    await shipmentsService.create(
      env.deps,
      env.ctx.cm,
      {
        toLabId: env.people.labA.id,
        lines: [{ allocationId: allocation.id, expectedVersion: 1, quantity }],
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
        lines: [{ shipmentLineId: s.lines[0]!.id, quantityAccepted: quantity, quantityFlagged: 0 }],
      },
      key(),
    ),
  );
  return { item, inLab: (await allocationsOf(env, item.id)).find((a) => a.status === 'IN_LAB')! };
}

async function startReturn(allocationId: string, labId: string) {
  await env.db.transaction(async (tx) => {
    const lab = (await lockLabs(tx, [labId], 'share')).get(labId)!;
    await transition(tx, {
      action: 'START_RETURN',
      actor: actorOf(env.ctx.student),
      allocationId,
      sourceLab: lab,
      correlationId: newCorrelationId(),
      now: NOW,
    });
  });
}

/** One of each kind of pending work at lab A. */
async function pendingWorkAtLabA() {
  // Hand-over: approved by the Instructor, reserved for the student.
  const robot = await stockInLabA('Robot', 4);
  await lendToStudent(env, robot.inLab.id, 1, 'RESERVED_FOR_STUDENT');
  // Return: the student has given one back.
  const laptop = await stockInLabA('Laptop', 3);
  const withStudent = await lendToStudent(env, laptop.inLab.id, 1, 'WITH_STUDENT');
  await startReturn(withStudent.id, env.people.labA.id);
  // To ship: a transfer to lab B is prepared.
  const kit = await stockInLabA('Sensor kit', 2);
  ok(
    await transfersService.start(
      env.deps,
      env.ctx.cm,
      {
        fromLabId: env.people.labA.id,
        toLabId: env.people.labB.id,
        lines: [{ allocationId: kit.inLab.id, expectedVersion: kit.inLab.version, quantity: 2 }],
      },
      key(),
    ),
  );
  // Incoming: the Central Store has shipped to lab A and nobody has received yet.
  const coming = await createStock(env, 'Router', 6);
  ok(
    await shipmentsService.create(
      env.deps,
      env.ctx.cm,
      {
        toLabId: env.people.labA.id,
        lines: [{ allocationId: coming.allocation.id, expectedVersion: 1, quantity: 6 }],
      },
      key(),
    ),
  );
  // Request from the Central Manager, still waiting.
  const [req] = await env.db
    .insert(centralRequests)
    .values({
      labId: env.people.labA.id,
      requestedById: env.people.cm.id,
      reason: 'Needed at the Central Store',
    })
    .returning();
  await env.db
    .insert(centralRequestLines)
    .values({ centralRequestId: req!.id, itemId: robot.item.id, quantity: 2 });
  return { robot, laptop, kit, coming };
}

describe('Lab Manager Home summary', () => {
  it('shows each kind of pending work for the lab, and nothing for another lab', async () => {
    await pendingWorkAtLabA();
    const a = await lmHomeService.summary(env.deps, env.ctx.la);
    expect(a.today).toBe('2026-12-02');
    expect(a.lab).toMatchObject({ id: env.people.labA.id, lifecycle: 'ACTIVE' });
    expect(a.handover.total).toBe(1);
    expect(a.handover.rows[0]).toMatchObject({
      itemName: 'Robot',
      quantity: 1,
      studentName: env.people.student.name,
      approvedByName: env.people.instructor.name,
    });
    expect(a.returns.total).toBe(1);
    expect(a.returns.rows[0]).toMatchObject({ itemName: 'Laptop', quantity: 1 });
    expect(a.toShip.total).toBe(1);
    expect(a.toShip.rows[0]).toMatchObject({
      to: env.people.labB.name,
      units: 2,
      itemsSummary: 'Sensor kit × 2',
    });
    expect(a.incoming.total).toBe(1);
    expect(a.incoming.rows[0]).toMatchObject({
      from: 'Central Store',
      units: 6,
      itemsSummary: 'Router × 6',
    });
    expect(a.requests.total).toBe(1);
    expect(a.requests.rows[0]).toMatchObject({ units: 2, itemsSummary: 'Robot × 2' });
    expect(a.tasksWaiting).toBe(5);

    // Lab B only sees what is addressed to it: nothing is In transit to it yet (the transfer is not shipped).
    const b = await lmHomeService.summary(env.deps, env.ctx.la2);
    expect(b.lab.id).toBe(env.people.labB.id);
    expect([b.handover, b.incoming, b.requests, b.toShip, b.returns].map((x) => x.total)).toEqual([
      0, 0, 0, 0, 0,
    ]);
    expect(b.tasksWaiting).toBe(0);
  });

  it('sidebar counts equal the Home counts (one definition)', async () => {
    await pendingWorkAtLabA();
    for (const ctx of [env.ctx.la, env.ctx.la2]) {
      const s = await lmHomeService.summary(env.deps, ctx);
      const n = await lmHomeService.navCounts(env.deps, ctx);
      expect(n).toEqual({
        incoming: s.incoming.total,
        requests: s.requests.total,
        toShip: s.toShip.total,
        handover: s.handover.total,
        returns: s.returns.total,
      });
    }
    expect(await lmHomeService.navCounts(env.deps, env.ctx.la)).toEqual({
      incoming: 1,
      requests: 1,
      toShip: 1,
      handover: 1,
      returns: 1,
    });
  });

  it('moves work between cards as it changes: a shipped transfer is incoming for the receiver only', async () => {
    const { kit } = await pendingWorkAtLabA();
    const transfer = (
      await shipmentsService.list(env.deps, env.ctx.la, { labId: env.people.labA.id })
    ).data.find((s) => s.kind === 'LAB_TO_LAB')!;
    ok(
      await transfersService.ship(env.deps, env.ctx.la, transfer.id, { expectedVersion: 1 }, key()),
    );
    expect(kit.item.id).toBeTruthy();
    expect((await lmHomeService.navCounts(env.deps, env.ctx.la)).toShip).toBe(0);
    expect((await lmHomeService.navCounts(env.deps, env.ctx.la2)).incoming).toBe(1);
    expect((await lmHomeService.summary(env.deps, env.ctx.la2)).incoming.rows[0]).toMatchObject({
      from: env.people.labA.name,
      itemsSummary: 'Sensor kit × 2',
    });
  });

  it('day-end: closed only when today’s record exists', async () => {
    const empty = await lmHomeService.summary(env.deps, env.ctx.la);
    expect(empty.dayEnd).toMatchObject({ closed: false, done: 0 });
    const { items } = await checklistsRepository.insertVersion(
      env.db,
      '2026-12-02',
      ['Doors locked', 'Equipment counted', 'Power off'],
      env.people.cm.id,
    );
    const open = await lmHomeService.summary(env.deps, env.ctx.la);
    expect(open.dayEnd).toMatchObject({ total: 3, done: 0, closed: false });
    const [version] = items;
    await env.db.insert(dayEndRecords).values({
      labId: env.people.labA.id,
      day: '2026-12-02',
      checklistVersionId: version!.versionId,
      tickedItemIds: items.map((i) => i.id),
      closedById: env.people.la.id,
    });
    const closed = await lmHomeService.summary(env.deps, env.ctx.la);
    expect(closed.dayEnd).toMatchObject({ total: 3, done: 3, closed: true });
    // Lab B has no record, so it is not closed.
    expect((await lmHomeService.summary(env.deps, env.ctx.la2)).dayEnd.closed).toBe(false);
  });

  it('refuses anyone who is not a Lab Manager with one lab', async () => {
    await expect(lmHomeService.summary(env.deps, env.ctx.cm)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(lmHomeService.navCounts(env.deps, env.ctx.student)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(lmHomeService.navCounts(env.deps, env.ctx.instructor)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });
});

describe('Lab Manager Stock (lab scope)', () => {
  it('lists only this lab’s units; totals never include the Central Store or other labs', async () => {
    // 10 units exist; only 4 were shipped to lab A. 6 stay with the Central Manager.
    const { item } = await stockInLabA('Arduino kit', 4, 10);
    const a = await labStockService.list(env.deps, env.ctx.la, {});
    expect(a.page.total).toBe(1);
    expect(a.data[0]).toMatchObject({
      name: 'Arduino kit',
      totalQuantity: 4,
      availableQuantity: 4,
      itemId: item.id,
    });
    expect(a.data[0]!.allocations.map((x) => x.status)).toEqual(['IN_LAB']);
    // Lab B has none of it.
    const b = await labStockService.list(env.deps, env.ctx.la2, {});
    expect(b.page.total).toBe(0);
    expect(b.data).toEqual([]);
  });

  it('a lab or location in the query can never widen or change the scope', async () => {
    await stockInLabA('Arduino kit', 4);
    const forged = await labStockService.list(env.deps, env.ctx.la2, {
      labId: env.people.labA.id,
      location: env.people.labA.id,
      scopeLabId: env.people.labA.id,
    });
    expect(forged.data).toEqual([]);
  });

  it('shows status, responsible person, student holder and serial; Available counts In lab only', async () => {
    const robot = await stockInLabA('Robot arm', 2);
    await lendToStudent(env, robot.inLab.id, 1, 'WITH_STUDENT');
    const view = await labStockService.list(env.deps, env.ctx.la, {});
    const g = view.data[0]!;
    expect(g.totalQuantity).toBe(2);
    expect(g.availableQuantity).toBe(1);
    const withStudent = g.allocations.find((x) => x.status === 'WITH_STUDENT')!;
    expect(withStudent).toMatchObject({
      quantity: 1,
      responsible: { id: env.people.student.id, role: 'STUDENT' },
      student: { id: env.people.student.id, name: env.people.student.name },
    });
    const inLab = g.allocations.find((x) => x.status === 'IN_LAB')!;
    expect(inLab.responsible.id).toBe(env.people.la.id);
    expect(inLab.student).toBeNull();

    // Status filter: matching 1 of 2, totals still cover the product.
    const filtered = await labStockService.list(env.deps, env.ctx.la, { status: 'WITH_STUDENT' });
    expect(filtered.filtered).toBe(true);
    expect(filtered.data[0]).toMatchObject({ totalQuantity: 2, matchingQuantity: 1 });
    expect(filtered.data[0]!.allocations).toHaveLength(1);
  });

  it('searches by serial or tag and by name; groups serial units at this lab only', async () => {
    await stockInLabA('Servo', 1, 1, 'TAG-A-1');
    const { item } = await createStock(env, 'Servo', 1, 10_000, 'TAG-ELSEWHERE'); // stays at the Central Store
    const bySerial = await labStockService.list(env.deps, env.ctx.la, { q: 'tag-a' });
    expect(bySerial.data).toHaveLength(1);
    expect(bySerial.data[0]).toMatchObject({ serialized: true, matchedBySerial: true });
    expect(bySerial.data[0]!.totalQuantity).toBe(1); // the Central Store unit is not part of this lab
    expect((await labStockService.list(env.deps, env.ctx.la, { q: 'elsewhere' })).data).toEqual([]);
    expect(await labStockService.item(env.deps, env.ctx.la, item.id)).toBeNull();
  });

  it('rejects the Central Store status and anyone who is not a lab’s Lab Manager', async () => {
    await expect(
      labStockService.list(env.deps, env.ctx.la, { status: 'WITH_CENTRAL_MANAGER' }),
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    await expect(labStockService.list(env.deps, env.ctx.cm, {})).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(labStockService.list(env.deps, env.ctx.student, {})).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });
});

describe('Lab Manager item page (lab scope)', () => {
  it('shows this lab’s allocations and only history lines that involve this lab', async () => {
    const { item, inLab } = await stockInLabA('Robot', 3, 5);
    await lendToStudent(env, inLab.id, 1, 'HANDED_OVER');
    const view = (await labStockService.item(env.deps, env.ctx.la, item.id))!;
    expect(view.item).toMatchObject({ id: item.id, name: 'Robot' });
    expect(view.totalQuantityAtLab).toBe(3); // 5 exist; 2 are still in the Central Store
    expect(view.allocations.map((a) => a.status).sort()).toEqual(['HANDED_OVER', 'IN_LAB']);
    const history = await labStockService.itemHistory(env.deps, env.ctx.la, item.id, {
      pageSize: 100,
    });
    expect(history.page.total).toBeGreaterThanOrEqual(3);
    expect(
      history.data.every(
        (l) => l.fromLabId === env.people.labA.id || l.toLabId === env.people.labA.id,
      ),
    ).toBe(true);
    // The Central Store's own STOCK_CREATED line is not at this lab, so it is not shown.
    expect(history.data.some((l) => l.eventType === 'STOCK_CREATED')).toBe(false);
    expect(history.labNames[env.people.labA.id]).toBe(env.people.labA.name);
  });

  it('another lab’s item is not found (item, history, and a malformed id)', async () => {
    const { item } = await stockInLabA('Robot', 3);
    expect(await labStockService.item(env.deps, env.ctx.la2, item.id)).toBeNull();
    expect(await labStockService.item(env.deps, env.ctx.la, 'not-a-uuid')).toBeNull();
    await expect(
      labStockService.itemHistory(env.deps, env.ctx.la2, item.id, {}),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('an item only in the Central Store is not found for any Lab Manager', async () => {
    const { item } = await createStock(env, 'Spare part', 4);
    expect(await labStockService.item(env.deps, env.ctx.la, item.id)).toBeNull();
    expect(await labStockService.item(env.deps, env.ctx.la2, item.id)).toBeNull();
  });

  it('shows a unit moving to or from the lab with where it is going', async () => {
    const kit = await stockInLabA('Sensor kit', 2);
    ok(
      await transfersService.start(
        env.deps,
        env.ctx.cm,
        {
          fromLabId: env.people.labA.id,
          toLabId: env.people.labB.id,
          lines: [{ allocationId: kit.inLab.id, expectedVersion: kit.inLab.version, quantity: 2 }],
        },
        key(),
      ),
    );
    const fromA = (await labStockService.item(env.deps, env.ctx.la, kit.item.id))!;
    expect(fromA.allocations[0]).toMatchObject({
      status: 'RESERVED_FOR_TRANSFER',
      movement: { direction: 'TO', place: env.people.labB.name },
    });
  });
});
