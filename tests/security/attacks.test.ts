/**
 * Security regression tests (security audit, 2026-12-02). Every test attacks the REAL /api/v1 route files
 * against a throwaway in-process PostgreSQL (PGlite) with test identities. Nothing touches a shared database.
 * See docs/audits/SECURITY_AUDIT.md and DATA_INTEGRITY_AUDIT.md for the findings these guard.
 */
/* eslint-disable @typescript-eslint/no-explicit-any -- JSON responses are inspected loosely */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { sql } from 'drizzle-orm';
import { assertSafeKey } from '@/server/storage/photo-store';
import * as signIn from '@/app/api/v1/auth/sign-in/route';
import * as labs from '@/app/api/v1/labs/route';
import * as lab from '@/app/api/v1/labs/[id]/route';
import * as labStaff from '@/app/api/v1/labs/[id]/staff/route';
import * as labDeactivate from '@/app/api/v1/labs/[id]/deactivate/route';
import * as staff from '@/app/api/v1/staff/route';
import * as person from '@/app/api/v1/staff/[id]/route';
import * as reassign from '@/app/api/v1/staff/[id]/reassign/route';
import * as stock from '@/app/api/v1/stock/route';
import * as items from '@/app/api/v1/items/route';
import * as item from '@/app/api/v1/items/[id]/route';
import * as shipments from '@/app/api/v1/shipments/route';
import * as shipment from '@/app/api/v1/shipments/[id]/route';
import * as receive from '@/app/api/v1/shipments/[id]/receive/route';
import * as transfers from '@/app/api/v1/transfers/route';
import * as decline from '@/app/api/v1/transfer-requests/[id]/decline/route';
import * as photos from '@/app/api/v1/photos/route';
import * as photo from '@/app/api/v1/photos/[id]/route';
import * as problems from '@/app/api/v1/problems/route';
import { transfersService } from '@/server/services';
import { PNG, call, setupApi, type ApiEnv } from '../integration/api/api-helpers';
import { contextFor } from '../unit/services/helpers';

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

/** Whole-database fingerprint: row counts of every table, total units, sum of every row version. */
async function fingerprint() {
  const tables = (await env.db.execute(
    sql`select tablename from pg_tables where schemaname = 'public' and tablename not like '__drizzle%' order by 1`,
  )) as unknown as { rows: { tablename: string }[] };
  const out: Record<string, string> = {};
  for (const { tablename } of tables.rows) {
    if (
      tablename === 'auth_attempts' ||
      tablename === 'idempotency_keys' ||
      tablename === 'sessions'
    )
      continue; // bookkeeping, not inventory state
    const r = (await env.db.execute(
      sql.raw(
        `select count(*)::text as n${
          [
            'users',
            'labs',
            'items',
            'allocations',
            'shipments',
            'transfer_requests',
            'audits',
            'student_requests',
          ].includes(tablename)
            ? ', coalesce(sum(version),0)::text as v'
            : ''
        } from "${tablename}"`,
      ),
    )) as unknown as { rows: { n: string; v?: string }[] };
    out[tablename] = `${r.rows[0]!.n}/${r.rows[0]!.v ?? '-'}`;
  }
  const units = (await env.db.execute(
    sql`select coalesce(sum(quantity),0)::text as u, string_agg(status::text || ':' || quantity, ',' order by id) as s from allocations`,
  )) as unknown as { rows: { u: string; s: string | null }[] };
  out.units = units.rows[0]!.u;
  out.placements = units.rows[0]!.s ?? '';
  return out;
}

async function newItem(quantity: number, destinationLabId?: string) {
  const res = await call(items.POST, {
    method: 'POST',
    cookie: cm,
    body: {
      name: 'Probe kit',
      quantity,
      unitCostPaise: 100,
      ...(destinationLabId ? { destinationLabId } : {}),
    },
  });
  const created = (await read(res)).data;
  const detail = (await read(await call(item.GET, { cookie: cm, params: { id: created.id } })))
    .data;
  return {
    id: created.id as string,
    shipmentId: created.shipmentId as string | undefined,
    alloc: detail.allocations[0],
  };
}

