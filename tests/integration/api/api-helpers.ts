/**
 * Test-only harness for the `/api/v1` route handlers: a fresh PGlite database, a memory photo store, real
 * accounts with Argon2id passwords, and real sign-in through the API. Requests go through the exact route
 * files under src/app/api/v1 — the same code Next.js runs.
 */
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { users } from '@/server/db/schema';
import { hashPassword } from '@/server/auth/password';
import { createSession } from '@/server/auth/session';
import { setHttpRuntimeForTests, type HttpRuntime } from '@/server/http/runtime';
import type { RouteHandler } from '@/server/http/handler';
import { createMemoryPhotoStore } from '@/server/storage/photo-store';
import { createTestDb } from '../../fixtures/test-db';
import { insertActors } from '../../fixtures/db-actors';
import * as signInRoute from '@/app/api/v1/auth/sign-in/route';

export const ORIGIN = 'http://localhost:3000';
export const PASSWORD = 'correct horse battery staple';
export const NOW = new Date('2026-12-02T06:30:00.000Z');

export async function setupApi() {
  const { db, close } = await createTestDb();
  const people = await insertActors(db);
  const hash = await hashPassword(PASSWORD);
  // Staff get a known test password; the database requires the version to advance (so staff are version 2).
  for (const u of [people.cm, people.la, people.la2, people.instructor])
    await db.update(users).set({ passwordHash: hash, version: 2 }).where(eq(users.id, u.id));
  let now = NOW;
  const logs: { level: string; event: string }[] = [];
  const photoStore = createMemoryPhotoStore();
  const runtime: HttpRuntime = {
    deps: { db, clock: () => now, log: (e) => logs.push(e) },
    config: {
      appOrigin: ORIGIN,
      secureCookies: false,
      session: { idleHours: 12, absoluteDays: 7 },
      maxPhotoBytes: 200_000,
      maxImportBytes: 100_000,
      maxJsonBytes: 1024 * 1024,
      trustedProxyHops: 0,
    },
    photoStore,
  };
  setHttpRuntimeForTests(runtime);
  const env = {
    db,
    people,
    runtime,
    logs,
    photoStore,
    setNow: (d: Date) => {
      now = d;
    },
    close: async () => {
      setHttpRuntimeForTests(null);
      await close();
    },
    /** Signs in through POST /auth/sign-in with a NIAT ID and returns the session cookie. */
    async signIn(niatId: string, password = PASSWORD) {
      const res = await call(signInRoute.POST, { method: 'POST', body: { niatId, password } });
      if (res.status !== 200) throw new Error(`sign-in failed: ${res.status} ${await res.text()}`);
      return cookieFrom(res);
    },
    /** A student session created the way the future SSO flow will (no password exists for students). */
    async studentCookie() {
      const s = await createSession(db, people.student.id, now, runtime.config.session);
      return `lip_session=${s.token}`;
    },
  };
  return env;
}

export type ApiEnv = Awaited<ReturnType<typeof setupApi>>;

export function cookieFrom(res: Response): string {
  const set = res.headers.get('set-cookie') ?? '';
  return set.split(';')[0]!;
}

export interface CallOptions {
  method?: string;
  path?: string;
  query?: Record<string, string>;
  params?: Record<string, string>;
  body?: unknown;
  rawBody?: string;
  form?: FormData;
  cookie?: string;
  origin?: string | null;
  key?: string | null;
  headers?: Record<string, string>;
}

export async function call(handler: RouteHandler, o: CallOptions = {}): Promise<Response> {
  const method = o.method ?? 'GET';
  const url = new URL(`${ORIGIN}/api/v1${o.path ?? '/x'}`);
  for (const [k, v] of Object.entries(o.query ?? {})) url.searchParams.append(k, v);
  const headers = new Headers(o.headers);
  if (o.cookie) headers.set('cookie', o.cookie);
  if (method !== 'GET') {
    if (o.origin !== null) headers.set('origin', o.origin ?? ORIGIN);
    if (o.key !== null) headers.set('Idempotency-Key', o.key ?? randomUUID());
  }
  let body: BodyInit | undefined;
  if (o.form) {
    // Serialise the multipart body up front. A Request built directly from FormData streams it through
    // undici, which keeps pushing into the stream after the server cancels it at the size limit and then
    // raises an unhandled ERR_INVALID_STATE. Real network requests don't take that path.
    const encoded = new Response(o.form);
    headers.set('content-type', encoded.headers.get('content-type')!);
    body = new Uint8Array(await encoded.arrayBuffer());
  } else if (o.rawBody !== undefined) {
    body = o.rawBody;
    headers.set('content-type', 'application/json');
  } else if (o.body !== undefined) {
    body = JSON.stringify(o.body);
    headers.set('content-type', 'application/json');
  }
  const request = new Request(url, { method, headers, body });
  return handler(request, { params: Promise.resolve(o.params ?? {}) });
}

export async function json<T = { data: unknown; error: { code: string; message: string } }>(
  res: Response,
) {
  return (await res.json()) as T & Record<string, unknown>;
}

/** A tiny valid PNG (1×1). */
export const PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89,
]);
