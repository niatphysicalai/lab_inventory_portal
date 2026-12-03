/**
 * D-030 movement routes through the exact route files: Central Manager requests to a campus, Lab Manager prepare
 * and ship, Lab Manager transfer ship and "ask for items". Each role uses its own signed-in account.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as items from '@/app/api/v1/items/route';
import * as shipment from '@/app/api/v1/shipments/[id]/route';
import * as receive from '@/app/api/v1/shipments/[id]/receive/route';
import * as shipToCentral from '@/app/api/v1/shipments/[id]/ship-to-central/route';
import * as centralRequests from '@/app/api/v1/central-requests/route';
import * as centralRequest from '@/app/api/v1/central-requests/[id]/route';
import * as prepare from '@/app/api/v1/central-requests/[id]/prepare/route';
import * as transfers from '@/app/api/v1/transfers/route';
import * as transferShip from '@/app/api/v1/transfers/[id]/ship/route';
import * as lmTransferRequests from '@/app/api/v1/lm/transfer-requests/route';
import * as transferRequests from '@/app/api/v1/transfer-requests/route';
import { call, setupApi, type ApiEnv } from './api-helpers';

vi.setConfig({ testTimeout: 60_000 });
let env: ApiEnv;
let cm: string;
let la: string;
let la2: string;
beforeEach(async () => {
  env = await setupApi();
  cm = await env.signIn('cm@example.org');
  la = await env.signIn('la.a@example.org');
  la2 = await env.signIn('la.b@example.org');
}, 60_000);
afterEach(async () => {
  await env.close();
}, 60_000);

/* eslint-disable @typescript-eslint/no-explicit-any -- JSON responses are inspected loosely */
const read = async (res: Response) => (await res.json()) as any;

/** A new item sent to Lab A by the CM and accepted by Lab A's Lab Manager, all through the API. */
async function inLabA(quantity: number) {
  const created = await read(
    await call(items.POST, {
      method: 'POST',
      cookie: cm,
      body: {
        name: 'Ultrasonic sensor',
        quantity,
        unitCostPaise: 12_000,
        destinationLabId: env.people.labA.id,
      },
    }),
  );
  const s = (
    await read(await call(shipment.GET, { cookie: la, params: { id: created.data.shipmentId } }))
  ).data;
  const r = await call(receive.POST, {
    method: 'POST',
    cookie: la,
    params: { id: s.id },
    body: {
      expectedVersion: s.version,
      lines: [{ shipmentLineId: s.lines[0].id, quantityAccepted: quantity, quantityFlagged: 0 }],
    },
  });
  expect(r.status).toBe(200);
  return created.data.id as string;
}

