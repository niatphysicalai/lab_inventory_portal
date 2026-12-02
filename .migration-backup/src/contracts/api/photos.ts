/** Photos — API_CONTRACTS.md §9.11. Size and format limits pending Q-41. */
import { z } from 'zod';
import { PHOTO_CONTENT_TYPES, PHOTO_STEPS } from '@/contracts/domain/enums';
import type { UUID } from '@/contracts/domain/entities';

export const DEFAULT_MAX_PHOTO_BYTES = 10 * 1024 * 1024;
export const ACCEPTED_PHOTO_TYPES = PHOTO_CONTENT_TYPES;

/** Multipart form fields other than the file itself. */
export const PhotoUploadFields = z.object({ step: z.enum(PHOTO_STEPS) });
export type PhotoUploadFields = z.infer<typeof PhotoUploadFields>;

export interface PhotoUploadResponse {
  photoId: UUID;
}
