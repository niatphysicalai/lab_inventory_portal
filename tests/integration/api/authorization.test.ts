/**
 * Server-side authorization through the real routes: identity, role and lab come only from the session.
 * Direct API calls can't do anything the UI hides (AUTHENTICATION.md §6, CLAUDE.md §6).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import type { RouteHandler } from '@/server/http/handler';
import { stockService, shipmentsService } from '@/server/services';
import * as home from '@/app/api/v1/home/route';
import * as labs from '@/app/api/v1/labs/route';
import * as labOptions from '@/app/api/v1/labs/options/route';
import * as lab from '@/app/api/v1/labs/[id]/route';
import * as labStaff from '@/app/api/v1/labs/[id]/staff/route';
import * as labDeactivate from '@/app/api/v1/labs/[id]/deactivate/route';
import * as labReactivate from '@/app/api/v1/labs/[id]/reactivate/route';
import * as labClosing from '@/app/api/v1/labs/[id]/closing/route';
import * as staff from '@/app/api/v1/staff/route';
import * as person from '@/app/api/v1/staff/[id]/route';
import * as personDeactivate from '@/app/api/v1/staff/[id]/deactivate/route';
import * as personReset from '@/app/api/v1/staff/[id]/reset-password/route';
import * as personReassign from '@/app/api/v1/staff/[id]/reassign/route';
import * as stock from '@/app/api/v1/stock/route';
import * as stockOverview from '@/app/api/v1/stock/overview/route';
import * as imports from '@/app/api/v1/stock/imports/route';
import * as importPreview from '@/app/api/v1/stock/imports/preview/route';
import * as items from '@/app/api/v1/items/route';
import * as item from '@/app/api/v1/items/[id]/route';
import * as shipments from '@/app/api/v1/shipments/route';
import * as shipment from '@/app/api/v1/shipments/[id]/route';
import * as receive from '@/app/api/v1/shipments/[id]/receive/route';
import * as transferRequests from '@/app/api/v1/transfer-requests/route';
import * as decline from '@/app/api/v1/transfer-requests/[id]/decline/route';
import * as transfers from '@/app/api/v1/transfers/route';
import * as problems from '@/app/api/v1/problems/route';
import * as checklist from '@/app/api/v1/checklist/route';
import * as dayEnd from '@/app/api/v1/day-end/route';
import { call, json, setupApi, type ApiEnv } from './api-helpers';
import { contextFor } from '../../unit/services/helpers';

vi.setConfig({ testTimeout: 60_000 });
let env: ApiEnv;
beforeEach(async () => {
  env = await setupApi();
}, 60_000);
afterEach(async () => {
  await env.close();
}, 60_000);

const someId = randomUUID();
const multipart = () => {
  const f = new FormData();
  f.append(
    'file',
    new File(['Name,Quantity,Unit cost\nWire,1,5\n'], 'stock.csv', { type: 'text/csv' }),
  );
  return f;
};

/** Every Central-Manager-only operation, with a plausible request. */
const CM_ONLY: [string, RouteHandler, Parameters<typeof call>[1]][] = [
  ['GET /home', home.GET, {}],
  ['GET /labs', labs.GET, {}],
  [
    'POST /labs',
    labs.POST,
    { method: 'POST', body: { name: 'L', collegeKey: 'K', collegeName: 'C', location: 'X' } },
  ],
  ['GET /labs/options', labOptions.GET, {}],
  ['GET /labs/:id', lab.GET, { params: { id: someId } }],
  [
    'PATCH /labs/:id',
    lab.PATCH,
    { method: 'PATCH', params: { id: someId }, body: { expectedVersion: 1, name: 'X' } },
  ],
  [
    'PUT /labs/:id/staff',
    labStaff.PUT,
    {
      method: 'PUT',
      params: { id: someId },
      body: { expectedVersion: 1, labAssociateId: null, instructorId: null },
    },
  ],
  [
    'POST /labs/:id/deactivate',
    labDeactivate.POST,
    { method: 'POST', params: { id: someId }, body: { expectedVersion: 1 } },
  ],
  [
    'POST /labs/:id/reactivate',
    labReactivate.POST,
    { method: 'POST', params: { id: someId }, body: { expectedVersion: 1 } },
  ],
  ['GET /labs/:id/closing', labClosing.GET, { params: { id: someId } }],
  ['GET /staff', staff.GET, {}],
  [
    'POST /staff',
    staff.POST,
    { method: 'POST', body: { name: 'N', email: 'n@example.org', role: 'INSTRUCTOR' } },
  ],
  ['GET /staff/:id', person.GET, { params: { id: someId } }],
  [
    'PATCH /staff/:id',
    person.PATCH,
    { method: 'PATCH', params: { id: someId }, body: { expectedVersion: 1, name: 'X' } },
  ],
  [
    'POST /staff/:id/deactivate',
    personDeactivate.POST,
    { method: 'POST', params: { id: someId }, body: { expectedVersion: 1 } },
  ],
  [
    'POST /staff/:id/reset-password',
    personReset.POST,
    { method: 'POST', params: { id: someId }, body: {} },
  ],
  [
    'POST /staff/:id/reassign',
    personReassign.POST,
    { method: 'POST', params: { id: someId }, body: { expectedVersion: 1, toUserId: someId } },
  ],
  ['GET /stock', stock.GET, {}],
  ['GET /stock/overview', stockOverview.GET, {}],
  ['POST /stock/imports', imports.POST, { method: 'POST', form: multipart() }],
  ['POST /stock/imports/preview', importPreview.POST, { method: 'POST', form: multipart() }],
  [
    'POST /items',
    items.POST,
    { method: 'POST', body: { name: 'X', quantity: 1, unitCostPaise: 1 } },
  ],
  ['GET /items/:id', item.GET, { params: { id: someId } }],
  [
    'PATCH /items/:id',
    item.PATCH,
    { method: 'PATCH', params: { id: someId }, body: { expectedVersion: 1, name: 'X' } },
  ],
  [
    'POST /shipments',
    shipments.POST,
    {
      method: 'POST',
      body: { toLabId: someId, lines: [{ allocationId: someId, expectedVersion: 1, quantity: 1 }] },
    },
  ],
  [
    'POST /transfers',
    transfers.POST,
    {
      method: 'POST',
      body: {
        fromLabId: someId,
        toLabId: randomUUID(),
        lines: [{ allocationId: someId, expectedVersion: 1, quantity: 1 }],
      },
    },
  ],
  [
    'POST /transfer-requests/:id/decline',
    decline.POST,
    { method: 'POST', params: { id: someId }, body: { expectedVersion: 1, note: 'n' } },
  ],
  ['GET /problems', problems.GET, {}],
  ['PUT /checklist', checklist.PUT, { method: 'PUT', body: { items: [{ label: 'x' }] } }],
  ['GET /day-end', dayEnd.GET, { query: { day: '2026-12-02' } }],
];

