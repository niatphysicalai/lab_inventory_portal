/**
 * QA phase (2026-12-02): scenarios from the mandatory QA list that earlier suites did not cover directly.
 * Test IDs refer to docs/testing/TEST_CASES.md. Real route files and services on a throwaway PGlite database;
 * other roles act through their own test identities (fixtures), never through a bypass.
 */
/* eslint-disable @typescript-eslint/no-explicit-any -- JSON responses are inspected loosely */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { historyRepository, problemsRepository } from '@/server/repositories';
import { handbacksService, labsService, transfersService } from '@/server/services';
import * as items from '@/app/api/v1/items/route';
import * as item from '@/app/api/v1/items/[id]/route';
import * as itemHistory from '@/app/api/v1/items/[id]/history/route';
import * as lab from '@/app/api/v1/labs/[id]/route';
import * as labStaff from '@/app/api/v1/labs/[id]/staff/route';
import * as labDeactivate from '@/app/api/v1/labs/[id]/deactivate/route';
import * as staff from '@/app/api/v1/staff/route';
import * as shipment from '@/app/api/v1/shipments/[id]/route';
import * as receive from '@/app/api/v1/shipments/[id]/receive/route';
import * as transfers from '@/app/api/v1/transfers/route';
import * as problems from '@/app/api/v1/problems/route';
import { NOW, PASSWORD, call, setupApi, type ApiEnv } from '../api/api-helpers';
import { contextFor } from '../../unit/services/helpers';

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

const read = async (res: Response) => (await res.json()) as any;
const laCtx = () => contextFor(env.people.la, { kind: 'LABS', labIds: [env.people.labA.id] });

async function shipToLabA(quantity: number, name = 'QA kit') {
  const created = (
    await read(
      await call(items.POST, {
        method: 'POST',
        cookie: cm,
        body: { name, quantity, unitCostPaise: 100, destinationLabId: env.people.labA.id },
      }),
    )
  ).data;
  const s = (
    await read(await call(shipment.GET, { cookie: cm, params: { id: created.shipmentId } }))
  ).data;
  return { itemId: created.id as string, shipment: s };
}

async function acceptAll(cookie: string, s: any) {
  return call(receive.POST, {
    method: 'POST',
    cookie,
    params: { id: s.id },
    body: {
      expectedVersion: s.version,
      lines: s.lines.map((l: any) => ({
        shipmentLineId: l.id,
        quantityAccepted: l.quantitySent,
        quantityFlagged: 0,
      })),
    },
  });
}

describe('LAB-10 historical records survive lab deactivation', () => {
  it('a Deactivated lab, its history and its items’ history stay readable', async () => {
    const { itemId, shipment: s } = await shipToLabA(2);
    const la = await env.signIn('la.a@example.org');
    expect((await acceptAll(la, s)).status).toBe(200);
    const version = (
      await read(await call(lab.GET, { cookie: cm, params: { id: env.people.labA.id } }))
    ).data.version;
    expect(
      (
        await read(
          await call(labDeactivate.POST, {
            method: 'POST',
            cookie: cm,
            params: { id: env.people.labA.id },
            body: { expectedVersion: version },
          }),
        )
      ).data.lifecycle,
    ).toBe('CLOSING');
    const inLab = (await read(await call(item.GET, { cookie: cm, params: { id: itemId } }))).data
      .allocations[0];
    const back = await handbacksService.ship(
      env.runtime.deps,
      laCtx(),
      {
        lines: [{ allocationId: inLab.allocationId, expectedVersion: inLab.version, quantity: 2 }],
      },
      randomUUID(),
    );
    if (!back.ok) throw new Error(JSON.stringify(back.error));
    expect(
      (
        await acceptAll(
          cm,
          (await read(await call(shipment.GET, { cookie: cm, params: { id: back.data.id } }))).data,
        )
      ).status,
    ).toBe(200);

    const detail = (
      await read(await call(lab.GET, { cookie: cm, params: { id: env.people.labA.id } }))
    ).data;
    expect(detail.lifecycle).toBe('DEACTIVATED');
    const labHistory = await labsService.history(
      env.runtime.deps,
      contextFor(env.people.cm, { kind: 'ALL' }),
      env.people.labA.id,
      {},
    );
    expect(labHistory.data.map((h) => h.eventType)).toEqual(
      expect.arrayContaining(['ACCEPTED', 'HANDBACK_SHIPPED']),
    );
    const lines = (await read(await call(itemHistory.GET, { cookie: cm, params: { id: itemId } })))
      .data;
    expect(lines.map((l: any) => l.eventType).sort()).toEqual([
      'ACCEPTED',
      'ACCEPTED',
      'HANDBACK_SHIPPED',
      'SHIPMENT_SENT',
      'STOCK_CREATED',
    ]);
  });
});

