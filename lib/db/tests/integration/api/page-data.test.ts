import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { pageData, PAGE_READS } from '@/page-data';
import { setupApi, ORIGIN, type ApiEnv } from './api-helpers';

let env: ApiEnv;
beforeEach(async () => { env = await setupApi(); }, 60_000);
afterEach(async () => { await env.close(); }, 60_000);
const read = (method: string, cookie?: string, args: unknown[] = []) =>
  pageData(new Request(`${ORIGIN}/api/v1/page-data?${new URLSearchParams({
    method, args: JSON.stringify(args),
  })}`, { headers: cookie ? { cookie } : {} }));

describe('migrated page data transport', () => {
  it('shows sign-in publicly and redirects protected reads', async () => {
    expect(await (await read('getPageAccess')).json()).toEqual({ data: { kind: 'sign-in' } });
    for (const method of ['requireCentralManager', ...PAGE_READS]) {
      const response = await read(method);
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ redirect: '/sign-in' });
    }
  }, 60_000);

  it('returns real account data without session identifiers or private context', async () => {
    const cookie = await env.signIn('cm@example.org');
    const access = await (await read('getPageAccess', cookie)).json();
    expect(access.data.kind).toBe('allowed');
    expect(access.data.user.email).toBe('cm@example.org');
    expect(access.data).not.toHaveProperty('ctx');
    expect(JSON.stringify(access)).not.toMatch(/sessionId|idHash|permissions/);
    const home = await (await read('getHome', cookie)).json();
    expect(home.data.pending).toBeInstanceOf(Array);
  }, 60_000);

  it('refuses commands, arbitrary properties and other roles', async () => {
    const cookie = await env.signIn('cm@example.org');
    for (const method of ['createItem', 'createStaff', '__proto__', 'constructor'])
      expect((await read(method, cookie)).status).toBe(404);
    const other = await env.signIn('la.a@example.org');
    expect(await (await read('getHome', other)).json()).toEqual({ redirect: '/sign-in?reason=role' });
  }, 60_000);
});
