/**
 * Day-end checklist (FR-18). The Central Manager edits one global list: add, rename, reorder or remove.
 * Every save is a NEW version effective from the next IST day (TD-09 / Q-10); today's list and every past
 * day-end record keep the version they used. Nothing is ever overwritten (append-only, D-023).
 */
import type { AuthContext } from '@/contracts/auth/context';
import { ChecklistQuery, UpdateChecklistRequest } from '@/contracts/api/audit';
import type { ChecklistVersion } from '@/contracts/domain/entities';
import { validateChecklist } from '@/domain/audit/checklist';
import { checklistEffectiveFrom, istDay } from '@/domain/time';
import {
  checklistsRepository,
  type ChecklistItemRow,
  type ChecklistVersionRow,
} from '@/server/repositories';
import { runCommand } from '@/server/services/shared/command';
import { nowOf, requirePermission, type ServiceDeps } from '@/server/services/shared/context';
import { isoRequired, parseInput } from '@/server/services/shared/mappers';

const versionView = (v: {
  version: ChecklistVersionRow;
  items: ChecklistItemRow[];
}): ChecklistVersion => ({
  id: v.version.id,
  effectiveFrom: v.version.effectiveFrom,
  items: v.items.map((i) => ({ id: i.id, label: i.label, position: i.position })),
  createdById: v.version.createdById,
  createdAt: isoRequired(v.version.createdAt),
});

export const checklistService = {
  /** The list in force on `day` (default: today, IST). */
  async get(deps: ServiceDeps, ctx: AuthContext, query: unknown): Promise<ChecklistVersion | null> {
    requirePermission(ctx, 'checklist.read');
    const q = parseInput(ChecklistQuery, query ?? {});
    const found = await checklistsRepository.effectiveOn(deps.db, q.day ?? istDay(nowOf(deps)));
    return found ? versionView(found) : null;
  },

  /**
   * Saves the whole list as a new version from tomorrow. Items keep their identity only for validation
   * (an `id` must belong to today's or the pending version); each version has its own item rows.
   */
  update(deps: ServiceDeps, ctx: AuthContext, input: unknown, key: string) {
    return runCommand<ChecklistVersion>(
      deps,
      ctx,
      {
        name: 'checklist.update',
        idempotencyKey: key,
        input,
        guard: () => requirePermission(ctx, 'checklist.edit'),
      },
      async (tx, now) => {
        const req = parseInput(UpdateChecklistRequest, input);
        const effectiveFrom = checklistEffectiveFrom(now);
        // Edits start from the newest list: tomorrow's pending version if one exists, else today's.
        const base =
          (await checklistsRepository.effectiveOn(tx, effectiveFrom)) ??
          (await checklistsRepository.effectiveOn(tx, istDay(now)));
        const labels = validateChecklist(req.items, new Set(base?.items.map((i) => i.id) ?? []));
        return versionView(
          await checklistsRepository.insertVersion(tx, effectiveFrom, labels, ctx.userId),
        );
      },
    );
  },
};
