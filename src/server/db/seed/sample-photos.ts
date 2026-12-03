/**
 * Sample photographic evidence for the fictional demonstration dataset (HAND_OVER, RETURN, AUDIT, FLAG).
 * Provides real, valid JPEG bytes matching the seeded `photos` table rows so every photo viewer in the
 * demo renders cleanly from Replit App Storage (or local disk in local development).
 *
 * Write-once safe and idempotent: existing objects in storage are never overwritten.
 * Executed from standalone seed CLIs (tsx), so it never imports 'server-only'.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { like } from 'drizzle-orm';
import type { PhotoStep } from '@/contracts/domain/enums';
import { photos } from '@/server/db/schema';
import type { DbExecutor } from '@/server/repositories/types';
import { createLocalPhotoStore, type PhotoStore } from '@/server/storage/photo-store';
import { connectAppStoragePhotoStore } from '@/server/storage/replit-photo-store';

export interface SamplePhotoAsset {
  bytes: Uint8Array;
  sha256: string;
  sizeBytes: number;
  contentType: 'image/jpeg';
}

const FILE_FOR_STEP: Record<PhotoStep, string> = {
  HAND_OVER: './sample-photos/hand-over.jpg',
  RETURN: './sample-photos/return.jpg',
  AUDIT: './sample-photos/audit.jpg',
  FLAG: './sample-photos/flag.jpg',
};

const assetCache = new Map<PhotoStep, SamplePhotoAsset>();

/** Returns the real JPEG bytes and matching SHA-256/size for a demo photo step. */
export function samplePhotoAsset(step: PhotoStep): SamplePhotoAsset {
  const cached = assetCache.get(step);
  if (cached) return cached;
  const bytes = new Uint8Array(readFileSync(new URL(FILE_FOR_STEP[step], import.meta.url)));
  const asset: SamplePhotoAsset = {
    bytes,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    sizeBytes: bytes.length,
    contentType: 'image/jpeg',
  };
  assetCache.set(step, asset);
  return asset;
}

export interface SeedPhotosResult {
  uploaded: number;
  skipped: number;
  total: number;
}

/**
 * Ensures every seeded `mock/photos/*` row in PostgreSQL has real JPEG bytes in `store`.
 * Existing keys are skipped so write-once storage contracts are always respected.
 */
export async function seedSamplePhotoObjects(
  db: DbExecutor,
  store: PhotoStore,
): Promise<SeedPhotosResult> {
  const rows = await db
    .select({
      storageKey: photos.storageKey,
      step: photos.step,
      contentType: photos.contentType,
    })
    .from(photos)
    .where(like(photos.storageKey, 'mock/photos/%'));

  let uploaded = 0;
  let skipped = 0;
  for (const row of rows) {
    const existing = await store.get(row.storageKey);
    if (existing !== null) {
      skipped += 1;
      continue;
    }
    const asset = samplePhotoAsset(row.step);
    await store.put(row.storageKey, asset.bytes, row.contentType);
    uploaded += 1;
  }
  return { uploaded, skipped, total: rows.length };
}

/** Connects to the configured photo store for CLI seeding, or returns null if unconfigured. */
export async function connectSeedPhotoStore(
  env: NodeJS.ProcessEnv = process.env,
): Promise<{ driver: 'replit' | 'local'; store: PhotoStore } | null> {
  const driver = env.PHOTO_STORAGE_DRIVER;
  if (driver === 'replit') {
    const bucketId = env.REPLIT_OBJECT_STORAGE_BUCKET_ID?.trim() || undefined;
    return { driver: 'replit', store: await connectAppStoragePhotoStore(bucketId) };
  }
  if (driver === 'local' && env.LOCAL_PHOTO_DIR?.trim()) {
    return { driver: 'local', store: createLocalPhotoStore(env.LOCAL_PHOTO_DIR.trim()) };
  }
  return null;
}
