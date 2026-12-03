/**
 * Day-end checklist as a Lab Manager (FR-17, W7). One record per lab per IST day. Today's list is the
 * checklist version in force today (a Central Manager change applies from the next day, FR-18). The day closes
 * only when every item is ticked; the record keeps the version it used and can't be changed afterwards
 * (append-only table). Ticks live on the page until the day is closed: no draft table (see handoff).
 */
import { asc, eq } from 'drizzle-orm';
import type { AuthContext } from '@/contracts/auth/context';
import { CloseDayRequest } from '@/contracts/api/audit';
import type { LmDayEndSummary, LmDayEndView } from '@/data-access/views-lm-audits';
import { istDay } from '@/domain/time';
import { checklistItems, checklistVersions, users } from '@/server/db/schema';
import { checklistsRepository, dayEndRepository, labsRepository } from '@/server/repositories';
import type { DbExecutor } from '@/server/repositories/types';
import { ownLabId } from '@/server/services/audit/audit-run-service';
import { runCommand } from '@/server/services/shared/command';
import { nowOf, requirePermission, type ServiceDeps } from '@/server/services/shared/context';
import { ServiceError, notFound } from '@/server/services/shared/errors';
import { isoRequired, parseInput } from '@/server/services/shared/mappers';

async function dayEndFor(db: DbExecutor, labId: string, day: string): Promise<LmDayEndView> {
  const lab = await labsRepository.findById(db, labId);
  if (!lab) throw notFound('your lab');
  const record = await dayEndRepository.findForDay(db, labId, day);
  if (record) {
    // A closed day shows the list it used (never today's newer one), with what was ticked.
    const [items, version, closer] = await Promise.all([
      db
        .select()
        .from(checklistItems)
        .where(eq(checklistItems.versionId, record.checklistVersionId))
        .orderBy(asc(checklistItems.position)),
      db
        .select({ d: checklistVersions.effectiveFrom })
        .from(checklistVersions)
        .where(eq(checklistVersions.id, record.checklistVersionId)),
      db.select({ name: users.name }).from(users).where(eq(users.id, record.closedById)),
    ]);
    const ticked = new Set(record.tickedItemIds);
    return {
      day,
      lab: { id: lab.id, name: lab.name },
      checklist: { versionId: record.checklistVersionId, effectiveFrom: version[0]?.d ?? '' },
      items: items.map((i) => ({
        id: i.id,
        label: i.label,
        position: i.position,
        ticked: ticked.has(i.id),
      })),
      record: { closedAt: isoRequired(record.closedAt), closedByName: closer[0]?.name ?? '' },
    };
  }
  const found = await checklistsRepository.effectiveOn(db, day);
  return {
    day,
    lab: { id: lab.id, name: lab.name },
    checklist: found
      ? { versionId: found.version.id, effectiveFrom: found.version.effectiveFrom }
      : null,
    items: (found?.items ?? []).map((i) => ({
      id: i.id,
      label: i.label,
      position: i.position,
      ticked: false,
    })),
    record: null,
  };
}

export const dayEndService = {
  /** Today's day-end for this lab: the open checklist, or the saved record when already closed. */
  async today(deps: ServiceDeps, ctx: AuthContext): Promise<LmDayEndView> {
    requirePermission(ctx, 'checklist.read');
    return dayEndFor(deps.db, ownLabId(ctx), istDay(nowOf(deps)));
  },

  /** Counts for Lab Manager Home. Same table the Central Manager reads. */
  async summary(deps: ServiceDeps, ctx: AuthContext): Promise<LmDayEndSummary> {
    const v = await this.today(deps, ctx);
    return {
      closed: !!v.record,
      done: v.items.filter((i) => i.ticked).length,
      total: v.items.length,
      versionEffectiveFrom: v.checklist?.effectiveFrom ?? null,
    };
  },

  /** Closes today. Every item of today's list must be ticked. The Lab Manager can't change the list. */
  close(deps: ServiceDeps, ctx: AuthContext, input: unknown, key: string) {
    return runCommand<LmDayEndView>(
      deps,
      ctx,
      {
        name: 'lmDayEnd.close',
        idempotencyKey: key,
        input,
        guard: () => requirePermission(ctx, 'dayEnd.close'),
      },
      async (tx, now) => {
        const req = parseInput(CloseDayRequest, input);
        const labId = ownLabId(ctx);
        const lab = await labsRepository.findById(tx, labId);
        if (!lab) throw notFound('your lab');
        if (lab.lifecycle === 'DEACTIVATED')
          throw new ServiceError('LAB_NOT_ACTIVE', `${lab.name} is deactivated.`);
        const day = istDay(now);
        if (await dayEndRepository.findForDay(tx, labId, day))
          throw new ServiceError('ITEM_CHANGED', 'This day is already closed.', {
            action: 'Refresh the page to see the saved day-end.',
          });
        const found = await checklistsRepository.effectiveOn(tx, day);
        if (!found || !found.items.length)
          throw new ServiceError(
            'VALIDATION_FAILED',
            'There is no day-end checklist to complete yet.',
            {
              action: 'Ask the Central Manager to add checklist items.',
            },
          );
        const ticked = new Set(req.tickedItemIds);
        const missing = found.items.filter((i) => !ticked.has(i.id));
        if (missing.length)
          throw new ServiceError(
            'VALIDATION_FAILED',
            `${missing.length} checklist item${missing.length === 1 ? ' is' : 's are'} not ticked yet.`,
            {
              action: 'Tick every item, then close the day.',
            },
          );
        if ([...ticked].some((id) => !found.items.some((i) => i.id === id)))
          throw new ServiceError(
            'VALIDATION_FAILED',
            "One of the ticked items isn't on today's checklist.",
            {
              action: 'Reload the page and try again.',
            },
          );
        await dayEndRepository.close(tx, {
          labId,
          day,
          checklistVersionId: found.version.id,
          tickedItemIds: found.items.map((i) => i.id),
          closedById: ctx.userId,
        });
        return dayEndFor(tx, labId, day);
      },
    );
  },
};
