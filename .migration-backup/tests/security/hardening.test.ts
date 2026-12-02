/**
 * Regression tests for the security audit fixes S3–S10 (2026-12-02). Real route files, throwaway PGlite.
 * S1 (restricted database role) is covered on real PostgreSQL in tests/db/restricted-role.test.ts.
 */
/* eslint-disable @typescript-eslint/no-explicit-any -- JSON responses are inspected loosely */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { users } from '@/server/db/schema';
import { clientIp } from '@/server/http/handler';
import { safeErrorDetail } from '@/server/services/shared/errors';
import { requiredDelaySeconds } from '@/server/auth/sign-in';
import nextConfig from '../../next.config';
import * as signIn from '@/app/api/v1/auth/sign-in/route';
import * as session from '@/app/api/v1/auth/session/route';
import * as changePassword from '@/app/api/v1/auth/change-password/route';
import * as imports from '@/app/api/v1/stock/imports/route';
import * as items from '@/app/api/v1/items/route';
import * as shipment from '@/app/api/v1/shipments/[id]/route';
import * as receive from '@/app/api/v1/shipments/[id]/receive/route';
import * as photos from '@/app/api/v1/photos/route';
import * as photo from '@/app/api/v1/photos/[id]/route';
import {
  NOW,
  ORIGIN,
  PASSWORD,
  PNG,
  call,
  setupApi,
  type ApiEnv,
} from '../integration/api/api-helpers';

vi.setConfig({ testTimeout: 60_000 });
let env: ApiEnv;
beforeEach(async () => {
  env = await setupApi();
}, 60_000);
afterEach(async () => {
  await env.close();
}, 60_000);

const read = async (res: Response) => (await res.json()) as any;
const attempt = (email: string, password: string, headers: Record<string, string> = {}) =>
  call(signIn.POST, { method: 'POST', headers, body: { email, password } });

describe('S3 sign-in throttling', () => {
  it('delays instead of locking out: the real person gets in once the short delay has passed', async () => {
    expect([4, 5, 6, 10, 20].map(requiredDelaySeconds)).toEqual([0, 1, 2, 32, 60]);
    for (let i = 0; i < 5; i++)
      expect((await attempt('cm@example.org', 'wrong guess')).status).toBe(401);
    const limited = await attempt('cm@example.org', PASSWORD);
    expect(limited.status).toBe(429);
    expect((await read(limited)).error.action).toMatch(/Wait 1 second/);
    // Attempts refused while waiting are not counted, so an attacker can't extend the wait for long.
    env.setNow(new Date(NOW.getTime() + 2_000));
    expect((await attempt('cm@example.org', PASSWORD)).status).toBe(200);
  });

  it('even after many failures the wait never exceeds a minute', async () => {
    let t = NOW.getTime();
    for (let i = 0; i < 12; i++) {
      env.setNow(new Date(t));
      await attempt('la.a@example.org', 'wrong guess');
      t += 61_000;
    }
    env.setNow(new Date(t));
    expect((await attempt('la.a@example.org', PASSWORD)).status).toBe(200);
  });

  it('a client-supplied X-Forwarded-For is never trusted; with a trusted proxy the right hop is used', () => {
    const req = (xff: string) =>
      new Request(`${ORIGIN}/x`, { headers: { 'x-forwarded-for': xff } });
    expect(clientIp(req('6.6.6.6, 10.0.0.1'), 0)).toBeNull();
    expect(clientIp(req('6.6.6.6, 203.0.113.9'), 1)).toBe('203.0.113.9'); // appended by our proxy
    expect(clientIp(req('203.0.113.9'), 2)).toBeNull(); // fewer hops than configured: not trusted
  });

  it('a stolen session cannot guess the current password without limit', async () => {
    const cookie = await env.signIn('cm@example.org');
    for (let i = 0; i < 5; i++) {
      const r = await call(changePassword.POST, {
        method: 'POST',
        cookie,
        body: { currentPassword: `guess ${i}`, newPassword: 'a brand new passphrase' },
      });
      expect(r.status).toBe(422);
    }
    const blocked = await call(changePassword.POST, {
      method: 'POST',
      cookie,
      body: { currentPassword: PASSWORD, newPassword: 'a brand new passphrase' },
    });
    expect(blocked.status).toBe(429);
  });
});

