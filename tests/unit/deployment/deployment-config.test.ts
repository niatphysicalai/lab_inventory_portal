/**
 * Deployment readiness (2026-12-02): environment validation and the Replit App Storage photo driver (D-028).
 * The driver is exercised against an in-memory fake of the App Storage client; the real bucket can only be
 * reached from a Replit App, so that check is part of docs/deployment/RELEASE_CHECKLIST.md.
 */
import { spawnSync } from 'node:child_process';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createAppStoragePhotoStore,
  type AppStorageClient,
} from '@/server/storage/replit-photo-store';
import { samplePhotoAsset } from '@/server/db/seed/sample-photos';
import { sniffImageType } from '@/server/storage/photo-store';

vi.mock('server-only', () => ({}));

const BASE = {
  DATABASE_URL: 'postgres://app:x@db.example:5432/portal',
  APP_ORIGIN: 'https://portal.example',
  PHOTO_STORAGE_DRIVER: 'replit',
};

describe('environment validation', () => {
  const saved = { ...process.env };
  beforeEach(() => {
    vi.resetModules();
    for (const k of Object.keys(process.env)) delete process.env[k];
  });
  afterEach(() => {
    for (const k of Object.keys(process.env)) delete process.env[k];
    Object.assign(process.env, saved);
  });
  const load = async (env: Record<string, string>) => {
    Object.assign(process.env, env);
    const { getEnv } = await import('@/server/config/env');
    return getEnv;
  };

  it('accepts a valid production configuration with Replit App Storage', async () => {
    const getEnv = await load({ ...BASE, NODE_ENV: 'production' });
    expect(getEnv()).toMatchObject({ PHOTO_STORAGE_DRIVER: 'replit', TRUSTED_PROXY_HOPS: 0 });
  });

  it('uses the active Replit preview origin for CSRF checks in development', async () => {
    const getEnv = await load({
      ...BASE,
      NODE_ENV: 'development',
      REPLIT_DEV_DOMAIN: 'portal-preview.replit.dev',
    });
    expect(getEnv().APP_ORIGIN).toBe('https://portal-preview.replit.dev:5000');
  });

  it.each([
    [
      'local photos in production',
      { PHOTO_STORAGE_DRIVER: 'local', LOCAL_PHOTO_DIR: './x' },
      /Local photo storage/,
    ],
    ['an http address in production', { APP_ORIGIN: 'http://portal.example' }, /https/],
    ['the unimplemented s3 driver', { PHOTO_STORAGE_DRIVER: 's3' }, /not implemented/],
    ['no database', { DATABASE_URL: '' }, /DATABASE_URL/],
  ])('refuses %s', async (_label, override, message) => {
    const getEnv = await load({ ...BASE, NODE_ENV: 'production', ...override });
    expect(() => getEnv()).toThrow(message);
  });

  it('refuses a missing photo driver and secrets have no defaults', async () => {
    const getEnv = await load({ NODE_ENV: 'production', APP_ORIGIN: BASE.APP_ORIGIN });
    expect(() => getEnv()).toThrow(/DATABASE_URL[\s\S]*PHOTO_STORAGE_DRIVER/);
  });
});

function fakeBucket() {
  const objects = new Map<string, Buffer>();
  let failing = false;
  const client: AppStorageClient = {
    async exists(name) {
      if (failing) return { ok: false, error: { message: 'unreachable' } };
      return { ok: true, value: objects.has(name) };
    },
    async uploadFromBytes(name, contents) {
      objects.set(name, contents);
      return { ok: true };
    },
    async downloadAsBytes(name) {
      return { ok: true, value: [objects.get(name)!] };
    },
  };
  return { client, objects, fail: () => (failing = true) };
}

describe('Replit App Storage photo driver', () => {
  it('stores under photos/, reads back the same bytes, and returns null for unknown keys', async () => {
    const b = fakeBucket();
    const store = createAppStoragePhotoStore(b.client);
    await store.put('2026/12/02/abc.png', new Uint8Array([1, 2, 3]), 'image/png');
    expect([...b.objects.keys()]).toEqual(['photos/2026/12/02/abc.png']);
    expect(await store.get('2026/12/02/abc.png')).toEqual(new Uint8Array([1, 2, 3]));
    expect(await store.get('2026/12/02/none.png')).toBeNull();
  });

  it('is write-once: an existing key is never overwritten', async () => {
    const b = fakeBucket();
    const store = createAppStoragePhotoStore(b.client);
    await store.put('k.png', new Uint8Array([1]), 'image/png');
    await expect(store.put('k.png', new Uint8Array([9]), 'image/png')).rejects.toThrow(
      /write-once/,
    );
    expect(b.objects.get('photos/k.png')).toEqual(Buffer.from([1]));
  });

  it('refuses unsafe keys and reports storage failures instead of pretending to succeed', async () => {
    const b = fakeBucket();
    const store = createAppStoragePhotoStore(b.client);
    await expect(store.put('../escape.png', new Uint8Array([1]), 'image/png')).rejects.toThrow(
      /Unsafe/,
    );
    await expect(store.put('/abs.png', new Uint8Array([1]), 'image/png')).rejects.toThrow(/Unsafe/);
    b.fail();
    await expect(store.put('ok.png', new Uint8Array([1]), 'image/png')).rejects.toThrow(
      /unreachable/,
    );
    expect(b.objects.size).toBe(0);
  });

  it('stores and retrieves valid sample demo JPEGs for all four evidence steps', async () => {
    const b = fakeBucket();
    const store = createAppStoragePhotoStore(b.client);
    for (const step of ['HAND_OVER', 'RETURN', 'AUDIT', 'FLAG'] as const) {
      const asset = samplePhotoAsset(step);
      expect(sniffImageType(asset.bytes)).toBe('image/jpeg');
      const key = `mock/photos/${step.toLowerCase()}.jpg`;
      await store.put(key, asset.bytes, asset.contentType);
      const back = await store.get(key);
      expect(back).toEqual(asset.bytes);
    }
  });
});

describe('demo seed removed from deployments', () => {
  const runDemo = (extra: Record<string, string>) =>
    spawnSync(
      process.execPath,
      ['node_modules/tsx/dist/cli.mjs', 'src/server/db/seed/cli.ts', 'demo-seed'],
      {
        env: {
          PATH: process.env.PATH ?? '',
          DATABASE_URL: 'postgres://nobody@127.0.0.1:1/none',
          ...extra,
        } as unknown as NodeJS.ProcessEnv,
        encoding: 'utf8',
      },
    );

  it('no longer offers a demonstration seed for deployments (D-031): demo-seed is refused even with the old flag', () => {
    expect(runDemo({}).stderr).toMatch(/Unknown command/);
    expect(
      runDemo({ ALLOW_DEMO_SEED: '1', DEV_CM_PASSWORD: 'long-enough-password' }).stderr,
    ).toMatch(/Unknown command/);
  }, 30_000);
});