describe('PPL-06 open tasks follow the lab when a Lab Associate is replaced', () => {
  it('the new Lab Associate can receive a shipment already on its way; the old one no longer can', async () => {
    const { shipment: s } = await shipToLabA(3);
    const created = (
      await read(
        await call(staff.POST, {
          method: 'POST',
          cookie: cm,
          body: { name: 'New LA', email: 'new.la@example.org', role: 'LAB_ASSOCIATE' },
        }),
      )
    ).data;
    const labNow = (
      await read(await call(lab.GET, { cookie: cm, params: { id: env.people.labA.id } }))
    ).data;
    expect(
      (
        await call(labStaff.PUT, {
          method: 'PUT',
          cookie: cm,
          params: { id: env.people.labA.id },
          body: {
            expectedVersion: labNow.version,
            labAssociateId: created.staff.id,
            instructorId: env.people.instructor.id,
          },
        })
      ).status,
    ).toBe(200);
    // The old Lab Associate is no longer assigned to Lab A: the shipment is out of their scope.
    const oldLa = await env.signIn('la.a@example.org');
    expect((await acceptAll(oldLa, s)).status).toBe(404);
    // The new Lab Associate signs in with the one-time password, sets their own, and receives it.
    const first = await call((await import('@/app/api/v1/auth/sign-in/route')).POST, {
      method: 'POST',
      body: { email: 'new.la@example.org', password: created.temporaryPassword },
    });
    const newCookie = (first.headers.get('set-cookie') ?? '').split(';')[0]!;
    const { POST: change } = await import('@/app/api/v1/auth/change-password/route');
    expect(
      (
        await call(change, {
          method: 'POST',
          cookie: newCookie,
          body: { currentPassword: created.temporaryPassword, newPassword: PASSWORD },
        })
      ).status,
    ).toBe(204);
    expect((await acceptAll(newCookie, s)).status).toBe(200);
  });
});

describe('TRF-07 transfer history and responsibility, one line per status change', () => {
  it('In lab → Reserved for transfer → In transit → In lab, with the right person responsible at each step', async () => {
    const { itemId, shipment: s } = await shipToLabA(5);
    const la = await env.signIn('la.a@example.org');
    await acceptAll(la, s);
    const inLab = (await read(await call(item.GET, { cookie: cm, params: { id: itemId } }))).data
      .allocations[0];
    const t = (
      await read(
        await call(transfers.POST, {
          method: 'POST',
          cookie: cm,
          body: {
            fromLabId: env.people.labA.id,
            toLabId: env.people.labB.id,
            lines: [
              { allocationId: inLab.allocationId, expectedVersion: inLab.version, quantity: 2 },
            ],
          },
        }),
      )
    ).data;
    const shipped = await transfersService.ship(
      env.runtime.deps,
      laCtx(),
      t.id,
      { expectedVersion: 1 },
      randomUUID(),
    );
    expect(shipped.ok).toBe(true);
    const la2 = await env.signIn('la.b@example.org');
    expect(
      (
        await acceptAll(
          la2,
          (await read(await call(shipment.GET, { cookie: cm, params: { id: t.id } }))).data,
        )
      ).status,
    ).toBe(200);

    const rows = (await env.db.execute(sql`
      select event_type, from_status, to_status, from_responsible_id, to_responsible_id, quantity
      from history_lines where item_id = ${itemId} and shipment_id = ${t.id} order by occurred_at, case event_type when 'TRANSFER_STARTED' then 1 when 'TRANSFER_SHIPPED' then 2 else 3 end`)) as unknown as {
      rows: any[];
    };
    const steps = rows.rows.map((r) => [
      r.event_type,
      r.from_status,
      r.to_status,
      r.from_responsible_id,
      r.to_responsible_id,
      r.quantity,
    ]);
    const A = env.people.la.id;
    const B = env.people.la2.id;
    expect(steps).toEqual([
      ['TRANSFER_STARTED', 'IN_LAB', 'RESERVED_FOR_TRANSFER', A, A, 2],
      ['TRANSFER_SHIPPED', 'RESERVED_FOR_TRANSFER', 'IN_TRANSIT', A, A, 2],
      ['ACCEPTED', 'IN_TRANSIT', 'IN_LAB', A, B, 2],
    ]);
  });
});

