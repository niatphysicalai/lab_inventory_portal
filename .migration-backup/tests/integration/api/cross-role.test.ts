/**
 * Cross-role dependencies of the Central Manager workflows (integration phase).
 * Other roles act with their OWN signed-in accounts and contexts through the same API routes and services:
 * no role switching, no shortcut, no fake approval. Lab Associate steps whose routes arrive in M3 (transfer
 * ship, hand-back ship, audits, day-end) call the shared services with that Lab Associate's AuthContext.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { auditsRepository, checklistsRepository, dayEndRepository } from '@/server/repositories';
import { handbacksService, transfersService } from '@/server/services';
import { createServiceDataSource } from '@/data-access/service-source';
import * as items from '@/app/api/v1/items/route';
import * as item from '@/app/api/v1/items/[id]/route';
import * as receive from '@/app/api/v1/shipments/[id]/receive/route';
import * as shipment from '@/app/api/v1/shipments/[id]/route';
import * as transfers from '@/app/api/v1/transfers/route';
import * as lab from '@/app/api/v1/labs/[id]/route';
import * as labDeactivate from '@/app/api/v1/labs/[id]/deactivate/route';
import * as labClosing from '@/app/api/v1/labs/[id]/closing/route';
import * as audits from '@/app/api/v1/audits/route';
import * as auditDetail from '@/app/api/v1/audits/[id]/route';
import * as dayEnd from '@/app/api/v1/day-end/route';
import * as home from '@/app/api/v1/home/route';
import * as stock from '@/app/api/v1/stock/route';
import { call, setupApi, type ApiEnv } from './api-helpers';
import { contextFor, lendToStudent, type Env } from '../../unit/services/helpers';

vi.setConfig({ testTimeout: 60_000 });
let env: ApiEnv;
let cm: string;
beforeEach(async () => {
  env = await setupApi();
  cm = await env.signIn('cm@example.org');
}, 60_000);
afterEach(async () => {
  await env.close();
}, 60_000);

/* eslint-disable @typescript-eslint/no-explicit-any -- JSON responses are inspected loosely */
const read = async (res: Response) => (await res.json()) as any;
const laCtx = () => contextFor(env.people.la, { kind: 'LABS', labIds: [env.people.labA.id] });

/** Ships `quantity` of a new item to Lab A (CM, API) and has Lab A's Lab Associate accept it (LA, API). */
async function stockInLabA(quantity: number) {
  const created = await read(
    await call(items.POST, {
      method: 'POST',
      cookie: cm,
      body: {
        name: 'Robot kit',
        quantity,
        unitCostPaise: 10_000,
        destinationLabId: env.people.labA.id,
      },
    }),
  );
  const s = await read(
    await call(shipment.GET, { cookie: cm, params: { id: created.data.shipmentId } }),
  );
  const la = await env.signIn('la.a@example.org');
  const res = await call(receive.POST, {
    method: 'POST',
    cookie: la,
    params: { id: s.data.id },
    body: {
      expectedVersion: s.data.version,
      lines: [
        { shipmentLineId: s.data.lines[0].id, quantityAccepted: quantity, quantityFlagged: 0 },
      ],
    },
  });
  expect(res.status).toBe(200);
  const detail = await read(await call(item.GET, { cookie: cm, params: { id: created.data.id } }));
  return { itemId: created.data.id as string, alloc: detail.data.allocations[0] };
}

