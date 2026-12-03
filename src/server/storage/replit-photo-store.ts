/**
 * Production photo driver: Replit App Storage (TD-03, decided 2026-12-02; D-028).
 * Same write-once contract as every driver: no overwrite and no delete. Keys are server-generated
 * (date + UUID), so two uploads never share a key; `put` still refuses an existing key.
 *
 * Limits (documented in docs/deployment/BACKUP_AND_RECOVERY.md):
 * - App Storage has no object versioning or retention lock, so the bucket's owner can still delete objects
 *   in the Replit UI. Protection against that is the separate photo backup, not this driver.
 * - The existence check and the upload are two calls; that is only a race between identical keys, which
 *   server-generated UUID keys rule out.
 */
import { assertSafeKey, type PhotoStore } from './photo-store';

/** The subset of `@replit/object-storage`'s Client this driver uses (kept small so tests can supply a fake). */
export interface AppStorageClient {
  exists(
    name: string,
  ): Promise<{ ok: true; value: boolean } | { ok: false; error: { message: string } }>;
  uploadFromBytes(
    name: string,
    contents: Buffer,
  ): Promise<{ ok: true } | { ok: false; error: { message: string } }>;
  downloadAsBytes(
    name: string,
  ): Promise<{ ok: true; value: [Buffer] } | { ok: false; error: { message: string } }>;
}

/** Prefix inside the bucket, so the bucket can later hold other things (e.g. backups) without mixing. */
const PREFIX = 'photos/';

export function createAppStoragePhotoStore(client: AppStorageClient): PhotoStore {
  const name = (key: string) => {
    assertSafeKey(key);
    return PREFIX + key;
  };
  return {
    async put(key, bytes) {
      const objectName = name(key);
      const found = await client.exists(objectName);
      if (!found.ok) throw new Error(`Photo storage check failed: ${found.error.message}`);
      if (found.value) throw new Error('Object already exists (write-once).');
      const saved = await client.uploadFromBytes(objectName, Buffer.from(bytes));
      if (!saved.ok) throw new Error(`Photo storage upload failed: ${saved.error.message}`);
    },
    async get(key) {
      const objectName = name(key);
      const found = await client.exists(objectName);
      if (!found.ok) throw new Error(`Photo storage check failed: ${found.error.message}`);
      if (!found.value) return null;
      const got = await client.downloadAsBytes(objectName);
      if (!got.ok) throw new Error(`Photo storage download failed: ${got.error.message}`);
      return new Uint8Array(got.value[0]);
    },
  };
}

/** Connects to the Replit App Storage bucket (the Replit App's default bucket unless an id is given). */
export async function connectAppStoragePhotoStore(bucketId?: string): Promise<PhotoStore> {
  const { Client } = await import('@replit/object-storage');
  const client = new Client(bucketId ? { bucketId } : undefined);
  return createAppStoragePhotoStore(client as unknown as AppStorageClient);
}
