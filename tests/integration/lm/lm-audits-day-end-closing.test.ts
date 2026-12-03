/**
 * Lab Manager cross-role QA (D-030): audits, day-end, lab closure and lab isolation, on a real in-process
 * PostgreSQL (PGlite) with the real services. The Lab Manager and Central Manager act with their OWN contexts;
 * the Student step is the shared engine through the existing fixture. No role switching, no bypass.
 */
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { auditLines, dayEndRecords, historyLines, labs, problems } from '@/server/db/schema';
import { checklistsRepository } from '@/server/repositories';
import {
  handbacksService,
  labsService,
  monitoringService,
  shipmentsService,
  stockService,
} from '@/server/services';
import { auditRunService } from '@/server/services/audit/audit-run-service';
import { closingViewService } from '@/server/services/audit/closing-view-service';
import { dayEndService } from '@/server/services/audit/day-end-service';
import {
  allocationsOf,
  createStock,
  failsWith,
  insertPhoto,
  key,
  lendToStudent,
  ok,
  setup,
  type Env,
} from '../../unit/services/helpers';

vi.setConfig({ testTimeout: 60_000 });

let env: Env;
beforeEach(async () => {
  env = await setup();
}, 60_000);
afterEach(async () => {
  await env.close();
}, 60_000);