describe('injection and input handling', () => {
  it('SQL-injection payloads in search and filters are treated as plain text', async () => {
    await newItem(3);
    const payloads = [`' OR '1'='1`, `%`, `_`, `\\`, `"; drop table users; --`, `') or 1=1 --`];
    for (const q of payloads) {
      for (const handler of [stock.GET, labs.GET, staff.GET]) {
        const res = await call(handler, { cookie: cm, query: { q } });
        expect(res.status, `q=${q}`).toBe(200);
        expect((await read(res)).page.total, `q=${q} matches nothing`).toBe(0);
      }
    }
    const users = (await env.db.execute(sql`select count(*)::int as n from users`)) as unknown as {
      rows: { n: number }[];
    };
    expect(users.rows[0]!.n).toBeGreaterThan(0);
    // Enum filters refuse anything that isn't an approved value.
    expect(
      (await call(problems.GET, { cookie: cm, query: { source: `FLAGGED' OR 1=1` } })).status,
    ).toBe(422);
  });

  it('mass assignment: server-owned fields in request bodies are ignored or refused', async () => {
    const created = await read(
      await call(labs.POST, {
        method: 'POST',
        cookie: cm,
        body: {
          name: 'MA Lab',
          collegeKey: 'MA-1',
          collegeName: 'C',
          location: 'L',
          lifecycle: 'DEACTIVATED',
          version: 99,
          id: randomUUID(),
          labAssociateId: env.people.la.id,
        },
      }),
    );
    expect(created.data).toMatchObject({ lifecycle: 'ACTIVE', version: 1, labAssociateId: null });
    expect(
      (
        await call(staff.POST, {
          method: 'POST',
          cookie: cm,
          body: { name: 'X', email: 'x@example.org', role: 'CENTRAL_MANAGER' },
        })
      ).status,
    ).toBe(422);
    const patched = await call(person.PATCH, {
      method: 'PATCH',
      cookie: cm,
      params: { id: env.people.la.id },
      body: {
        expectedVersion: 2,
        status: 'DEACTIVATED',
        passwordHash: 'x',
        mustChangePassword: false,
      },
    });
    expect(patched.status).toBe(200);
    expect((await read(patched)).data.status).toBe('ACTIVE');
    expect(
      (
        await call(person.PATCH, {
          method: 'PATCH',
          cookie: cm,
          params: { id: env.people.la.id },
          body: { expectedVersion: 3, role: 'CENTRAL_MANAGER' },
        })
      ).status,
    ).toBe(422);
    const it1 = await newItem(5);
    for (const field of ['totalQuantity', 'quantity', 'status', 'responsibleUserId', 'labId'])
      expect(
        (
          await call(item.PATCH, {
            method: 'PATCH',
            cookie: cm,
            params: { id: it1.id },
            body: { expectedVersion: 1, [field]: 1 },
          })
        ).status,
        field,
      ).toBe(422);
  });

  it('uploads: the real type is checked, client file names never reach storage, and keys cannot escape', async () => {
    const form = (bytes: Uint8Array | string, name: string, type: string) => {
      const f = new FormData();
      f.append('file', new File([bytes as BlobPart], name, { type }));
      f.append('step', 'FLAG');
      return f;
    };
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>`;
    expect(
      (
        await call(photos.POST, {
          method: 'POST',
          cookie: cm,
          form: form(svg, 'x.png', 'image/png'),
        })
      ).status,
    ).toBe(415);
    expect(
      (
        await call(photos.POST, {
          method: 'POST',
          cookie: cm,
          form: form('<html><script>alert(1)</script>', 'x.jpg', 'image/jpeg'),
        })
      ).status,
    ).toBe(415);
    const ok = await call(photos.POST, {
      method: 'POST',
      cookie: cm,
      form: form(PNG, '../../../etc/passwd.png', 'image/png'),
    });
    expect(ok.status).toBe(201);
    const keys = [...env.photoStore.objects.keys()];
    expect(keys).toHaveLength(1);
    expect(keys[0]).toMatch(/^photos\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.png$/);
    const got = await call(photo.GET, {
      cookie: cm,
      params: { id: (await read(ok)).data.photoId },
    });
    expect(got.headers.get('content-security-policy')).toBe("default-src 'none'");
    expect(got.headers.get('x-content-type-options')).toBe('nosniff');
    for (const bad of ['../x', '/etc/passwd', 'a/../../b', 'C:\\x', 'http://evil/x'])
      expect(() => assertSafeKey(bad), bad).toThrow();
  });
});

describe('authentication hardening', () => {
  it('rotating X-Forwarded-For does not bypass the per-email sign-in limit', async () => {
    for (let i = 0; i < 5; i++)
      await call(signIn.POST, {
        method: 'POST',
        headers: { 'x-forwarded-for': `10.0.0.${i}` },
        body: { email: 'la.a@example.org', password: 'wrong guess here' },
      });
    const blocked = await call(signIn.POST, {
      method: 'POST',
      headers: { 'x-forwarded-for': '10.9.9.9' },
      body: { email: 'la.a@example.org', password: 'still wrong' },
    });
    expect(blocked.status).toBe(429);
  });

  it('the session cookie is Secure when the app is served over https', async () => {
    env.runtime.config.secureCookies = true;
    const res = await call(signIn.POST, {
      method: 'POST',
      body: { email: 'cm@example.org', password: 'correct horse battery staple' },
    });
    expect(res.headers.get('set-cookie')).toMatch(/; HttpOnly; SameSite=Lax; Max-Age=\d+; Secure$/);
  });
});

describe('authorization: no impersonation, no IDOR', () => {
  it('lab staff cannot reach another lab’s records; the receiver is always the signed-in account', async () => {
    const created = await newItem(2, env.people.labA.id);
    const la2 = await env.signIn('la.b@example.org');
    expect(
      (await call(shipment.GET, { cookie: la2, params: { id: created.shipmentId! } })).status,
    ).toBe(404);
    const s = (
      await read(await call(shipment.GET, { cookie: cm, params: { id: created.shipmentId! } }))
    ).data;
    const body = {
      expectedVersion: s.version,
      lines: [{ shipmentLineId: s.lines[0].id, quantityAccepted: 2, quantityFlagged: 0 }],
      receivedById: env.people.cm.id,
      actorId: env.people.cm.id,
    };
    expect(
      (await call(receive.POST, { method: 'POST', cookie: la2, params: { id: s.id }, body }))
        .status,
    ).toBe(404);
    const la = await env.signIn('la.a@example.org');
    expect(
      (await call(receive.POST, { method: 'POST', cookie: la, params: { id: s.id }, body })).status,
    ).toBe(200);
    const line = (await env.db.execute(
      sql`select received_by_id from shipment_lines where id = ${s.lines[0].id}`,
    )) as unknown as { rows: { received_by_id: string }[] };
    expect(line.rows[0]!.received_by_id).toBe(env.people.la.id); // forged receivedById/actorId ignored
    const history = (await env.db.execute(
      sql`select actor_id from history_lines where shipment_id = ${s.id} and event_type = 'ACCEPTED'`,
    )) as unknown as { rows: { actor_id: string }[] };
    expect(history.rows.every((h) => h.actor_id === env.people.la.id)).toBe(true);
  });

  it('only the Central Manager changes responsibility, and only to a valid person', async () => {
    const la = await env.signIn('la.a@example.org');
    const before = await fingerprint();
    // A Lab Associate trying to reassign or replace staff.
    expect(
      (
        await call(labStaff.PUT, {
          method: 'PUT',
          cookie: la,
          params: { id: env.people.labA.id },
          body: { expectedVersion: 1, labAssociateId: env.people.la2.id, instructorId: null },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await call(reassign.POST, {
          method: 'POST',
          cookie: la,
          params: { id: env.people.la.id },
          body: { expectedVersion: 2, toUserId: env.people.la2.id },
        })
      ).status,
    ).toBe(403);
    // The CM replacing with someone invalid: a student, an Instructor for a Lab Associate, themselves, an unknown id.
    for (const toUserId of [
      env.people.student.id,
      env.people.instructor.id,
      env.people.la.id,
      randomUUID(),
    ]) {
      const res = await call(reassign.POST, {
        method: 'POST',
        cookie: cm,
        params: { id: env.people.la.id },
        body: { expectedVersion: 2, toUserId },
      });
      expect([404, 409, 422], `replace with ${toUserId}`).toContain(res.status);
    }
    expect(await fingerprint()).toEqual(before);
  });
});

describe('inventory integrity: refused operations leave no partial changes', () => {
  it('negative, zero, fractional and excessive quantities; invalid transitions; unauthorised correction', async () => {
    const it1 = await newItem(10);
    const la = await env.signIn('la.a@example.org');
    const before = await fingerprint();
    const ship = (quantity: unknown, extra: object = {}) =>
      call(shipments.POST, {
        method: 'POST',
        cookie: cm,
        body: {
          toLabId: env.people.labA.id,
          lines: [
            { allocationId: it1.alloc.allocationId, expectedVersion: it1.alloc.version, quantity },
          ],
          ...extra,
        },
      });
    for (const q of [-5, 0, 1.5, 11, '3', null])
      expect((await ship(q)).status, `quantity ${q}`).toBeGreaterThanOrEqual(400);
    // Two lines where the second is invalid: the first must not be applied either.
    const it2 = await newItem(2);
    const mid = await fingerprint();
    const multi = await call(shipments.POST, {
      method: 'POST',
      cookie: cm,
      body: {
        toLabId: env.people.labA.id,
        lines: [
          { allocationId: it1.alloc.allocationId, expectedVersion: 1, quantity: 4 },
          { allocationId: it2.alloc.allocationId, expectedVersion: 1, quantity: 3 },
        ],
      },
    });
    expect(multi.status).toBe(422);
    expect(await fingerprint()).toEqual(mid);
    // Invalid transition: transfer stock that is With Central Manager (not In lab).
    expect(
      (
        await call(transfers.POST, {
          method: 'POST',
          cookie: cm,
          body: {
            fromLabId: env.people.labA.id,
            toLabId: env.people.labB.id,
            lines: [{ allocationId: it1.alloc.allocationId, expectedVersion: 1, quantity: 1 }],
          },
        })
      ).status,
    ).toBeGreaterThanOrEqual(400);
    // Lab Associate correcting stock.
    expect(
      (
        await call(item.PATCH, {
          method: 'PATCH',
          cookie: la,
          params: { id: it1.id },
          body: { expectedVersion: 1, name: 'Mine now' },
        })
      ).status,
    ).toBe(403);
    expect((await fingerprint()).units).toBe(mid.units);
    void before;
  });

  it('duplicate inventory: double shipment and double acceptance apply once', async () => {
    const it1 = await newItem(6);
    const body = {
      toLabId: env.people.labA.id,
      lines: [{ allocationId: it1.alloc.allocationId, expectedVersion: 1, quantity: 6 }],
    };
    const results = await Promise.all([
      call(shipments.POST, { method: 'POST', cookie: cm, body }),
      call(shipments.POST, { method: 'POST', cookie: cm, body }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    const s = (await read(results.find((r) => r.status === 201)!)).data;
    const la = await env.signIn('la.a@example.org');
    const receipt = {
      expectedVersion: 1,
      lines: [{ shipmentLineId: s.lines[0].id, quantityAccepted: 6, quantityFlagged: 0 }],
    };
    const accepted = await Promise.all([
      call(receive.POST, { method: 'POST', cookie: la, params: { id: s.id }, body: receipt }),
      call(receive.POST, { method: 'POST', cookie: la, params: { id: s.id }, body: receipt }),
    ]);
    expect(accepted.map((r) => r.status).sort()).toEqual([200, 409]);
    const units = (await env.db.execute(
      sql`select status, sum(quantity)::int as q from allocations where item_id = ${it1.id} group by status`,
    )) as unknown as { rows: { status: string; q: number }[] };
    expect(units.rows).toEqual([{ status: 'IN_LAB', q: 6 }]);
  });

  it('concurrent reservation of the same stock for two transfers: one wins', async () => {
    const created = await newItem(4, env.people.labA.id);
    const s = (
      await read(await call(shipment.GET, { cookie: cm, params: { id: created.shipmentId! } }))
    ).data;
    const la = await env.signIn('la.a@example.org');
    await call(receive.POST, {
      method: 'POST',
      cookie: la,
      params: { id: s.id },
      body: {
        expectedVersion: 1,
        lines: [{ shipmentLineId: s.lines[0].id, quantityAccepted: 4, quantityFlagged: 0 }],
      },
    });
    const inLab = (await read(await call(item.GET, { cookie: cm, params: { id: created.id } })))
      .data.allocations[0];
    const body = {
      fromLabId: env.people.labA.id,
      toLabId: env.people.labB.id,
      lines: [{ allocationId: inLab.allocationId, expectedVersion: inLab.version, quantity: 3 }],
    };
    const r = await Promise.all(
      [1, 2].map(() => call(transfers.POST, { method: 'POST', cookie: cm, body })),
    );
    expect(r.map((x) => x.status).sort()).toEqual([201, 409]);
  });

  it('a lab with outstanding stock cannot be Deactivated; a second decision on a request is refused', async () => {
    await newItem(2, env.people.labA.id); // In transit to Lab A: outstanding
    const res = await read(
      await call(labDeactivate.POST, {
        method: 'POST',
        cookie: cm,
        params: { id: env.people.labA.id },
        body: { expectedVersion: 1 },
      }),
    );
    expect(res.data.lifecycle).toBe('CLOSING');
    expect(
      (
        await call(labDeactivate.POST, {
          method: 'POST',
          cookie: cm,
          params: { id: env.people.labA.id },
          body: { expectedVersion: 2 },
        })
      ).status,
    ).toBe(409);
    const req = await transfersService.createRequest(
      env.runtime.deps,
      contextFor(env.people.la2, { kind: 'LABS', labIds: [env.people.labB.id] }),
      { lines: [{ description: 'x', quantity: 1 }], reason: 'y' },
      randomUUID(),
    );
    if (!req.ok) throw new Error('setup');
    expect(
      (
        await call(decline.POST, {
          method: 'POST',
          cookie: cm,
          params: { id: req.data.id },
          body: { expectedVersion: 1, note: 'No' },
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await call(decline.POST, {
          method: 'POST',
          cookie: cm,
          params: { id: req.data.id },
          body: { expectedVersion: 1, note: 'Again' },
        })
      ).status,
    ).toBe(409);
    expect(
      (await read(await call(lab.GET, { cookie: cm, params: { id: env.people.labA.id } }))).data
        .lifecycle,
    ).toBe('CLOSING');
  });
});

describe('history and evidence protection at the application boundary', () => {
  it('no API route can update or delete history, photos or problems', () => {
    const root = path.resolve('src/app/api/v1');
    const routes: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const full = path.join(dir, name);
        if (statSync(full).isDirectory()) walk(full);
        else if (name === 'route.ts') routes.push(full);
      }
    };
    walk(root);
    const exported = (file: string) =>
      [...readFileSync(file, 'utf8').matchAll(/export const (GET|POST|PUT|PATCH|DELETE)\b/g)].map(
        (m) => m[1],
      );
    for (const file of routes) {
      const rel = path.relative(root, file).replace(/\\/g, '/');
      const methods = exported(file);
      expect(methods.includes('DELETE'), `${rel} must not export DELETE`).toBe(false);
      if (/history|photos\/\[id\]|problems/.test(rel))
        expect(methods, `${rel} is read-only`).toEqual(['GET']);
    }
  });

  it('a deactivated person keeps their name on history', async () => {
    const created = await newItem(1, env.people.labA.id);
    const s = (
      await read(await call(shipment.GET, { cookie: cm, params: { id: created.shipmentId! } }))
    ).data;
    const la = await env.signIn('la.a@example.org');
    await call(receive.POST, {
      method: 'POST',
      cookie: la,
      params: { id: s.id },
      body: {
        expectedVersion: 1,
        lines: [{ shipmentLineId: s.lines[0].id, quantityAccepted: 1, quantityFlagged: 0 }],
      },
    });
    const { POST: deactivatePerson } = await import('@/app/api/v1/staff/[id]/deactivate/route');
    expect(
      (
        await call(deactivatePerson, {
          method: 'POST',
          cookie: cm,
          params: { id: env.people.la.id },
          body: { expectedVersion: 2 },
        })
      ).status,
    ).toBe(200);
    const { GET: history } = await import('@/app/api/v1/items/[id]/history/route');
    const lines = (await read(await call(history, { cookie: cm, params: { id: created.id } })))
      .data;
    expect(lines.find((l: any) => l.eventType === 'ACCEPTED').actor.name).toBe('Test LA A');
  });
});
