/* eslint-disable @typescript-eslint/no-explicit-any -- JSON responses are inspected loosely in tests */
/**
 * Central Manager endpoints end to end through the real routes: happy paths, validation, conflicts,
 * duplicate submissions, uploads and unexpected database errors.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import * as home from '@/app/api/v1/home/route';
import * as labs from '@/app/api/v1/labs/route';
import * as lab from '@/app/api/v1/labs/[id]/route';
import * as labDeactivate from '@/app/api/v1/labs/[id]/deactivate/route';
import * as staff from '@/app/api/v1/staff/route';
import * as stock from '@/app/api/v1/stock/route';
import * as imports from '@/app/api/v1/stock/imports/route';
import * as importPreview from '@/app/api/v1/stock/imports/preview/route';
import * as items from '@/app/api/v1/items/route';
import * as item from '@/app/api/v1/items/[id]/route';
import * as itemHistory from '@/app/api/v1/items/[id]/history/route';
import * as shipments from '@/app/api/v1/shipments/route';
import * as shipment from '@/app/api/v1/shipments/[id]/route';
import * as receive from '@/app/api/v1/shipments/[id]/receive/route';
import * as transferRequests from '@/app/api/v1/transfer-requests/route';
import * as decline from '@/app/api/v1/transfer-requests/[id]/decline/route';
import * as transfers from '@/app/api/v1/transfers/route';
import * as problems from '@/app/api/v1/problems/route';
import * as audits from '@/app/api/v1/audits/route';
import * as checklist from '@/app/api/v1/checklist/route';
import * as dayEnd from '@/app/api/v1/day-end/route';
import * as photos from '@/app/api/v1/photos/route';
import * as photo from '@/app/api/v1/photos/[id]/route';
import { transfersService } from '@/server/services';
import { setHttpRuntimeForTests } from '@/server/http/runtime';
import { PNG, call, setupApi, type ApiEnv } from './api-helpers';
import { contextFor } from '../../unit/services/helpers';

vi.setConfig({ testTimeout: 60_000 });
let env: ApiEnv;
let cm: string;
beforeEach(async () => {
  env = await setupApi();
  cm = await env.signIn('0');
}, 60_000);
afterEach(async () => {
  await env.close();
}, 60_000);

type Body<T = any> = {
  data: T;
  error: {
    code: string;
    message: string;
    fieldErrors?: unknown[];
    rowErrors?: { row: number }[];
    current?: { version: number };
  };
  page: { total: number };
};
const read = async <T = any>(res: Response) => (await res.json()) as Body<T>;

const csv = (text: string, name = 'stock.csv', type = 'text/csv') => {
  const f = new FormData();
  f.append('file', new File([text], name, { type }));
  return f;
};

async function createItem(quantity: number, extra: Record<string, unknown> = {}) {
  const res = await call(items.POST, {
    method: 'POST',
    cookie: cm,
    body: { name: 'Sensor', quantity, unitCostPaise: 25_000, ...extra },
  });
  expect(res.status).toBe(201);
  return (await read(res)).data as { id: string; shipmentId?: string };
}

describe('labs, staff and home', () => {
  it('creates, reads, edits and deactivates a lab; duplicates and stale versions are refused', async () => {
    const created = await call(labs.POST, {
      method: 'POST',
      cookie: cm,
      body: { name: 'Lab C', collegeKey: 'COL-C', collegeName: 'College C', location: 'Block 1' },
    });
    expect(created.status).toBe(201);
    const labC = (await read(created)).data;
    expect(
      (await read(await call(lab.GET, { cookie: cm, params: { id: labC.id } }))).data,
    ).toMatchObject({ name: 'Lab C', collegeKey: 'COL-C', allocations: [] });
    const dup = await call(labs.POST, {
      method: 'POST',
      cookie: cm,
      body: { name: 'Again', collegeKey: 'col-c', collegeName: 'X', location: 'Y' },
    });
    expect(dup.status).toBe(409);
    expect((await read(dup)).error.code).toBe('DUPLICATE');
    const edited = await call(lab.PATCH, {
      method: 'PATCH',
      cookie: cm,
      params: { id: labC.id },
      body: { expectedVersion: 1, location: 'Block 2' },
    });
    expect((await read(edited)).data.version).toBe(2);
    const stale = await call(lab.PATCH, {
      method: 'PATCH',
      cookie: cm,
      params: { id: labC.id },
      body: { expectedVersion: 1, location: 'Old' },
    });
    expect(stale.status).toBe(409);
    expect((await read(stale)).error).toMatchObject({
      code: 'ITEM_CHANGED',
      current: { version: 2 },
    });
    const deact = await call(labDeactivate.POST, {
      method: 'POST',
      cookie: cm,
      params: { id: labC.id },
      body: { expectedVersion: 2 },
    });
    expect((await read(deact)).data.lifecycle).toBe('DEACTIVATED'); // empty lab finishes at once
    const list = await read(
      await call(labs.GET, { cookie: cm, query: { lifecycle: 'DEACTIVATED' } }),
    );
    expect(list.page.total).toBe(1);
  });

  it('creates staff with a unique NIAT ID and email, and serves Home', async () => {
    expect(
      (
        await call(staff.POST, {
          method: 'POST',
          cookie: cm,
          body: { name: 'A', niatId: 'n-la-a', role: 'INSTRUCTOR' },
        })
      ).status,
    ).toBe(409);
    expect(
      (
        await call(staff.POST, {
          method: 'POST',
          cookie: cm,
          body: { name: 'A', niatId: 'N-NEW-A', email: 'LA.A@example.org', role: 'INSTRUCTOR' },
        })
      ).status,
    ).toBe(409);
    const bad = await call(staff.POST, {
      method: 'POST',
      cookie: cm,
      body: { name: '', email: 'not-an-email', role: 'CENTRAL_MANAGER' },
    });
    expect(bad.status).toBe(422);
    expect((await read(bad)).error.fieldErrors?.length).toBeGreaterThanOrEqual(4); // name, niatId, email, role
    const h = await read(await call(home.GET, { cookie: cm }));
    expect(h.data.pending.map((p: { kind: string }) => p.kind)).toEqual([
      'TRANSFER_REQUESTS_TO_DECIDE',
      'FLAGGED_ITEMS',
      'LABS_CLOSING',
      'LABS_NOT_CLOSED_DAY',
    ]);
  });
});

describe('stock, import and items', () => {
  it('imports a valid CSV atomically and previews without saving', async () => {
    const file =
      'Name,Quantity,Unit cost,Serial or tag number,Batch\nArduino,25,"1,450.50",,B-1\nScope,1,25000,SC-1,B-1\n';
    const preview = await call(importPreview.POST, { method: 'POST', cookie: cm, form: csv(file) });
    expect(preview.status).toBe(200);
    expect((await read(preview)).data).toMatchObject({
      fileName: 'stock.csv',
      rowCount: 2,
      unitCount: 26,
      totalValuePaise: 25 * 145_050 + 2_500_000,
    });
    expect((await read(await call(stock.GET, { cookie: cm }))).page.total).toBe(0);
    const res = await call(imports.POST, { method: 'POST', cookie: cm, form: csv(file) });
    expect(res.status).toBe(201);
    expect((await read(res)).data.createdItems).toBe(2);
    const rows = await read(await call(stock.GET, { cookie: cm, query: { q: 'arduino' } }));
    expect(rows.data[0]).toMatchObject({
      name: 'Arduino',
      quantity: 25,
      status: 'WITH_CENTRAL_MANAGER',
    });
  });

  it('refuses invalid contents (422 with row errors), duplicate serials, Excel (415) and oversized files (413)', async () => {
    await createItem(1, { serialOrTag: 'SC-9' });
    const bad = await call(imports.POST, {
      method: 'POST',
      cookie: cm,
      form: csv(
        'Name,Quantity,Unit cost,Serial or tag number\nGood,1,10,\n,abc,-1,\nDup,1,5,sc-9\n',
      ),
    });
    expect(bad.status).toBe(422);
    expect((await read(bad)).error.rowErrors!.map((e) => e.row)).toEqual(
      expect.arrayContaining([2, 3]),
    );
    expect(
      (await call(imports.POST, { method: 'POST', cookie: cm, form: csv('Qty\n1\n') })).status,
    ).toBe(422);
    const xlsx = await call(imports.POST, {
      method: 'POST',
      cookie: cm,
      form: csv(
        'PK...',
        'stock.xlsx',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      ),
    });
    expect(xlsx.status).toBe(415);
    expect((await read(xlsx)).error.message).toMatch(/Excel/);
    const huge = await call(imports.POST, {
      method: 'POST',
      cookie: cm,
      form: csv('Name,Quantity,Unit cost\n' + 'x,1,1\n'.repeat(30_000)),
    });
    expect(huge.status).toBe(413);
    expect((await read(await call(stock.GET, { cookie: cm }))).page.total).toBe(1); // only the pre-existing item
  });

  it('creates, reads, corrects an item and serves its history flat or grouped', async () => {
    const created = await createItem(3, { destinationLabId: env.people.labA.id });
    const detail = await read(await call(item.GET, { cookie: cm, params: { id: created.id } }));
    expect(detail.data.allocations[0]).toMatchObject({
      status: 'IN_TRANSIT',
      responsible: { role: 'CENTRAL_MANAGER' },
    });
    const fixed = await call(item.PATCH, {
      method: 'PATCH',
      cookie: cm,
      params: { id: created.id },
      body: { expectedVersion: 1, name: 'Sensor v2' },
    });
    expect((await read(fixed)).data.name).toBe('Sensor v2');
    expect(
      (
        await call(item.PATCH, {
          method: 'PATCH',
          cookie: cm,
          params: { id: created.id },
          body: { expectedVersion: 2, quantity: 9 },
        })
      ).status,
    ).toBe(422);
    const flat = await read(
      await call(itemHistory.GET, { cookie: cm, params: { id: created.id } }),
    );
    expect(flat.page.total).toBe(3);
    const grouped = await read(
      await call(itemHistory.GET, {
        cookie: cm,
        params: { id: created.id },
        query: { grouped: 'true' },
      }),
    );
    expect(grouped.data.map((g: { lines: unknown[] }) => g.lines.length).sort()).toEqual([1, 2]);
  });

  it('validates quantities, statuses, identifiers, JSON and idempotency keys', async () => {
    expect(
      (
        await call(items.POST, {
          method: 'POST',
          cookie: cm,
          body: { name: 'X', quantity: 0, unitCostPaise: 1 },
        })
      ).status,
    ).toBe(422);
    expect(
      (
        await call(items.POST, {
          method: 'POST',
          cookie: cm,
          body: { name: 'X', quantity: '5', unitCostPaise: 1 },
        })
      ).status,
    ).toBe(422);
    expect(
      (await call(items.POST, { method: 'POST', cookie: cm, body: { quantity: 1 } })).status,
    ).toBe(422);
    expect((await call(stock.GET, { cookie: cm, query: { status: 'LOST' } })).status).toBe(422);
    expect((await call(item.GET, { cookie: cm, params: { id: 'not-a-uuid' } })).status).toBe(404);
    expect((await call(item.GET, { cookie: cm, params: { id: randomUUID() } })).status).toBe(404);
    const malformed = await call(items.POST, { method: 'POST', cookie: cm, rawBody: '{"name": ' });
    expect(malformed.status).toBe(400);
    const noKey = await call(items.POST, {
      method: 'POST',
      cookie: cm,
      key: null,
      body: { name: 'X', quantity: 1, unitCostPaise: 1 },
    });
    expect(noKey.status).toBe(400);
    expect((await read(noKey)).error.code).toBe('BAD_REQUEST');
    expect((await call(stock.GET, { cookie: cm, query: { unknown: '1' } })).status).toBe(422);
  });
});

describe('shipments, hand-back and transfers', () => {
  it('ships, refuses invalid destinations, and replays a double submission once', async () => {
    const created = await createItem(10);
    const alloc = (await read(await call(item.GET, { cookie: cm, params: { id: created.id } })))
      .data.allocations[0];
    const body = {
      toLabId: env.people.labA.id,
      lines: [{ allocationId: alloc.allocationId, expectedVersion: alloc.version, quantity: 4 }],
    };
    expect(
      (
        await call(shipments.POST, {
          method: 'POST',
          cookie: cm,
          body: { ...body, toLabId: randomUUID() },
        })
      ).status,
    ).toBe(404);
    const key = randomUUID();
    const [a, b] = await Promise.all([
      call(shipments.POST, { method: 'POST', cookie: cm, key, body }),
      call(shipments.POST, { method: 'POST', cookie: cm, key, body }),
    ]);
    expect([a.status, b.status]).toEqual([201, 201]);
    expect(
      [a.headers.get('idempotent-replayed'), b.headers.get('idempotent-replayed')].filter(Boolean),
    ).toEqual(['true']);
    expect((await read(a)).data.id).toBe((await read(b)).data.id);
    const list = await read(await call(shipments.GET, { cookie: cm }));
    expect(list.page.total).toBe(1);
    // A second shipment from the stale version: first action won.
    const stale = await call(shipments.POST, { method: 'POST', cookie: cm, body });
    expect(stale.status).toBe(409);
    expect((await read(stale)).error.code).toBe('ITEM_CHANGED');
    // Too many units.
    const now = (
      await read(await call(item.GET, { cookie: cm, params: { id: created.id } }))
    ).data.allocations.find((x: { status: string }) => x.status === 'WITH_CENTRAL_MANAGER');
    const tooMany = await call(shipments.POST, {
      method: 'POST',
      cookie: cm,
      body: {
        toLabId: env.people.labA.id,
        lines: [{ allocationId: now.allocationId, expectedVersion: now.version, quantity: 7 }],
      },
    });
    expect(tooMany.status).toBe(422);
  });

  it('decline needs a note; a transfer of student-held stock is refused; problems list reads', async () => {
    const la2 = contextFor(env.people.la2, { kind: 'LABS', labIds: [env.people.labB.id] });
    const req = await transfersService.createRequest(
      env.runtime.deps,
      la2,
      { lines: [{ description: 'Wire', quantity: 2 }], reason: 'Class' },
      randomUUID(),
    );
    if (!req.ok) throw new Error('setup');
    const pending = await read(
      await call(transferRequests.GET, { cookie: cm, query: { state: 'WAITING' } }),
    );
    expect(pending.data[0]).toMatchObject({ id: req.data.id, lab: { name: 'Lab B' } });
    const noNote = await call(decline.POST, {
      method: 'POST',
      cookie: cm,
      params: { id: req.data.id },
      body: { expectedVersion: 1 },
    });
    expect(noNote.status).toBe(422);
    expect((await read(noNote)).error.code).toBe('NOTE_REQUIRED');
    expect(
      (
        await call(decline.POST, {
          method: 'POST',
          cookie: cm,
          params: { id: req.data.id },
          body: { expectedVersion: 1, note: 'No stock' },
        })
      ).status,
    ).toBe(200);
    const bad = await call(transfers.POST, {
      method: 'POST',
      cookie: cm,
      body: {
        fromLabId: env.people.labA.id,
        toLabId: env.people.labA.id,
        lines: [{ allocationId: randomUUID(), expectedVersion: 1, quantity: 1 }],
      },
    });
    expect(bad.status).toBe(422);
    expect((await read(await call(problems.GET, { cookie: cm }))).page.total).toBe(0);
  });

  it('the shipment detail and receipt routes return contract shapes', async () => {
    const created = await createItem(2, { destinationLabId: env.people.labA.id });
    const s = await read(
      await call(shipment.GET, { cookie: cm, params: { id: created.shipmentId! } }),
    );
    expect(s.data).toMatchObject({
      kind: 'CENTRAL_TO_LAB',
      state: 'IN_TRANSIT',
      toLab: { name: 'Lab A' },
    });
    const la = await env.signIn('N-LA-A');
    const r = await call(receive.POST, {
      method: 'POST',
      cookie: la,
      params: { id: created.shipmentId! },
      body: {
        expectedVersion: 1,
        lines: [
          {
            shipmentLineId: s.data.lines[0].id,
            quantityAccepted: 1,
            quantityFlagged: 1,
            flagReason: 'DAMAGED',
          },
        ],
      },
    });
    expect(r.status).toBe(422); // note required for flagged units
  });
});

describe('audits, checklist, day-end and photos', () => {
  it('serves audit results, saves the checklist from tomorrow, and lists day-end', async () => {
    expect((await read(await call(audits.GET, { cookie: cm }))).page.total).toBe(0);
    const saved = await call(checklist.PUT, {
      method: 'PUT',
      cookie: cm,
      body: { items: [{ label: 'Lock cupboard' }] },
    });
    expect((await read(saved)).data.effectiveFrom).toBe('2026-12-03');
    expect((await call(checklist.GET, { cookie: cm })).status).toBe(404); // nothing in force today yet
    expect(
      (await read(await call(checklist.GET, { cookie: cm, query: { day: '2026-12-03' } }))).data
        .items,
    ).toHaveLength(1);
    expect(
      (await call(checklist.PUT, { method: 'PUT', cookie: cm, body: { items: [] } })).status,
    ).toBe(422);
    const de = await read(await call(dayEnd.GET, { cookie: cm, query: { day: '2026-12-02' } }));
    expect(de.data.map((d: { closed: boolean }) => d.closed)).toEqual([false, false]);
    expect((await call(dayEnd.GET, { cookie: cm, query: { day: 'yesterday' } })).status).toBe(422);
  });

  it('uploads a real image, refuses other types and sizes, and serves it only to permitted people', async () => {
    const form = (bytes: Uint8Array, step = 'FLAG') => {
      const f = new FormData();
      f.append('file', new File([bytes as BlobPart], 'p.png', { type: 'image/png' }));
      f.append('step', step);
      return f;
    };
    const up = await call(photos.POST, { method: 'POST', cookie: cm, form: form(PNG) });
    expect(up.status).toBe(201);
    const { photoId } = (await read(up)).data;
    const fake = await call(photos.POST, {
      method: 'POST',
      cookie: cm,
      form: form(new TextEncoder().encode('<script>alert(1)</script>')),
    });
    expect(fake.status).toBe(415);
    expect(
      (
        await call(photos.POST, {
          method: 'POST',
          cookie: cm,
          form: form(new Uint8Array(300_000).fill(0xff)),
        })
      ).status,
    ).toBe(413);
    expect(
      (await call(photos.POST, { method: 'POST', cookie: cm, form: form(PNG, 'SELFIE') })).status,
    ).toBe(422);
    const got = await call(photo.GET, { cookie: cm, params: { id: photoId } });
    expect(got.status).toBe(200);
    expect(got.headers.get('content-type')).toBe('image/png');
    expect(new Uint8Array(await got.arrayBuffer())).toEqual(PNG);
    // A Lab Associate can't read a photo that isn't attached to their lab's records.
    const la = await env.signIn('N-LA-A');
    expect((await call(photo.GET, { cookie: la, params: { id: photoId } })).status).toBe(404);
    expect(env.photoStore.objects.size).toBe(1); // write-once objects, nothing for refused uploads
  });
});

describe('unexpected database failure', () => {
  it('returns a generic 500 with no internals and logs it', async () => {
    const broken = {
      ...env.runtime,
      deps: {
        ...env.runtime.deps,
        db: new Proxy(env.runtime.deps.db, {
          get(target, prop, receiver) {
            if (prop === 'transaction')
              return () =>
                Promise.reject(
                  new Error('connection terminated: password=hunter2 at pg/lib/client.js:132'),
                );
            return Reflect.get(target, prop, receiver);
          },
        }),
      },
    };
    setHttpRuntimeForTests(broken);
    const res = await call(labs.POST, {
      method: 'POST',
      cookie: cm,
      body: { name: 'L', collegeKey: 'K2', collegeName: 'C', location: 'X' },
    });
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(text).toContain('Nothing was saved');
    expect(text).not.toMatch(/hunter2|pg\/lib|stack|connection terminated/);
    expect(JSON.parse(text).error.requestId).toBe(res.headers.get('x-request-id'));
    expect(env.logs.some((l) => l.level === 'error')).toBe(true);
    setHttpRuntimeForTests(env.runtime);
  });
});
