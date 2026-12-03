/**
 * Photos (API_CONTRACTS §9.11, D-017, PRD §8 photo steps).
 * Upload: size and REAL image type are checked (the declared type is not trusted), the object is written
 * once to photo storage, then the metadata row is inserted (outside any domain transaction, §8). An unused
 * photo is harmless and kept. Retrieval: the Central Manager may read any photo; other people only photos
 * attached to records of their own labs, or photos they uploaded. Otherwise "not found".
 */
import { createHash, randomUUID } from 'node:crypto';
import type { AuthContext } from '@/contracts/auth/context';
import { PhotoUploadFields } from '@/contracts/api/photos';
import { inLabScope } from '@/domain/inventory/transitions';
import { photosRepository } from '@/server/repositories';
import { photoLabIds } from '@/server/repositories/read/photos';
import { borrowingRepository } from '@/server/repositories/borrowing/borrowing';
import {
  actorOf,
  nowOf,
  requirePermission,
  type ServiceDeps,
} from '@/server/services/shared/context';
import { ServiceError } from '@/server/services/shared/errors';
import { parseInput } from '@/server/services/shared/mappers';
import { sniffImageType, type PhotoStore } from '@/server/storage/photo-store';

const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' } as const;

export const photosService = {
  async upload(
    deps: ServiceDeps,
    ctx: AuthContext,
    store: PhotoStore,
    input: { bytes: Uint8Array; fields: unknown; maxBytes: number },
  ): Promise<{ photoId: string }> {
    requirePermission(ctx, 'photo.upload');
    const { step } = parseInput(PhotoUploadFields, input.fields);
    if (input.bytes.length === 0)
      throw new ServiceError('VALIDATION_FAILED', 'The photo is empty.', {
        action: 'Take the photo again or choose another image file.',
      });
    if (input.bytes.length > input.maxBytes)
      throw new ServiceError('PAYLOAD_TOO_LARGE', 'This photo is too large.', {
        action: `Use an image smaller than ${Math.floor(input.maxBytes / (1024 * 1024))} MB.`,
      });
    const contentType = sniffImageType(input.bytes);
    if (!contentType)
      throw new ServiceError(
        'UNSUPPORTED_MEDIA_TYPE',
        'This file is not a JPEG, PNG or WebP image.',
        {
          action: 'Choose a photo in one of those formats.',
        },
      );
    const now = nowOf(deps);
    const key = `photos/${now.toISOString().slice(0, 7).replace('-', '/')}/${randomUUID()}.${EXT[contentType]}`;
    await store.put(key, input.bytes, contentType);
    const row = await photosRepository.insert(deps.db, {
      storageKey: key,
      sha256: createHash('sha256').update(input.bytes).digest('hex'),
      contentType,
      sizeBytes: input.bytes.length,
      step,
      uploadedById: ctx.userId,
      createdAt: now,
    });
    return { photoId: row.id };
  },

  async get(
    deps: ServiceDeps,
    ctx: AuthContext,
    store: PhotoStore,
    id: string,
  ): Promise<{ bytes: Uint8Array; contentType: string } | null> {
    requirePermission(ctx, 'photo.read');
    const photo = await photosRepository.findById(deps.db, id);
    if (!photo) return null;
    const actor = actorOf(ctx);
    if (actor.labIds !== 'ALL' && photo.uploadedById !== ctx.userId) {
      // D-030: the back and side handover photos are referenced only by handover_photos, not by history.
      const labs = [
        ...(await photoLabIds(deps.db, id)),
        ...(await borrowingRepository.handoverPhotoLabIds(deps.db, id)),
      ];
      if (!labs.some((l) => inLabScope(actor, l))) return null;
    }
    const bytes = await store.get(photo.storageKey);
    return bytes ? { bytes, contentType: photo.contentType } : null;
  },
};