describe('every Central Manager operation', () => {
  it('is refused without a session (401) and for every other role (403), changing nothing', async () => {
    const cookies = {
      labAssociate: await env.signIn('la.a@example.org'),
      instructor: await env.signIn('ins@example.org'),
      student: await env.studentCookie(),
    };
    for (const [name, handler, opts] of CM_ONLY) {
      const anon = await call(handler, { ...opts, form: opts?.form ? multipart() : undefined });
      expect(anon.status, `${name} without session`).toBe(401);
      for (const [role, cookie] of Object.entries(cookies)) {
        const res = await call(handler, {
          ...opts,
          cookie,
          form: opts?.form ? multipart() : undefined,
        });
        expect(res.status, `${name} as ${role}`).toBe(403);
        expect((await json(res)).error.code, `${name} as ${role}`).toBe('FORBIDDEN');
      }
    }
    const cm = await env.signIn('cm@example.org');
    const labsNow = await json<{ data: unknown[] }>(await call(labs.GET, { cookie: cm }));
    expect(labsNow.data).toHaveLength(2); // nothing was created by the refused calls
  });
});

describe('identity and scope come only from the session', () => {
  it('a forged role, user or lab in the request has no effect', async () => {
    const la = await env.signIn('la.a@example.org');
    const forged = await call(labs.POST, {
      method: 'POST',
      cookie: la,
      headers: { 'x-role': 'CENTRAL_MANAGER' },
      body: {
        name: 'L',
        collegeKey: 'K',
        collegeName: 'C',
        location: 'X',
        role: 'CENTRAL_MANAGER',
        userId: env.people.cm.id,
      },
    });
    expect(forged.status).toBe(403);
    // A role or lab smuggled in the query is not a supported filter at all.
    expect(
      (await call(shipments.GET, { cookie: la, query: { role: 'CENTRAL_MANAGER' } })).status,
    ).toBe(422);
    // Another lab's data looks like it doesn't exist (404), so it can't be probed.
    expect(
      (await call(shipments.GET, { cookie: la, query: { labId: env.people.labB.id } })).status,
    ).toBe(404);
  });

  it('lab staff reads are limited to their own lab; another lab’s shipment is 404', async () => {
    const cmCtx = contextFor(env.people.cm, { kind: 'ALL' });
    const created = await stockService.createItem(
      env.runtime.deps,
      cmCtx,
      { name: 'Kit', quantity: 2, unitCostPaise: 1, destinationLabId: env.people.labA.id },
      randomUUID(),
    );
    if (!created.ok) throw new Error('setup');
    const la2 = await env.signIn('la.b@example.org');
    const list = await json<{ data: unknown[] }>(await call(shipments.GET, { cookie: la2 }));
    expect(list.data).toHaveLength(0);
    expect(
      (await call(shipment.GET, { cookie: la2, params: { id: created.data.shipmentId! } })).status,
    ).toBe(404);
    const la = await env.signIn('la.a@example.org');
    expect(
      (await call(shipment.GET, { cookie: la, params: { id: created.data.shipmentId! } })).status,
    ).toBe(200);
    expect(
      (await json<{ data: unknown[] }>(await call(transferRequests.GET, { cookie: la2 }))).data,
    ).toHaveLength(0);
  });

  it('the Central Manager’s organisation-wide access does not bypass business rules', async () => {
    const cmCtx = contextFor(env.people.cm, { kind: 'ALL' });
    const created = await stockService.createItem(
      env.runtime.deps,
      cmCtx,
      { name: 'Kit', quantity: 2, unitCostPaise: 1, destinationLabId: env.people.labA.id },
      randomUUID(),
    );
    if (!created.ok) throw new Error('setup');
    const detail = await shipmentsService.get(env.runtime.deps, cmCtx, created.data.shipmentId!);
    const cm = await env.signIn('cm@example.org');
    // Only the receiving Lab Associate can accept a shipment to a lab: the CM is refused.
    const res = await call(receive.POST, {
      method: 'POST',
      cookie: cm,
      params: { id: detail!.id },
      body: {
        expectedVersion: detail!.version,
        lines: [{ shipmentLineId: detail!.lines[0]!.id, quantityAccepted: 2, quantityFlagged: 0 }],
      },
    });
    expect(res.status).toBe(403);
    // The Lab Associate can.
    const la = await env.signIn('la.a@example.org');
    const ok = await call(receive.POST, {
      method: 'POST',
      cookie: la,
      params: { id: detail!.id },
      body: {
        expectedVersion: detail!.version,
        lines: [{ shipmentLineId: detail!.lines[0]!.id, quantityAccepted: 2, quantityFlagged: 0 }],
      },
    });
    expect(ok.status).toBe(200);
  });
});
