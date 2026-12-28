/** Small helpers shared by services: input parsing, paging and row → contract mapping. */
import type { z } from 'zod';
import type { ApiList } from '@/contracts/api/common';
import type { Item, Lab } from '@/contracts/domain/entities';
import type { ItemRow, LabRow } from '@/server/repositories';
import { ServiceError } from '@/server/services/shared/errors';

/** Validates input against the shared contract schema (defence in depth: the API layer parses too). */
export function parseInput<S extends z.ZodType>(schema: S, input: unknown): z.infer<S> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  throw new ServiceError('VALIDATION_FAILED', 'Some details need fixing.', {
    action: 'Check the highlighted fields and try again.',
    fieldErrors: result.error.issues.map((i) => ({
      path: i.path.join('.'),
      message: i.message,
    })),
  });
}

export const iso = (d: Date | null | undefined): string | null => (d ? d.toISOString() : null);
export const isoRequired = (d: Date): string => d.toISOString();

export function toList<T>(
  data: T[],
  total: number,
  q: { page: number; pageSize: number },
): ApiList<T> {
  return {
    data,
    page: {
      page: q.page,
      pageSize: q.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / q.pageSize)),
    },
  };
}

export const labEntity = (l: LabRow): Lab => ({
  id: l.id,
  name: l.name,
  location: l.location,
  collegeKey: l.collegeKey,
  collegeName: l.collegeName,
  lifecycle: l.lifecycle,
  labAssociateId: l.labAssociateId,
  instructorId: l.instructorId,
  createdAt: isoRequired(l.createdAt),
  closingStartedAt: iso(l.closingStartedAt),
  deactivatedAt: iso(l.deactivatedAt),
  version: l.version,
});

export const itemEntity = (i: ItemRow): Item => ({
  id: i.id,
  name: i.name,
  unitCostPaise: i.unitCostPaise,
  serialOrTag: i.serialOrTag,
  imageUrl: i.imageUrl ?? null,
  extra: (i.extra ?? {}) as Record<string, string>,
  totalQuantity: i.totalQuantity,
  createdById: i.createdById,
  createdAt: isoRequired(i.createdAt),
  version: i.version,
});