describe('S4 request bodies and S6 cookies', () => {
  const chunked = (bytes: number, type: string) =>
    new Request(`${ORIGIN}/api/v1/x`, {
      method: 'POST',
      headers: { origin: ORIGIN, 'content-type': type, 'Idempotency-Key': randomUUID() },
      body: new ReadableStream({
        start(controller) {
          const chunk = new Uint8Array(64 * 1024).fill(0x61);
          for (let sent = 0; sent < bytes; sent += chunk.length) controller.enqueue(chunk);
          controller.close();
        },
      }),
      // @ts-expect-error -- Node requires duplex for streamed request bodies
      duplex: 'half',
    });

  it('an oversized body without Content-Length is cut off at the limit (public sign-in)', async () => {
    const res = await signIn.POST(chunked(5 * 1024 * 1024, 'application/json'), {
      params: Promise.resolve({}),
    });
    expect(res.status).toBe(413);
  });

  it('uploads check permission before reading the body', async () => {
    const la = await env.signIn('la.a@example.org');
    const req = chunked(3 * 1024 * 1024, 'multipart/form-data; boundary=x');
    req.headers.set('cookie', la);
    const res = await imports.POST(req, { params: Promise.resolve({}) });
    expect(res.status).toBe(403); // not 413: the body was never read
  });

  it('a malformed session cookie is treated as no session (401, not 500)', async () => {
    expect((await call(session.GET, { cookie: 'lip_session=%E0' })).status).toBe(401);
    expect(
      (
        await call(signIn.POST, {
          method: 'POST',
          cookie: 'lip_session=%E0%A4',
          body: { email: 'cm@example.org', password: PASSWORD },
        })
      ).status,
    ).toBe(200);
  });
});

describe('S5 headers, S7 logs, S8 photo caching', () => {
  it('every response carries the security headers', async () => {
    const rules = await nextConfig.headers!();
    const headers = Object.fromEntries(rules[0]!.headers.map((h) => [h.key, h.value]));
    expect(rules[0]!.source).toBe('/:path*');
    expect(headers['Content-Security-Policy']).toMatch(/frame-ancestors 'none'/);
    expect(headers['Content-Security-Policy']).toMatch(/object-src 'none'/);
    expect(headers['Content-Security-Policy']).toMatch(/default-src 'self'/);
    expect(headers['X-Frame-Options']).toBe('DENY');
    expect(headers['Referrer-Policy']).toBe('same-origin');
    expect(headers['X-Content-Type-Options']).toBe('nosniff');
    expect(headers['Permissions-Policy']).toMatch(/camera=\(self\)/);
  });

  it('error logs never contain query parameters', () => {
    const driverError = Object.assign(
      new Error(
        'Failed query: insert into "users" ...\nparams: priya@example.org,Priya,$argon2id$v=19$m=19456$secret',
      ),
      {
        name: 'DrizzleQueryError',
        cause: Object.assign(new Error('QUANTITY_NOT_CONSERVED: item 1'), {
          code: '23514',
          constraint: 'x_check',
        }),
      },
    );
    const detail = safeErrorDetail(driverError);
    expect(detail).toEqual({
      type: 'DrizzleQueryError',
      pgCode: '23514',
      constraint: 'x_check',
      tag: 'QUANTITY_NOT_CONSERVED',
    });
    expect(JSON.stringify(detail)).not.toMatch(/priya|argon2|params/);
  });

  it('photos are not kept in the browser cache', async () => {
    const cm = await env.signIn('cm@example.org');
    const f = new FormData();
    f.append('file', new File([PNG as BlobPart], 'p.png', { type: 'image/png' }));
    f.append('step', 'FLAG');
    const { photoId } = (
      await read(await call(photos.POST, { method: 'POST', cookie: cm, form: f }))
    ).data;
    const got = await call(photo.GET, { cookie: cm, params: { id: photoId } });
    expect(got.headers.get('cache-control')).toBe('private, no-store');
  });
});