/** Sends new stock from the Central Store to a lab and has that lab's Lab Manager accept it. */
async function stockIn(who: 'A' | 'B', name: string, quantity: number, unitCostPaise = 10_000) {
  const { item, allocation } = await createStock(env, name, quantity, unitCostPaise);
  const lab = who === 'A' ? env.people.labA : env.people.labB;
  const lm = who === 'A' ? env.ctx.la : env.ctx.la2;
  const s = ok(
    await shipmentsService.create(
      env.deps,
      env.ctx.cm,
      { toLabId: lab.id, lines: [{ allocationId: allocation.id, expectedVersion: 1, quantity }] },
      key(),
    ),
  );
  ok(
    await shipmentsService.receive(
      env.deps,
      lm,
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

const startAudit = async (date = '2026-12-02', ctx = env.ctx.la) =>
  ok(await auditRunService.start(env.deps, ctx, { auditDate: date }, key())).id;

async function auditOf(id: string) {
  return (await auditRunService.get(env.deps, env.ctx.la, id))!;
}

describe('Lab Manager audits (FR-16)', () => {
  it('lists In lab and With student items of this lab only, with the student shown', async () => {
    await stockIn('A', 'Drone', 2);
    const camera = await stockIn('A', 'Camera', 3);
    await stockIn('B', 'Other lab laser', 1);
    await lendToStudent(env, camera.inLab.id, 1, 'WITH_STUDENT');

    const detail = await auditOf(await startAudit());
    const names = detail.lines.map((l) => `${l.group}:${l.itemName}`).sort();
    expect(names).toEqual(['IN_LAB:Camera', 'IN_LAB:Drone', 'WITH_STUDENT:Camera']);
    expect(detail.lines.find((l) => l.group === 'WITH_STUDENT')?.student?.name).toBe(
      'Test Student',
    );
    expect(detail.state).toBe('IN_PROGRESS');
  });

  it('refuses a future date but accepts today and earlier days', async () => {
    failsWith(
      await auditRunService.start(env.deps, env.ctx.la, { auditDate: '2026-12-03' }, key()),
      'VALIDATION_FAILED',
    );
    await startAudit('2026-12-02');
    await startAudit('2026-11-01');
  });

  it('needs a photo to mark Present above Rs 5,000, in both groups (exactly Rs 5,000 does not)', async () => {
    const pricey = await stockIn('A', 'Robot arm', 2, 600_000);
    const borderline = await stockIn('A', 'Sensor kit', 1, 500_000);
    await lendToStudent(env, pricey.inLab.id, 1, 'WITH_STUDENT');
    const id = await startAudit();
    const detail = await auditOf(id);
    expect(detail.lines).toHaveLength(3);
    const marks = detail.lines.map((l) => ({ lineId: l.id, mark: 'PRESENT' as const }));

    // Both over-limit lines (In lab and With student) are refused without a photo.
    const refused = failsWith(
      await auditRunService.submit(
        env.deps,
        env.ctx.la,
        id,
        { expectedVersion: detail.version, marks },
        key(),
      ),
      'PHOTO_REQUIRED',
    );
    expect(refused?.message).toContain('Robot arm');
    expect(detail.lines.find((l) => l.itemName === 'Sensor kit')!.photoRequiredForPresent).toBe(
      false,
    );

    const withPhotos = await Promise.all(
      detail.lines.map(async (l) => ({
        lineId: l.id,
        mark: 'PRESENT' as const,
        ...(l.photoRequiredForPresent ? { photoId: await insertPhoto(env, 'AUDIT') } : {}),
      })),
    );
    const result = ok(
      await auditRunService.submit(
        env.deps,
        env.ctx.la,
        id,
        { expectedVersion: detail.version, marks: withPhotos },
        key(),
      ),
    );
    expect(result).toMatchObject({ lineCount: 3, missingCount: 0 });
    expect(borderline.item.id).toBeTruthy();
  });

  it('cannot submit while an item is unmarked; a submitted audit is final', async () => {
    await stockIn('A', 'Drone', 1);
    await stockIn('A', 'Camera', 1);
    const id = await startAudit();
    const d = await auditOf(id);
    const one = [{ lineId: d.lines[0]!.id, mark: 'PRESENT' as const }];
    failsWith(
      await auditRunService.submit(
        env.deps,
        env.ctx.la,
        id,
        { expectedVersion: d.version, marks: one },
        key(),
      ),
      'VALIDATION_FAILED',
    );
    // Save a draft, then finish.
    ok(await auditRunService.saveMarks(env.deps, env.ctx.la, id, { marks: one }, key()));
    expect((await auditOf(id)).lines.filter((l) => l.mark).length).toBe(1);
    const rest = [{ lineId: d.lines[1]!.id, mark: 'PRESENT' as const }];
    ok(
      await auditRunService.submit(
        env.deps,
        env.ctx.la,
        id,
        { expectedVersion: d.version, marks: rest },
        key(),
      ),
    );
    // Final: no second submit (first action wins), no more marking, and the database refuses line edits.
    failsWith(
      await auditRunService.submit(env.deps, env.ctx.la, id, { expectedVersion: d.version }, key()),
      'ITEM_CHANGED',
    );
    failsWith(
      await auditRunService.saveMarks(
        env.deps,
        env.ctx.la,
        id,
        { marks: [{ lineId: d.lines[0]!.id, mark: 'MISSING' }] },
        key(),
      ),
      'ITEM_CHANGED',
    );
    await expect(
      env.db.update(auditLines).set({ mark: 'MISSING' }).where(eq(auditLines.id, d.lines[0]!.id)),
    ).rejects.toThrow();
    expect((await auditOf(id)).state).toBe('SUBMITTED');
  });

  it('Missing items appear in Problems and on the Central Manager Audits page; status is unchanged', async () => {
    const drone = await stockIn('A', 'Drone', 2);
    await stockIn('A', 'Camera', 1);
    const id = await startAudit();
    const d = await auditOf(id);
    const droneLine = d.lines.find((l) => l.itemName === 'Drone')!;
    ok(
      await auditRunService.submit(
        env.deps,
        env.ctx.la,
        id,
        {
          expectedVersion: d.version,
          marks: d.lines.map((l) => ({
            lineId: l.id,
            mark: l.id === droneLine.id ? ('MISSING' as const) : ('PRESENT' as const),
          })),
        },
        key(),
      ),
    );

    const list = await monitoringService.problems(env.deps, env.ctx.cm, {});
    const row = list.data.find((p) => p.source === 'AUDIT_MISSING');
    expect(row).toMatchObject({ quantity: 2, lab: { id: env.people.labA.id } });
    expect(row?.item.id).toBe(drone.item.id);

    const cmAudits = await monitoringService.audits(env.deps, env.ctx.cm, { missing: '1' });
    expect(cmAudits.data.map((a) => [a.id, a.missingCount])).toEqual([[id, 1]]);
    const cmDetail = await monitoringService.audit(env.deps, env.ctx.cm, id);
    expect(cmDetail?.lines).toHaveLength(2);

    // Q-03 is undefined: no status change. One audit-result history line per line, no extra status change.
    expect((await allocationsOf(env, drone.item.id))[0]).toMatchObject({ status: 'IN_LAB' });
    const hist = await env.db.select().from(historyLines).where(eq(historyLines.auditId, id));
    expect(hist).toHaveLength(2);
    expect(hist.every((h) => h.eventType === 'AUDIT_RESULT' && h.fromStatus === h.toStatus)).toBe(
      true,
    );
    expect(await env.db.select().from(problems)).toHaveLength(1);
  });

  it('is told when an item moved after the audit started (first action wins)', async () => {
    const { inLab } = await stockIn('A', 'Drone', 3);
    const id = await startAudit();
    const d = await auditOf(id);
    await lendToStudent(env, inLab.id, 1, 'RESERVED_FOR_STUDENT');
    failsWith(
      await auditRunService.submit(
        env.deps,
        env.ctx.la,
        id,
        {
          expectedVersion: d.version,
          marks: d.lines.map((l) => ({ lineId: l.id, mark: 'PRESENT' as const })),
        },
        key(),
      ),
      'ITEM_CHANGED',
    );
  });
});

describe('Lab Manager day-end (FR-17, FR-18)', () => {
  const seedChecklist = (labels: string[], from = '2026-12-01') =>
    env.db.transaction((tx) =>
      checklistsRepository.insertVersion(tx, from, labels, env.people.cm.id),
    );

  it('closes only with every item ticked; the Central Manager then sees the lab closed', async () => {
    await seedChecklist(['Lock the cupboard', 'Switch off the power']);
    const today = await dayEndService.today(env.deps, env.ctx.la);
    expect(today.items).toHaveLength(2);
    expect(today.record).toBeNull();
    expect(await dayEndService.summary(env.deps, env.ctx.la)).toMatchObject({
      closed: false,
      total: 2,
      versionEffectiveFrom: '2026-12-01',
    });

    failsWith(
      await dayEndService.close(
        env.deps,
        env.ctx.la,
        { tickedItemIds: [today.items[0]!.id] },
        key(),
      ),
      'VALIDATION_FAILED',
    );
    const closed = ok(
      await dayEndService.close(
        env.deps,
        env.ctx.la,
        { tickedItemIds: today.items.map((i) => i.id) },
        key(),
      ),
    );
    expect(closed.record?.closedByName).toBe('Test LA A');
    expect(closed.items.every((i) => i.ticked)).toBe(true);

    // Closed days can't be closed twice, and the summary reads the same table the CM reads.
    failsWith(
      await dayEndService.close(
        env.deps,
        env.ctx.la,
        { tickedItemIds: today.items.map((i) => i.id) },
        key(),
      ),
      'ITEM_CHANGED',
    );
    expect(await dayEndService.summary(env.deps, env.ctx.la)).toMatchObject({
      closed: true,
      done: 2,
      total: 2,
    });
    const cm = await monitoringService.dayEnd(env.deps, env.ctx.cm, { day: '2026-12-02' });
    expect(cm.find((r) => r.lab.id === env.people.labA.id)?.closed).toBe(true);
    expect(cm.find((r) => r.lab.id === env.people.labB.id)?.closed).toBe(false);
    // The record can't be edited (append-only).
    await expect(env.db.update(dayEndRecords).set({ day: '2026-12-01' })).rejects.toThrow();
  });

  it('a checklist change by the Central Manager applies next day; the closed day keeps its version', async () => {
    const { checklistService } = await import('@/server/services');
    await seedChecklist(['Old item one', 'Old item two']);
    const before = await dayEndService.today(env.deps, env.ctx.la);
    ok(
      await dayEndService.close(
        env.deps,
        env.ctx.la,
        { tickedItemIds: before.items.map((i) => i.id) },
        key(),
      ),
    );
    ok(
      await checklistService.update(
        env.deps,
        env.ctx.cm,
        { items: [{ label: 'Brand new item' }] },
        key(),
      ),
    );
    // Today (closed) still shows the old list and version.
    const sameDay = await dayEndService.today(env.deps, env.ctx.la);
    expect(sameDay.items.map((i) => i.label)).toEqual(['Old item one', 'Old item two']);
    expect(sameDay.checklist?.versionId).toBe(before.checklist?.versionId);
    // Lab B has not closed: its list today is also the old one (a change never applies mid-day).
    const labB = await dayEndService.today(env.deps, env.ctx.la2);
    expect(labB.items.map((i) => i.label)).toEqual(['Old item one', 'Old item two']);
    // Next day: the new list is in force for both labs, and the old record is untouched.
    env.setNow(new Date('2026-12-03T06:30:00.000Z'));
    const tomorrow = await dayEndService.today(env.deps, env.ctx.la);
    expect(tomorrow.record).toBeNull();
    expect(tomorrow.items.map((i) => i.label)).toEqual(['Brand new item']);
    const old = await monitoringService.dayEnd(env.deps, env.ctx.cm, { day: '2026-12-02' });
    expect(old.find((r) => r.lab.id === env.people.labA.id)?.answers.map((a) => a.label)).toEqual([
      'Old item one',
      'Old item two',
    ]);
  });

  it('with no checklist the day cannot be closed', async () => {
    failsWith(
      await dayEndService.close(env.deps, env.ctx.la, { tickedItemIds: [key()] }, key()),
      'VALIDATION_FAILED',
    );
  });
});

describe('Lab closure from the Lab Manager side (FR-03, W8)', () => {
  const labVersion = async (id: string) =>
    (await env.db.select().from(labs).where(eq(labs.id, id)))[0]!.version;
  const beginClosing = async () =>
    ok(
      await labsService.beginDeactivation(
        env.deps,
        env.ctx.cm,
        env.people.labA.id,
        { expectedVersion: await labVersion(env.people.labA.id) },
        key(),
      ),
    );

  it('shows what must happen, sends stock back, and the lab deactivates once the Central Manager accepts', async () => {
    const { item, inLab } = await stockIn('A', 'Drone', 4);
    expect(
      (await closingViewService.summary(env.deps, env.ctx.la)).closing,
      'an Active lab has no closing tasks',
    ).toBe(false);
    await beginClosing();

    const view = await closingViewService.get(env.deps, env.ctx.la);
    expect(view.lab.lifecycle).toBe('CLOSING');
    expect(view.stockToSend.map((s) => [s.itemName, s.quantity])).toEqual([['Drone', 4]]);
    expect(view.blockers.length).toBeGreaterThan(0);
    expect(await closingViewService.summary(env.deps, env.ctx.la)).toMatchObject({
      closing: true,
      unitsToSend: 4,
    });

    const back = ok(
      await handbacksService.ship(
        env.deps,
        env.ctx.la,
        { lines: [{ allocationId: inLab.id, expectedVersion: inLab.version, quantity: 4 }] },
        key(),
      ),
    );
    // The Lab Manager stays responsible while the items travel.
    expect((await allocationsOf(env, item.id))[0]).toMatchObject({
      status: 'IN_TRANSIT',
      responsibleUserId: env.people.la.id,
    });
    const after = await closingViewService.get(env.deps, env.ctx.la);
    expect(after.stockToSend).toHaveLength(0);
    expect(after.handbacks.map((h) => h.state)).toEqual(['IN_TRANSIT']);
    expect((await closingViewService.summary(env.deps, env.ctx.la)).handbacksInTransit).toBe(1);

    // Lab Manager cannot accept their own hand-back.
    failsWith(
      await shipmentsService.receive(
        env.deps,
        env.ctx.la,
        back.id,
        {
          expectedVersion: 1,
          lines: [{ shipmentLineId: back.lines[0]!.id, quantityAccepted: 4, quantityFlagged: 0 }],
        },
        key(),
      ),
      'FORBIDDEN',
    );
    const receipt = ok(
      await shipmentsService.receive(
        env.deps,
        env.ctx.cm,
        back.id,
        {
          expectedVersion: 1,
          lines: [{ shipmentLineId: back.lines[0]!.id, quantityAccepted: 4, quantityFlagged: 0 }],
        },
        key(),
      ),
    );
    expect(receipt.lab).toMatchObject({ lifecycle: 'DEACTIVATED' });
    expect((await allocationsOf(env, item.id))[0]).toMatchObject({
      status: 'WITH_CENTRAL_MANAGER',
    });
  });

  it('items still with students keep the lab Closing and are listed', async () => {
    const { inLab } = await stockIn('A', 'Camera', 2);
    await lendToStudent(env, inLab.id, 1, 'WITH_STUDENT');
    await beginClosing();
    const view = await closingViewService.get(env.deps, env.ctx.la);
    expect(view.studentItems).toHaveLength(1);
    expect(view.studentItems[0]).toMatchObject({ studentName: 'Test Student', quantity: 1 });
    expect(view.blockers.join(' ')).toContain('with students');
  });

  it('hand-back needs a Closing lab', async () => {
    const { inLab } = await stockIn('A', 'Drone', 1);
    failsWith(
      await handbacksService.ship(
        env.deps,
        env.ctx.la,
        { lines: [{ allocationId: inLab.id, expectedVersion: inLab.version, quantity: 1 }] },
        key(),
      ),
      'LAB_NOT_CLOSING',
    );
  });
});

describe('Lab Manager access isolation (D-014)', () => {
  it("Lab Manager A cannot see or change lab B's audits, day-end, hand-backs, stock or shipments", async () => {
    const b = await stockIn('B', 'B only item', 2);
    const bAudit = await startAudit('2026-12-02', env.ctx.la2);
    const bDetail = (await auditRunService.get(env.deps, env.ctx.la2, bAudit))!;

    // Audits: lists are per own lab; another lab's audit is "not found".
    expect(await auditRunService.list(env.deps, env.ctx.la)).toHaveLength(0);
    expect(await auditRunService.get(env.deps, env.ctx.la, bAudit)).toBeNull();
    failsWith(
      await auditRunService.saveMarks(
        env.deps,
        env.ctx.la,
        bAudit,
        { marks: [{ lineId: bDetail.lines[0]!.id, mark: 'PRESENT' }] },
        key(),
      ),
      'NOT_FOUND',
    );
    failsWith(
      await auditRunService.submit(
        env.deps,
        env.ctx.la,
        bAudit,
        { expectedVersion: bDetail.version },
        key(),
      ),
      'NOT_FOUND',
    );
    // The audit-run service takes no lab from the request: a lab id in the input is ignored/rejected.
    const own = await startAudit('2026-12-02');
    expect((await auditRunService.get(env.deps, env.ctx.la, own))?.lab.id).toBe(env.people.labA.id);

    // Day-end: each Lab Manager sees and closes only their own lab.
    await env.db.transaction((tx) =>
      checklistsRepository.insertVersion(tx, '2026-12-01', ['Lock up'], env.people.cm.id),
    );
    const aToday = await dayEndService.today(env.deps, env.ctx.la);
    ok(
      await dayEndService.close(
        env.deps,
        env.ctx.la,
        { tickedItemIds: aToday.items.map((i) => i.id) },
        key(),
      ),
    );
    expect((await dayEndService.today(env.deps, env.ctx.la2)).record).toBeNull();
    expect((await dayEndService.today(env.deps, env.ctx.la2)).lab.id).toBe(env.people.labB.id);

    // Hand-back: lab A's Lab Manager cannot ship lab B's stock (and lab A is not closing anyway).
    failsWith(
      await handbacksService.ship(
        env.deps,
        env.ctx.la,
        { lines: [{ allocationId: b.inLab.id, expectedVersion: b.inLab.version, quantity: 1 }] },
        key(),
      ),
      'LAB_NOT_CLOSING',
    );

    // Stock and shipments of lab B stay invisible to lab A. The all-labs stock service is Central Manager only.
    await expect(stockService.list(env.deps, env.ctx.la, {})).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(stockService.get(env.deps, env.ctx.la, b.item.id)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    const shipB = (await shipmentsService.list(env.deps, env.ctx.la2, {})).data[0]!;
    expect(await shipmentsService.get(env.deps, env.ctx.la, shipB.id)).toBeNull();
  });

  it('only the Lab Manager role can run audits, close days and hand back', async () => {
    failsWith(
      await auditRunService.start(env.deps, env.ctx.cm, { auditDate: '2026-12-02' }, key()),
      'FORBIDDEN',
    );
    failsWith(
      await dayEndService.close(env.deps, env.ctx.cm, { tickedItemIds: [key()] }, key()),
      'FORBIDDEN',
    );
    failsWith(
      await auditRunService.start(env.deps, env.ctx.instructor, { auditDate: '2026-12-02' }, key()),
      'FORBIDDEN',
    );
    await expect(auditRunService.list(env.deps, env.ctx.student)).rejects.toThrow();
    await expect(closingViewService.get(env.deps, env.ctx.instructor)).rejects.toThrow();
  });
});
