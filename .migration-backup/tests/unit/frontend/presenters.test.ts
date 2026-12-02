import { describe, expect, it } from 'vitest';
import type { StockRow } from '@/contracts';
import { formatDate, formatMoney, parseRupees, units } from '@/client/format';
import { canSendToLab, deactivationBlockers, isSenderResponsible } from '@/client/presenters';
import { parseQuery, withParams } from '@/client/search-params';
import { parseCsv } from '@/mocks/csv';
import { LabListQuery } from '@/contracts';

const row = (status: StockRow['status'], quantity: number, labId = 'lab-1'): StockRow => ({
  allocationId: `${status}-${quantity}`,
  itemId: 'i',
  name: 'Item',
  serialOrTag: null,
  quantity,
  status,
  lab: { id: labId, name: 'Lab' },
  responsible: { id: 'u', name: 'U', role: 'LAB_ASSOCIATE' },
  version: 1,
});

describe('presenters', () => {
  it('summarises what blocks a closing lab', () => {
    const b = deactivationBlockers('lab-1', [
      row('WITH_STUDENT', 2),
      row('IN_LAB', 12),
      row('IN_TRANSIT', 6),
      row('IN_LAB', 99, 'other-lab'),
    ]);
    expect(Object.fromEntries(b.map((x) => [x.key, x.units]))).toEqual({
      withStudents: 2,
      inLab: 12,
      awaitingYou: 6,
      flagged: 0,
      other: 0,
    });
  });

  it('only allows sending stock that is With Central Manager', () => {
    expect(canSendToLab(row('WITH_CENTRAL_MANAGER', 1))).toBe(true);
    expect(canSendToLab(row('IN_LAB', 1))).toBe(false);
  });

  it('marks the sender as responsible while In transit or Flagged', () => {
    expect(isSenderResponsible('IN_TRANSIT')).toBe(true);
    expect(isSenderResponsible('FLAGGED')).toBe(true);
    expect(isSenderResponsible('IN_LAB')).toBe(false);
  });
});

describe('formatting', () => {
  it('formats rupees with Indian grouping', () => {
    expect(formatMoney(845_000)).toBe('₹8,450');
    expect(formatMoney(12_500_000)).toBe('₹1,25,000');
    expect(formatMoney(45_050)).toBe('₹450.5');
  });

  it('parses typed rupee amounts into paise', () => {
    expect(parseRupees('₹1,250.50')).toBe(125_050);
    expect(parseRupees('abc')).toBeNull();
    expect(parseRupees('1.234')).toBeNull();
  });

  it('formats dates in IST and pluralises units', () => {
    expect(formatDate('2026-12-01')).toBe('1 Dec 2026');
    expect(formatDate('2026-11-30T20:00:00.000Z')).toBe('1 Dec 2026');
    expect(units(1)).toBe('1 unit');
    expect(units(1200)).toBe('1,200 units');
  });
});

describe('search params', () => {
  it('drops only invalid filters', () => {
    expect(parseQuery(LabListQuery, { lifecycle: 'NOPE', q: 'pune', page: '2' })).toMatchObject({
      q: 'pune',
      page: 2,
    });
  });

  it('resets the page when a filter changes', () => {
    expect(withParams('/cm/stock', { page: '3', q: 'servo' }, { status: 'IN_LAB' })).toBe(
      '/cm/stock?q=servo&status=IN_LAB',
    );
  });
});

describe('mock CSV reader', () => {
  it('handles quoted fields, escaped quotes and blank lines', () => {
    expect(parseCsv('a,b\n"x, y","say ""hi"""\n\n1,2\r\n')).toEqual([
      ['a', 'b'],
      ['x, y', 'say "hi"'],
      ['1', '2'],
    ]);
  });
});