describe('D-030 routes', () => {
  it('CM asks, the campus Lab Manager prepares and ships, the CM receives', async () => {
    const itemId = await inLabA(12);
    const created = await call(centralRequests.POST, {
      method: 'POST',
      cookie: cm,
      body: {
        labId: env.people.labA.id,
        lines: [{ itemId, quantity: 10 }],
        reason: 'Restocking the Central Store.',
      },
    });
    expect(created.status).toBe(201);
    const request = (await read(created)).data;

    // A Lab Manager can't create; another campus's Lab Manager can't see it.
    expect(
      (
        await call(centralRequests.POST, {
          method: 'POST',
          cookie: la,
          body: { labId: env.people.labA.id, lines: [{ itemId, quantity: 1 }], reason: 'x' },
        })
      ).status,
    ).toBe(403);
    expect(
      (await call(centralRequest.GET, { cookie: la2, params: { id: request.id } })).status,
    ).toBe(404);
    expect((await read(await call(centralRequests.GET, { cookie: la2 }))).data).toEqual([]);

    const mine = (await read(await call(centralRequests.GET, { cookie: la }))).data;
    expect(mine.map((r: any) => r.id)).toEqual([request.id]);

    // Lab A's In lab allocation, read as the Lab Manager (the Prepare page reads it the same way, server-side).
    const s = (
      await read(await call(centralRequest.GET, { cookie: la, params: { id: request.id } }))
    ).data;
    expect(s).toMatchObject({ state: 'WAITING', requestedUnits: 10 });
    const { centralRequestsService } =
      await import('@/server/services/movement/central-requests-service');
    const { contextFor } = await import('../../unit/services/helpers');
    const [alloc] = await centralRequestsService.inLabStock(
      env.runtime.deps,
      contextFor(env.people.la, { kind: 'LABS', labIds: [env.people.labA.id] }),
      env.people.labA.id,
      [itemId],
    );

    const body = {
      expectedVersion: request.version,
      picks: [{ allocationId: alloc!.allocationId, expectedVersion: alloc!.version, quantity: 10 }],
    };
    expect(
      (await call(prepare.POST, { method: 'POST', cookie: la2, params: { id: request.id }, body }))
        .status,
    ).toBe(404);
    const prepared = await call(prepare.POST, {
      method: 'POST',
      cookie: la,
      params: { id: request.id },
      body,
    });
    expect(prepared.status).toBe(200);
    const result = (await read(prepared)).data;
    expect(result.shipment).toMatchObject({ kind: 'LAB_TO_CENTRAL', state: 'RESERVED' });
    // Second prepare: first action wins.
    expect(
      (await call(prepare.POST, { method: 'POST', cookie: la, params: { id: request.id }, body }))
        .status,
    ).toBe(409);

    const shipped = await call(shipToCentral.POST, {
      method: 'POST',
      cookie: la,
      params: { id: result.shipment.id },
      body: { expectedVersion: result.shipment.version },
    });
    expect(shipped.status).toBe(200);
    const moving = (await read(shipped)).data;
    expect(moving.state).toBe('IN_TRANSIT');

    const received = await call(receive.POST, {
      method: 'POST',
      cookie: cm,
      params: { id: moving.id },
      body: {
        expectedVersion: moving.version,
        lines: [
          {
            shipmentLineId: moving.lines[0].id,
            quantityAccepted: 8,
            quantityFlagged: 2,
            flagReason: 'DAMAGED',
            flagNote: 'Two sensors have bent pins.',
          },
        ],
      },
    });
    expect(received.status).toBe(200);
    expect((await read(received)).data).toMatchObject({ accepted: 8, flagged: 2 });
  });

  it('Lab Manager asks for items for their own campus and ships an authorised transfer', async () => {
    const asked = await call(lmTransferRequests.POST, {
      method: 'POST',
      cookie: la2,
      body: { lines: [{ description: 'Servo motor', quantity: 3 }], reason: 'Arm workshop' },
    });
    expect(asked.status).toBe(201);
    expect((await read(asked)).data).toMatchObject({ labId: env.people.labB.id, state: 'WAITING' });
    // The CM can't use the Lab Manager route.
    expect(
      (
        await call(lmTransferRequests.POST, {
          method: 'POST',
          cookie: cm,
          body: { lines: [{ description: 'x', quantity: 1 }], reason: 'x' },
        })
      ).status,
    ).toBe(403);
    const listed = (await read(await call(transferRequests.GET, { cookie: la2 }))).data;
    expect(listed).toHaveLength(1);

    const itemId = await inLabA(5);
    const { allocationsRepository } = await import('@/server/repositories');
    const alloc = (await allocationsRepository.listByItem(env.db, itemId)).find(
      (a) => a.status === 'IN_LAB',
    )!;
    const started = (
      await read(
        await call(transfers.POST, {
          method: 'POST',
          cookie: cm,
          body: {
            fromLabId: env.people.labA.id,
            toLabId: env.people.labB.id,
            lines: [{ allocationId: alloc.id, expectedVersion: alloc.version, quantity: 3 }],
          },
        }),
      )
    ).data;
    expect(
      (
        await call(transferShip.POST, {
          method: 'POST',
          cookie: la2,
          params: { id: started.id },
          body: { expectedVersion: started.version },
        })
      ).status,
    ).toBe(404);
    const shipped = await call(transferShip.POST, {
      method: 'POST',
      cookie: la,
      params: { id: started.id },
      body: { expectedVersion: started.version },
    });
    expect(shipped.status).toBe(200);
    expect((await read(shipped)).data.state).toBe('IN_TRANSIT');
  });
});