describe('HIS-03 every status change writes exactly one history line', () => {
  it('history lines equal committed status changes across create, ship, partial receipt and flag', async () => {
    const { itemId, shipment: s } = await shipToLabA(10); // STOCK_CREATED + SHIPMENT_SENT
    const la = await env.signIn('la.a@example.org');
    await call(receive.POST, {
      method: 'POST',
      cookie: la,
      params: { id: s.id },
      body: {
        expectedVersion: s.version,
        lines: [
          {
            shipmentLineId: s.lines[0].id,
            quantityAccepted: 7,
            quantityFlagged: 3,
            flagReason: 'MISSING',
            flagNote: 'Short',
          },
        ],
      },
    }); // ACCEPTED (7) + FLAGGED (3)
    // A refused action writes nothing.
    await call(receive.POST, {
      method: 'POST',
      cookie: la,
      params: { id: s.id },
      body: {
        expectedVersion: 1,
        lines: [{ shipmentLineId: s.lines[0].id, quantityAccepted: 10, quantityFlagged: 0 }],
      },
    });
    const r = (await env.db.execute(
      sql`select event_type, quantity from history_lines where item_id = ${itemId} order by event_type::text`,
    )) as unknown as { rows: { event_type: string; quantity: number }[] };
    expect(r.rows).toEqual([
      { event_type: 'ACCEPTED', quantity: 7 },
      { event_type: 'FLAGGED', quantity: 3 },
      { event_type: 'SHIPMENT_SENT', quantity: 10 },
      { event_type: 'STOCK_CREATED', quantity: 10 },
    ]);
  });
});

describe('AUD-03 / PRB-02 / PRB-03 problems from audits and returns are listed and lead to the item', () => {
  it('Missing-in-audit and returned-missing-or-damaged problems appear, filter by source and link to item history', async () => {
    const { itemId, shipment: s } = await shipToLabA(4, 'Problem kit');
    const la = await env.signIn('la.a@example.org');
    await acceptAll(la, s);
    // The Lab Associate audit and return screens are a later milestone: these records are written as
    // fixtures exactly as those flows will write them (a history line plus a problem).
    const alloc = (await read(await call(item.GET, { cookie: cm, params: { id: itemId } }))).data
      .allocations[0];
    for (const source of ['AUDIT_MISSING', 'RETURN_MISSING_OR_DAMAGED'] as const) {
      await env.db.transaction(async (tx) => {
        const [h] = await historyRepository.append(tx, [
          {
            occurredAt: NOW,
            eventType: source === 'AUDIT_MISSING' ? 'AUDIT_RESULT' : 'RETURN_PROBLEM_RECORDED',
            actorId: env.people.la.id,
            itemId,
            allocationId: alloc.allocationId,
            quantity: 1,
            fromStatus: 'IN_LAB',
            toStatus: 'IN_LAB',
            correlationId: randomUUID(),
          },
        ]);
        await problemsRepository.insert(tx, {
          source,
          labId: env.people.labA.id,
          itemId,
          allocationId: alloc.allocationId,
          quantity: 1,
          reportedById: env.people.la.id,
          reportedAt: NOW,
          note:
            source === 'AUDIT_MISSING'
              ? 'Not found on the shelf.'
              : 'Returned with a cracked board.',
          historyLineId: h!.id,
        });
      });
    }
    const all = (await read(await call(problems.GET, { cookie: cm }))).data;
    expect(all.map((p: any) => p.source).sort()).toEqual([
      'AUDIT_MISSING',
      'RETURN_MISSING_OR_DAMAGED',
    ]);
    for (const source of ['AUDIT_MISSING', 'RETURN_MISSING_OR_DAMAGED']) {
      const filtered = (await read(await call(problems.GET, { cookie: cm, query: { source } })))
        .data;
      expect(filtered).toHaveLength(1);
      expect(filtered[0]).toMatchObject({
        source,
        item: { id: itemId, name: 'Problem kit' },
        lab: { name: 'Lab A' },
        reportedBy: { name: 'Test LA A' },
      });
      expect(filtered[0].itemHistoryHref).toMatch(
        new RegExp(`^/cm/items/${itemId}\\?entry=[0-9a-f-]{36}#history$`),
      );
    }
  });
});
