import { describe, expect, it } from 'vitest';
import { validateChecklist } from '@/domain/audit/checklist';
import { DomainError } from '@/domain/errors';
import { groupHistory } from '@/domain/inventory/history-groups';
import {
  assertCanBeginDeactivation,
  assertCanReactivate,
  canFinishDeactivation,
  closureBlockers,
} from '@/domain/labs/lifecycle';
import { validateReceiptLine } from '@/domain/movement/receipt';
import { validateStockRows } from '@/domain/stock/import-rows';
import { addDays, checklistEffectiveFrom, istDay } from '@/domain/time';

const codeOf = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as DomainError).code;
  }
  return 'NO_ERROR';
};

describe('IST days (TD-09)', () => {
  it('uses the Asia/Kolkata calendar day', () => {
    expect(istDay(new Date('2026-12-02T18:29:59Z'))).toBe('2026-12-02');
    expect(istDay(new Date('2026-12-02T18:30:00Z'))).toBe('2026-12-03');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(checklistEffectiveFrom(new Date('2026-12-02T06:30:00Z'))).toBe('2026-12-03');
  });
});

describe('stock rows (FR-06)', () => {
  it('accepts valid rows and trims them', () => {
    const r = validateStockRows([{ name: ' Arduino ', quantity: 3, unitCostPaise: 45000 }]);
    expect(r).toEqual({
      ok: true,
      rows: [{ name: 'Arduino', quantity: 3, unitCostPaise: 45000, serialOrTag: null, extra: {} }],
    });
  });

  it('reports every invalid row at once, with row numbers', () => {
    const r = validateStockRows([
      { name: 'Good', quantity: 1, unitCostPaise: 1 },
      { name: '', quantity: 0, unitCostPaise: -5 },
      { name: 'Scope', quantity: 2, unitCostPaise: 100, serialOrTag: 'SN-1' },
      { name: 'Scope 2', quantity: 1, unitCostPaise: 100, serialOrTag: 'sn-1' },
      { name: 'Half', quantity: 1.5, unitCostPaise: 10.5 },
    ]);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    const rows = r.errors.map((e) => `${e.row}:${e.column}`);
    expect(rows).toEqual(
      expect.arrayContaining([
        '2:name',
        '2:quantity',
        '2:unitCost',
        '3:quantity',
        '4:serialOrTag',
        '5:quantity',
        '5:unitCost',
      ]),
    );
    expect(rows).not.toContain('1:name');
  });

  it('refuses an empty file', () => {
    expect(validateStockRows([]).ok).toBe(false);
  });
});

describe('receipt lines (FR-09)', () => {
  it('accepted + flagged must equal sent', () => {
    expect(
      codeOf(() =>
        validateReceiptLine(
          { quantityAccepted: 25, quantityFlagged: 5, flagReason: 'DAMAGED', flagNote: 'Cracked' },
          30,
          'L1',
        ),
      ),
    ).toBe('NO_ERROR');
    expect(
      codeOf(() =>
        validateReceiptLine(
          { quantityAccepted: 25, quantityFlagged: 4, flagReason: 'DAMAGED', flagNote: 'x' },
          30,
          'L1',
        ),
      ),
    ).toBe('VALIDATION_FAILED');
    expect(
      codeOf(() => validateReceiptLine({ quantityAccepted: -1, quantityFlagged: 31 }, 30, 'L1')),
    ).toBe('VALIDATION_FAILED');
  });

  it('flagged units need a reason and a note', () => {
    expect(
      codeOf(() =>
        validateReceiptLine({ quantityAccepted: 0, quantityFlagged: 1, flagNote: 'x' }, 1, 'L1'),
      ),
    ).toBe('NOTE_REQUIRED');
    expect(
      codeOf(() =>
        validateReceiptLine(
          { quantityAccepted: 0, quantityFlagged: 1, flagReason: 'MISSING', flagNote: ' ' },
          1,
          'L1',
        ),
      ),
    ).toBe('NOTE_REQUIRED');
  });
});