describe('S9 evidence binding and S10 single Central Manager, dev seed opt-in', () => {
  it('a photo can only be attached by its uploader, and only once', async () => {
    const cm = await env.signIn('cm@example.org');
    const la = await env.signIn('la.a@example.org');
    const upload = async (cookie: string) => {
      const f = new FormData();
      f.append('file', new File([PNG as BlobPart], 'p.png', { type: 'image/png' }));
      f.append('step', 'FLAG');
      return (await read(await call(photos.POST, { method: 'POST', cookie, form: f }))).data
        .photoId as string;
    };
    const cmPhoto = await upload(cm);
    const created = (
      await read(
        await call(items.POST, {
          method: 'POST',
          cookie: cm,
          body: {
            name: 'Kit',
            quantity: 4,
            unitCostPaise: 1,
            destinationLabId: env.people.labA.id,
          },
        }),
      )
    ).data;
    const s = (
      await read(await call(shipment.GET, { cookie: cm, params: { id: created.shipmentId } }))
    ).data;
    const flag = (photoId: string, accepted = 3) => ({
      expectedVersion: s.version,
      lines: [
        {
          shipmentLineId: s.lines[0].id,
          quantityAccepted: accepted,
          quantityFlagged: 4 - accepted,
          flagReason: 'DAMAGED',
          flagNote: 'Bent',
          flagPhotoId: photoId,
        },
      ],
    });
    // The Lab Associate tries to use the Central Manager's photo as their evidence.
    expect(
      (
        await call(receive.POST, {
          method: 'POST',
          cookie: la,
          params: { id: s.id },
          body: flag(cmPhoto),
        })
      ).status,
    ).toBe(422);
    const laPhoto = await upload(la);
    expect(
      (
        await call(receive.POST, {
          method: 'POST',
          cookie: la,
          params: { id: s.id },
          body: flag(laPhoto),
        })
      ).status,
    ).toBe(200);
    // Re-using an already attached photo on another record is refused.
    const other = (
      await read(
        await call(items.POST, {
          method: 'POST',
          cookie: cm,
          body: {
            name: 'Kit 2',
            quantity: 2,
            unitCostPaise: 1,
            destinationLabId: env.people.labA.id,
          },
        }),
      )
    ).data;
    const s2 = (
      await read(await call(shipment.GET, { cookie: cm, params: { id: other.shipmentId } }))
    ).data;
    const reuse = {
      expectedVersion: s2.version,
      lines: [
        {
          shipmentLineId: s2.lines[0].id,
          quantityAccepted: 1,
          quantityFlagged: 1,
          flagReason: 'MISSING',
          flagNote: 'Gone',
          flagPhotoId: laPhoto,
        },
      ],
    };
    const res = await call(receive.POST, {
      method: 'POST',
      cookie: la,
      params: { id: s2.id },
      body: reuse,
    });
    expect(res.status).toBe(422);
    expect((await read(res)).error.message).toMatch(/already used/);
  });

  it('the database allows only one active Central Manager', async () => {
    await expect(
      env.db
        .insert(users)
        .values({ role: 'CENTRAL_MANAGER', name: 'Second', email: 'second@example.org' }),
    ).rejects.toThrow();
  });

  it('the development seed refuses to run without an explicit opt-in or with an https origin', () => {
    const run = (extra: Record<string, string>) =>
      spawnSync(
        process.execPath,
        ['node_modules/tsx/dist/cli.mjs', 'src/server/db/seed/cli.ts', 'seed'],
        {
          env: {
            PATH: process.env.PATH ?? '',
            DATABASE_URL: 'postgres://nobody@127.0.0.1:1/none',
            ...extra,
          } as unknown as NodeJS.ProcessEnv, // a minimal env on purpose (no NODE_ENV)
          encoding: 'utf8',
        },
      );
    expect(run({}).stderr).toMatch(/ALLOW_DEV_SEED=1/);
    expect(run({ ALLOW_DEV_SEED: '1', APP_ORIGIN: 'https://portal.example' }).stderr).toMatch(
      /https/,
    );
    expect(run({ ALLOW_DEV_SEED: '1', NODE_ENV: 'production' }).stderr).toMatch(/production/i);
  });
});
