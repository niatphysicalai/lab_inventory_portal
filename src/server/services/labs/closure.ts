/**
 * Lab closure evaluation, shared by "begin deactivation" (labs service) and hand-back receipt (shipments
 * service). FR-03: a Closing lab becomes Deactivated as soon as nothing blocks it.
 * Product-owner decision 2026-12-02: if nothing blocks when deactivation begins, it finishes at once.
 */
import {
  canFinishDeactivation,
  closureBlockers,
  type ClosureBlocker,
} from '@/domain/labs/lifecycle';
import { labsRepository, type DbExecutor, type LabRow } from '@/server/repositories';
import { closureState } from '@/server/repositories/read';

export async function blockersFor(db: DbExecutor, labId: string): Promise<ClosureBlocker[]> {
  return closureBlockers(await closureState(db, labId));
}

/** Call with the lab row locked FOR UPDATE by this transaction. Returns the (possibly updated) lab. */
export async function finishDeactivationIfClear(
  tx: DbExecutor,
  lab: LabRow,
  now: Date,
): Promise<{ lab: LabRow; finished: boolean; blockers: ClosureBlocker[] }> {
  const blockers = await blockersFor(tx, lab.id);
  if (!canFinishDeactivation(lab, blockers)) return { lab, finished: false, blockers };
  const updated = await labsRepository.setLifecycle(tx, lab.id, lab.version, {
    lifecycle: 'DEACTIVATED',
    deactivatedAt: now,
  });
  return { lab: updated, finished: true, blockers };
}
