/**
 * Photo storage (D-017). Write-once: there is NO overwrite and NO delete. Database rows hold a relative
 * storage key, so photo references stay valid across deployments.
 * Drivers: `local` (development and tests only; refused in production by config) and `memory` (tests).
 * The production driver (Replit Object Storage or S3-compatible) is TD-03, decided before first deployment.
 */
import { mkdir, open, readFile } from 'node:fs/promises';
import path from 'node:path';

export interface PhotoStore {
  /** Stores bytes under a new key. Fails if the key already exists (write-once). */
  put(key: string, bytes: Uint8Array, contentType: string): Promise<void>;
  /** Returns the bytes, or null when the object doesn't exist. */
  get(key: string): Promise<Uint8Array | null>;
}

/** The existing protected photo API owns access checks; bytes live in private App Storage. */
export function createReplitPhotoStore(): PhotoStore {
  const object = async (key: string) => {
    assertSafeKey(key);
    const root = process.env.PRIVATE_OBJECT_DIR;
    if (!root) throw new Error('Private photo storage is not configured.');
    const [bucket, ...prefix] = root.replace(/^\/+/, '').split('/');
    const { objectStorageClient } = await import('./objectStorage');
    return objectStorageClient.bucket(bucket!).file([...prefix, 'photos', key].join('/'));
  };
  return {
    async put(key, bytes, contentType) {
      await (await object(key)).save(Buffer.from(bytes), {
        resumable: false,
        preconditionOpts: { ifGenerationMatch: 0 },
        metadata: { contentType },
      });
    },
    async get(key) {
      try {
        const [bytes] = await (await object(key)).download();
        return new Uint8Array(bytes);
      } catch (error) {
        if ((error as { code?: number }).code === 404) return null;
        throw error;
      }
    },
  };
}

/** Keys are relative, lowercase-safe paths; never absolute, never `..` (DB CHECK enforces the same). */
export function assertSafeKey(key: string) {
  if (!/^[a-z0-9][a-z0-9/_.-]*$/i.test(key) || key.includes('..') || key.startsWith('/'))
    throw new Error('Unsafe storage key.');
}

export function createLocalPhotoStore(rootDir: string): PhotoStore {
  const root = path.resolve(rootDir);
  const resolve = (key: string) => {
    assertSafeKey(key);
    const full = path.resolve(root, key);
    if (!full.startsWith(root + path.sep)) throw new Error('Unsafe storage key.');
    return full;
  };
  return {
    async put(key, bytes) {
      const full = resolve(key);
      await mkdir(path.dirname(full), { recursive: true });
      const handle = await open(full, 'wx'); // 'wx' = fail if it exists (write-once)
      try {
        await handle.writeFile(bytes);
      } finally {
        await handle.close();
      }
    },
    async get(key) {
      try {
        return new Uint8Array(await readFile(resolve(key)));
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
        throw e;
      }
    },
  };
}

export function createMemoryPhotoStore(): PhotoStore & { objects: Map<string, Uint8Array> } {
  const objects = new Map<string, Uint8Array>();
  return {
    objects,
    async put(key, bytes) {
      assertSafeKey(key);
      if (objects.has(key)) throw new Error('Object already exists (write-once).');
      objects.set(key, bytes);
    },
    async get(key) {
      return objects.get(key) ?? null;
    },
  };
}

/** Detects the real image type from the first bytes (the declared Content-Type is not trusted). */
export function sniffImageType(bytes: Uint8Array): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  const b = bytes;
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (
    b.length >= 8 &&
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v)
  )
    return 'image/png';
  if (
    b.length >= 12 &&
    String.fromCharCode(b[0]!, b[1]!, b[2]!, b[3]!) === 'RIFF' &&
    String.fromCharCode(b[8]!, b[9]!, b[10]!, b[11]!) === 'WEBP'
  )
    return 'image/webp';
  return null;
}
