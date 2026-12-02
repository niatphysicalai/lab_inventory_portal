/**
 * Read scoping (D-014): permissions shared by several roles (shipment.read, item.history.read, audit.read,
 * studentLog.read, home.read) must never expose other labs' or other people's data.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { auditsRepository } from '@/server/repositories';
import { monitoringService, shipmentsService, stockService } from '@/server/services';
import { allocationsOf, createStock, key, lendToStudent, ok, setup, type Env } from './helpers';

vi.setConfig({ testTimeout: 30_000 });

let env: Env;
beforeEach(async () => {
  env = await setup();
}, 60_000);
afterEach(async () => {
  await env.close();
}, 60_000);

async function stockInLabA(e: Env, name: string, quantity: number) {
  const { item, allocation } = await createStock(e, name, quantity);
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
  return {
    item,
    shipmentId: s.id,
    inLab: (await allocationsOf(e, item.id)).find((a) => a.status === 'IN_LAB')!,
  };
}

describe('read scoping', () => {
  it('lab staff see only their own lab’s shipments', async () => {
    await stockInLabA(env, 'Kit', 2);
    expect((await shipmentsService.list(env.deps, env.ctx.cm, {})).page.total).toBe(1);
    expect((await shipmentsService.list(env.deps, env.ctx.la, {})).page.total).toBe(1);
    expect((await shipmentsService.list(env.deps, env.ctx.la2, {})).page.total).toBe(0);
    await expect(
      shipmentsService.list(env.deps, env.ctx.la2, { labId: env.people.labA.id }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('item history: CM sees all; other lab’s staff see nothing; a student sees only their own lines', async () => {
    const { item, inLab } = await stockInLabA(env, 'Robot', 2);
    await lendToStudent(env, inLab.id, 1, 'WITH_STUDENT');
    const all = await stockService.historyLines(env.deps, env.ctx.cm, item.id, { pageSize: 100 });
    expect(all.page.total).toBeGreaterThanOrEqual(5);
    expect((await stockService.historyLines(env.deps, env.ctx.la2, item.id, {})).page.total).toBe(
      0,
    );
    const la = await stockService.historyLines(env.deps, env.ctx.la, item.id, { pageSize: 100 });
    expect(
      la.data.every((l) => l.fromLabId === env.people.labA.id || l.toLabId === env.people.labA.id),
    ).toBe(true);
    const mine = await stockService.historyLines(env.deps, env.ctx.student, item.id, {
      pageSize: 100,
    });
    expect(mine.data.map((l) => l.eventType)).toEqual(['STUDENT_ACCEPTED']);
  });

  it('audit results are limited to the Lab Associate’s lab', async () => {
    const { item, inLab } = await stockInLabA(env, 'Scope', 1);
    const audit = await env.db.transaction(async (tx) => {
      const a = await auditsRepository.start(
        tx,
        { labId: env.people.labA.id, auditDate: '2026-12-02', startedById: env.people.la.id },
        [
          {
            allocationId: inLab.id,
            itemId: item.id,
            quantity: 1,
            group: 'IN_LAB',
            mark: 'PRESENT',
          },
        ],
      );
      return auditsRepository.submit(tx, a.id, 1, env.people.la.id);
    });
    expect((await monitoringService.audits(env.deps, env.ctx.la, {})).page.total).toBe(1);
    expect((await monitoringService.audits(env.deps, env.ctx.la2, {})).page.total).toBe(0);
    expect(await monitoringService.audit(env.deps, env.ctx.la2, audit.id)).toBeNull();
    expect(await monitoringService.audit(env.deps, env.ctx.cm, audit.id)).not.toBeNull();
  });

  it('student log: students see only themselves; lab staff only students of their labs', async () => {
    const id = env.people.student.id;
    expect(await monitoringService.studentLog(env.deps, env.ctx.cm, id)).not.toBeNull();
    expect(await monitoringService.studentLog(env.deps, env.ctx.la, id)).not.toBeNull(); // student's college is Lab A
    expect(await monitoringService.studentLog(env.deps, env.ctx.la2, id)).toBeNull();
    expect(await monitoringService.studentLog(env.deps, env.ctx.student, id)).not.toBeNull();
    expect(
      await monitoringService.studentLog(env.deps, env.ctx.student, env.people.student2.id),
    ).toBeNull();
  });
});
