/**
 * Pure presentation helpers. They derive what to SHOW from contract data; they never decide business rules.
 */
import type { InventoryStatus, StockRow } from '@/contracts';

export interface DeactivationBlocker {
  key: 'withStudents' | 'inLab' | 'awaitingYou' | 'flagged' | 'other';
  label: string;
  units: number;
  href?: string;
  linkLabel?: string;
}

const sum = (rows: StockRow[], statuses: InventoryStatus[]) =>
  rows.filter((r) => statuses.includes(r.status)).reduce((s, r) => s + r.quantity, 0);

/**
 * What still prevents a Closing lab from becoming Deactivated (FR-03, design S-02b).
 * Derived from the lab's allocations. CA-14 proposes the API return this summary directly.
 * "Other" covers statuses whose closure handling is pending a product decision (Q-06).
 */
export function deactivationBlockers(labId: string, rows: StockRow[]): DeactivationBlocker[] {
  const own = rows.filter((r) => r.lab?.id === labId);
  return [
    {
      key: 'withStudents',
      label: 'Items with students: students must return them first',
      units: sum(own, ['WITH_STUDENT']),
      href: `/cm/labs/${labId}?status=WITH_STUDENT`,
      linkLabel: 'View items',
    },
    {
      key: 'inLab',
      label: 'Items still in the lab: the Lab Associate ships these back',
      units: sum(own, ['IN_LAB']),
      href: `/cm/labs/${labId}?status=IN_LAB`,
      linkLabel: 'View items',
    },
    {
      key: 'awaitingYou',
      label: 'Items handed back, waiting for your acceptance',
      units: sum(own, ['IN_TRANSIT']),
      href: '/cm/incoming',
      linkLabel: 'Open in Incoming',
    },
    {
      key: 'flagged',
      label: 'Items you flagged on hand-back: the lab stays Closing until these are resolved',
      units: sum(own, ['FLAGGED']),
      href: `/cm/problems?labId=${labId}`,
      linkLabel: 'Open in Problems',
    },
    {
      key: 'other',
      label:
        'Other items reserved, handed over or returned (how these are handled is awaiting a product decision)',
      units: sum(own, ['RESERVED_FOR_STUDENT', 'HANDED_OVER', 'RETURNED', 'RESERVED_FOR_TRANSFER']),
      href: `/cm/labs/${labId}`,
      linkLabel: 'View items',
    },
  ];
}

/** True when the CM may select this row for "Send to lab" (only stock at the central store). */
export function canSendToLab(row: StockRow): boolean {
  return row.status === 'WITH_CENTRAL_MANAGER';
}

/** "(sender)" note: while In transit or Flagged the sender stays responsible (PRD §4). */
export function isSenderResponsible(status: InventoryStatus): boolean {
  return status === 'IN_TRANSIT' || status === 'FLAGGED';
}