describe('lab lifecycle (FR-03)', () => {
  it('lists blockers and finishes only when there are none', () => {
    const blockers = closureBlockers({
      heldByStatus: { IN_LAB: 3, WITH_STUDENT: 1 },
      incomingUnits: 2,
      openStudentRequests: 1,
    });
    expect(blockers.map((b) => b.kind)).toEqual([
      'HELD',
      'WITH_STUDENT',
      'INCOMING',
      'OPEN_REQUESTS',
    ]);
    expect(canFinishDeactivation({ lifecycle: 'CLOSING' }, blockers)).toBe(false);
    expect(canFinishDeactivation({ lifecycle: 'CLOSING' }, [])).toBe(true);
    expect(canFinishDeactivation({ lifecycle: 'ACTIVE' }, [])).toBe(false);
  });

  it('begin needs Active; reactivate needs Deactivated (no Closing → Active, Q-37)', () => {
    expect(codeOf(() => assertCanBeginDeactivation({ name: 'L', lifecycle: 'ACTIVE' }))).toBe(
      'NO_ERROR',
    );
    expect(codeOf(() => assertCanBeginDeactivation({ name: 'L', lifecycle: 'CLOSING' }))).toBe(
      'LAB_NOT_ACTIVE',
    );
    expect(codeOf(() => assertCanReactivate({ name: 'L', lifecycle: 'DEACTIVATED' }))).toBe(
      'NO_ERROR',
    );
    expect(codeOf(() => assertCanReactivate({ name: 'L', lifecycle: 'CLOSING' }))).toBe(
      'TRANSITION_NOT_ALLOWED',
    );
    expect(codeOf(() => assertCanReactivate({ name: 'L', lifecycle: 'ACTIVE' }))).toBe(
      'TRANSITION_NOT_ALLOWED',
    );
  });
});

describe('checklist edits (FR-18)', () => {
  it('returns trimmed labels in order and refuses an empty list (Q-33)', () => {
    expect(
      validateChecklist([{ label: ' Lock ' }, { id: 'a', label: 'Lights' }], new Set(['a'])),
    ).toEqual(['Lock', 'Lights']);
    expect(codeOf(() => validateChecklist([], new Set()))).toBe('VALIDATION_FAILED');
  });

  it('refuses unknown or duplicated item ids and blank labels', () => {
    expect(codeOf(() => validateChecklist([{ id: 'zzz', label: 'x' }], new Set(['a'])))).toBe(
      'VALIDATION_FAILED',
    );
    expect(
      codeOf(() =>
        validateChecklist(
          [
            { id: 'a', label: 'x' },
            { id: 'a', label: 'y' },
          ],
          new Set(['a']),
        ),
      ),
    ).toBe('VALIDATION_FAILED');
    expect(codeOf(() => validateChecklist([{ label: '  ' }], new Set()))).toBe('VALIDATION_FAILED');
  });
});

describe('history grouping (Q-22 decision)', () => {
  it('shows one entry per command that expands into its lines, creation before shipping', () => {
    const t = '2026-12-02T06:30:00.000Z';
    const groups = groupHistory([
      { id: '2', correlationId: 'c1', occurredAt: t, eventType: 'SHIPMENT_SENT' as const },
      { id: '1', correlationId: 'c1', occurredAt: t, eventType: 'STOCK_CREATED' as const },
      {
        id: '3',
        correlationId: 'c2',
        occurredAt: '2026-12-03T06:30:00.000Z',
        eventType: 'ACCEPTED' as const,
      },
    ]);
    expect(groups.map((g) => g.correlationId)).toEqual(['c2', 'c1']);
    expect(groups[1]!.lines.map((l) => l.eventType)).toEqual(['STOCK_CREATED', 'SHIPMENT_SENT']);
    expect(groups[1]!.headline.eventType).toBe('SHIPMENT_SENT');
  });
});
