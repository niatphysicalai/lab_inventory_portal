/**
 * Lab lifecycle (FR-03, W8–W9; docs/product/STATE_TRANSITIONS.md §3). Separate from inventory status.
 * Active → Closing (CM) → Deactivated (when nothing blocks) → Active (CM reactivates). Never deleted.
 * Not defined, so not built: Closing → Active (Q-37).
 */
import type { InventoryStatus, LabLifecycle } from '@/contracts/domain/enums';
import { DomainError } from '@/domain/errors';

/**
 * What still ties a lab to stock or borrowing. Computed by the service from the database.
 * - `heldByStatus`: units whose lab is this lab (labId = lab), any status, including items Flagged on
 *   their way back (the Lab Associate stays responsible until resolved, §10 p.17, Q-16).
 * - `incomingUnits`: units In transit or Reserved for transfer towards this lab.
 * - `openStudentRequests`: requests Waiting, Approved or Handed over (FR-03: no open requests).
 */
export interface ClosureState {
  heldByStatus: Partial<Record<InventoryStatus, number>>;
  incomingUnits: number;
  openStudentRequests: number;
}

export interface ClosureBlocker {
  kind: 'HELD' | 'WITH_STUDENT' | 'INCOMING' | 'OPEN_REQUESTS';
  status?: InventoryStatus;
  units: number;
}

export function closureBlockers(state: ClosureState): ClosureBlocker[] {
  const blockers: ClosureBlocker[] = [];
  for (const [status, units] of Object.entries(state.heldByStatus) as [InventoryStatus, number][]) {
    if (!units) continue;
    blockers.push({
      kind: status === 'WITH_STUDENT' ? 'WITH_STUDENT' : 'HELD',
      status,
      units,
    });
  }
  if (state.incomingUnits > 0) blockers.push({ kind: 'INCOMING', units: state.incomingUnits });
  if (state.openStudentRequests > 0)
    blockers.push({ kind: 'OPEN_REQUESTS', units: state.openStudentRequests });
  return blockers;
}

/** L-01: Active → Closing. */
export function assertCanBeginDeactivation(lab: { name: string; lifecycle: LabLifecycle }) {
  if (lab.lifecycle !== 'ACTIVE')
    throw new DomainError(
      'LAB_NOT_ACTIVE',
      `${lab.name} is ${lab.lifecycle === 'CLOSING' ? 'already closing' : 'already deactivated'}.`,
    );
}

/** L-02: Closing → Deactivated only when nothing blocks (FR-03 Check p.6). */
export function canFinishDeactivation(
  lab: { lifecycle: LabLifecycle },
  blockers: ClosureBlocker[],
): boolean {
  return lab.lifecycle === 'CLOSING' && blockers.length === 0;
}

/** L-03: Deactivated → Active. */
export function assertCanReactivate(lab: { name: string; lifecycle: LabLifecycle }) {
  if (lab.lifecycle !== 'DEACTIVATED')
    throw new DomainError(
      'TRANSITION_NOT_ALLOWED',
      lab.lifecycle === 'CLOSING'
        ? `${lab.name} is closing. A closing lab can't be reactivated until it is deactivated.`
        : `${lab.name} is already active.`,
    );
}