describe('cross-role workflows seen by the Central Manager', () => {
  it('receiving Lab Associate acceptance moves the holder; every CM screen agrees', async () => {
    const { itemId, alloc } = await stockInLabA(4);
    expect(alloc).toMatchObject({
      status: 'IN_LAB',
      quantity: 4,
      lab: { name: 'Lab A' },
      responsible: { name: 'Test LA A', role: 'LAB_ASSOCIATE' },
    });
    const inLab = await read(await call(stock.GET, { cookie: cm, query: { status: 'IN_LAB' } }));
    expect(inLab.data.map((r: any) => r.itemId)).toContain(itemId);
    const labA = await read(
      await call(lab.GET, { cookie: cm, params: { id: env.people.labA.id } }),
    );
    expect(labA.data.itemCount).toBe(4);
    // The same data through the screens' data source.
    const source = createServiceDataSource(
      async () => ({ ctx: contextFor(env.people.cm, { kind: 'ALL' }), runtime: env.runtime }),
      () => '2026-12-02',
    );
    expect(source.kind).toBe('api');
    const viaScreen = await source.getItem(itemId);
    expect(viaScreen?.allocations[0]).toMatchObject({ status: 'IN_LAB', quantity: 4 });
    const history = await source.listItemHistory(itemId, { page: 1, pageSize: 25 });
    expect(history.data.map((h) => h.eventType).sort()).toEqual([
      'ACCEPTED',
      'SHIPMENT_SENT',
      'STOCK_CREATED',
    ]);
  });

  it('transfer: CM starts → supplying LA ships → receiving LA accepts', async () => {
    const { itemId, alloc } = await stockInLabA(5);
    const started = await read(
      await call(transfers.POST, {
        method: 'POST',
        cookie: cm,
        body: {
          fromLabId: env.people.labA.id,
          toLabId: env.people.labB.id,
          lines: [
            { allocationId: alloc.allocationId, expectedVersion: alloc.version, quantity: 2 },
          ],
        },
      }),
    );
    expect(started.data.state).toBe('RESERVED');
    // The supplying Lab Associate ships (shared service; their route is part of M3).
    const shipped = await transfersService.ship(
      env.runtime.deps,
      laCtx(),
      started.data.id,
      { expectedVersion: 1 },
      randomUUID(),
    );
    expect(shipped.ok).toBe(true);
    const la2 = await env.signIn('la.b@example.org');
    const s = await read(
      await call(shipment.GET, { cookie: la2, params: { id: started.data.id } }),
    );
    const accepted = await call(receive.POST, {
      method: 'POST',
      cookie: la2,
      params: { id: s.data.id },
      body: {
        expectedVersion: s.data.version,
        lines: [{ shipmentLineId: s.data.lines[0].id, quantityAccepted: 2, quantityFlagged: 0 }],
      },
    });
    expect(accepted.status).toBe(200);
    const detail = await read(await call(item.GET, { cookie: cm, params: { id: itemId } }));
    const byLab = Object.fromEntries(detail.data.allocations.map((a: any) => [a.lab.name, a]));
    expect(byLab['Lab A']).toMatchObject({
      status: 'IN_LAB',
      quantity: 3,
      responsible: { name: 'Test LA A' },
    });
    expect(byLab['Lab B']).toMatchObject({
      status: 'IN_LAB',
      quantity: 2,
      responsible: { name: 'Test LA B' },
    });
  });

  it('lab hand-back: CM deactivates → LA ships back → CM accepts the last item → lab Deactivated', async () => {
    const { alloc } = await stockInLabA(3);
    const labNow = await read(
      await call(lab.GET, { cookie: cm, params: { id: env.people.labA.id } }),
    );
    const closing = await read(
      await call(labDeactivate.POST, {
        method: 'POST',
        cookie: cm,
        params: { id: env.people.labA.id },
        body: { expectedVersion: labNow.data.version },
      }),
    );
    expect(closing.data.lifecycle).toBe('CLOSING');
    const back = await handbacksService.ship(
      env.runtime.deps,
      laCtx(),
      {
        lines: [{ allocationId: alloc.allocationId, expectedVersion: alloc.version, quantity: 3 }],
      },
      randomUUID(),
    );
    if (!back.ok) throw new Error(JSON.stringify(back.error));
    const progress = await read(
      await call(labClosing.GET, { cookie: cm, params: { id: env.people.labA.id } }),
    );
    expect(progress.data.canFinish).toBe(false);
    const res = await read(
      await call(receive.POST, {
        method: 'POST',
        cookie: cm,
        params: { id: back.data.id },
        body: {
          expectedVersion: back.data.version,
          lines: [
            { shipmentLineId: back.data.lines[0]!.id, quantityAccepted: 3, quantityFlagged: 0 },
          ],
        },
      }),
    );
    expect(res.data.lab).toMatchObject({ lifecycle: 'DEACTIVATED' });
    const after = await read(
      await call(lab.GET, { cookie: cm, params: { id: env.people.labA.id } }),
    );
    expect(after.data).toMatchObject({ lifecycle: 'DEACTIVATED', itemCount: 0 });
  });

  it('student-held inventory keeps a lab Closing and is listed as the blocker', async () => {
    const { alloc } = await stockInLabA(2);
    const servicesEnv = {
      db: env.db,
      people: env.people,
      ctx: {
        instructor: contextFor(env.people.instructor, {
          kind: 'LABS',
          labIds: [env.people.labA.id, env.people.labB.id],
        }),
        la: laCtx(),
        student: contextFor(env.people.student, {
          kind: 'STUDENT_LAB',
          labId: env.people.labA.id,
          labActive: true,
        }),
      },
    } as unknown as Env;
    await lendToStudent(servicesEnv, alloc.allocationId, 1, 'WITH_STUDENT');
    const labNow = await read(
      await call(lab.GET, { cookie: cm, params: { id: env.people.labA.id } }),
    );
    const closing = await read(
      await call(labDeactivate.POST, {
        method: 'POST',
        cookie: cm,
        params: { id: env.people.labA.id },
        body: { expectedVersion: labNow.data.version },
      }),
    );
    expect(closing.data.lifecycle).toBe('CLOSING');
    const progress = await read(
      await call(labClosing.GET, { cookie: cm, params: { id: env.people.labA.id } }),
    );
    expect(progress.data.blockers).toEqual(
      expect.arrayContaining([{ kind: 'WITH_STUDENT', status: 'WITH_STUDENT', units: 1 }]),
    );
    expect(progress.data.canFinish).toBe(false);
  });

  it('audit results and day-end records written for a lab are what the CM sees', async () => {
    const { itemId, alloc } = await stockInLabA(1);
    // The Lab Associate's audit and day-end (their screens are M3): written through the repositories.
    const audit = await env.db.transaction(async (tx) => {
      const a = await auditsRepository.start(
        tx,
        { labId: env.people.labA.id, auditDate: '2026-12-02', startedById: env.people.la.id },
        [
          {
            allocationId: alloc.allocationId,
            itemId,
            quantity: 1,
            group: 'IN_LAB',
            mark: 'MISSING',
          },
        ],
      );
      return auditsRepository.submit(tx, a.id, 1, env.people.la.id);
    });
    await env.db.transaction(async (tx) => {
      const v = await checklistsRepository.insertVersion(
        tx,
        '2026-11-01',
        ['Lock cupboard'],
        env.people.cm.id,
      );
      await dayEndRepository.close(tx, {
        labId: env.people.labA.id,
        day: '2026-12-02',
        checklistVersionId: v.version.id,
        tickedItemIds: v.items.map((i) => i.id),
        closedById: env.people.la.id,
      });
    });
    const list = await read(
      await call(audits.GET, { cookie: cm, query: { labId: env.people.labA.id } }),
    );
    expect(list.data[0]).toMatchObject({
      id: audit.id,
      missingCount: 1,
      submittedBy: { name: 'Test LA A' },
    });
    const detail = await read(
      await call(auditDetail.GET, { cookie: cm, params: { id: audit.id } }),
    );
    expect(detail.data.lines[0]).toMatchObject({ itemName: 'Robot kit', mark: 'MISSING' });
    const days = await read(await call(dayEnd.GET, { cookie: cm, query: { day: '2026-12-02' } }));
    expect(days.data.map((d: any) => [d.lab.name, d.closed])).toEqual([
      ['Lab A', true],
      ['Lab B', false],
    ]);
    const h = await read(await call(home.GET, { cookie: cm }));
    const notClosed = h.data.pending.find((p: any) => p.kind === 'LABS_NOT_CLOSED_DAY');
    expect(notClosed).toMatchObject({
      count: 1,
      href: '/cm/audits?tab=day-end&status=not-closed',
      detail: '1 of 2 active labs · Lab B',
    });
  });
});
