/**
 * Stock file parsing (FR-06, D-018 `StockFileParser`). Product-owner decision 2026-12-02 (Q-23 / TD-06):
 * CSV now; .xlsx is refused with a clear message until the format is decided (D-018 names read-excel-file).
 * Columns (case-insensitive, same as public/samples/*.csv): Name, Quantity, Unit cost (rupees, up to two
 * decimals), Serial or tag number; any other column is kept as an extra column. Row validation itself is the
 * shared domain rule (validateStockRows), so the file and the "Add one item" form behave the same.
 */
import { ServiceError } from '@/server/services/shared/errors';

export interface StockFileParser {
  /** Returns raw rows for validateStockRows, or throws a ServiceError (unsupported type, bad header). */
  parse(file: { name: string; type: string; bytes: Uint8Array }): unknown[];
}

import { parseCsvText } from '@/domain/stock/spreadsheet';
export { parseCsvText };
const HEADER: Record<string, 'name' | 'quantity' | 'unitCost' | 'serialOrTag'> = {
  name: 'name',
  'item name': 'name',
  quantity: 'quantity',
  qty: 'quantity',
  'unit cost': 'unitCost',
  'unit cost (₹)': 'unitCost',
  'serial or tag number': 'serialOrTag',
  'serial or tag': 'serialOrTag',
  'serial number': 'serialOrTag',
  'tag number': 'serialOrTag',
  serial: 'serialOrTag',
  tag: 'serialOrTag',
};

/** "1,450.50" / "₹1450" → 145050 paise; anything else → NaN (reported by row validation). */
export function rupeesToPaise(value: string): number {
  const v = value.replace(/[₹,\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(v)) return Number.NaN;
  const [whole, frac = ''] = v.split('.');
  return Number(whole) * 100 + Number(frac.padEnd(2, '0'));
}

const toInt = (value: string) => (/^\s*\d+\s*$/.test(value) ? Number(value.trim()) : Number.NaN);

export const csvStockParser: StockFileParser = {
  parse(file) {
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.xlsx') || lower.endsWith('.xls') || file.type.includes('spreadsheetml'))
      throw new ServiceError('UNSUPPORTED_MEDIA_TYPE', "Excel files can't be uploaded yet.", {
        action: 'In Excel, choose File › Save As › CSV, then upload the CSV file.',
      });
    if (!lower.endsWith('.csv'))
      throw new ServiceError('UNSUPPORTED_MEDIA_TYPE', 'Only CSV files can be uploaded.', {
        action: 'Save the spreadsheet as a .csv file and upload it again.',
      });
    let text: string;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(file.bytes);
    } catch {
      throw new ServiceError('UNSUPPORTED_MEDIA_TYPE', "This file isn't readable text.", {
        action: 'Save the spreadsheet as "CSV UTF-8" and upload it again.',
      });
    }
    let parsed: string[][];
    try {
      parsed = parseCsvText(text);
    } catch {
      throw new ServiceError('VALIDATION_FAILED', 'Close the quoted cell before importing.');
    }
    const [header, ...data] = parsed;
    if (!header)
      throw new ServiceError('VALIDATION_FAILED', 'The file is empty.', {
        rowErrors: [{ row: 0, message: 'The file is empty.' }],
      });
    const columns = header.map((h) => HEADER[h.trim().toLowerCase()] ?? h.trim());
    const keys = columns.filter(Boolean).map((c) => c.toLowerCase());
    if (new Set(keys).size !== keys.length)
      throw new ServiceError(
        'VALIDATION_FAILED',
        'Use one column per field, including a single serial or tag column.',
      );
    const missing = (['name', 'quantity', 'unitCost'] as const).filter((c) => !columns.includes(c));
    if (missing.length)
      throw new ServiceError('VALIDATION_FAILED', 'The first row must name the columns.', {
        action: 'Use the columns Name, Quantity, Unit cost and (optionally) Serial or tag number.',
        rowErrors: missing.map((c) => ({
          row: 0,
          column: c,
          message: `Column "${c === 'unitCost' ? 'Unit cost' : c[0]!.toUpperCase() + c.slice(1)}" is missing.`,
        })),
      });
    return data.map((cells, index) => {
      if (cells.slice(columns.length).some((c) => c.trim()))
        throw new ServiceError(
          'VALIDATION_FAILED',
          `Row ${index + 1} has more values than headers. Check commas and column names.`,
        );
      const extra: Record<string, string> = {};
      const row: Record<string, unknown> = {};
      columns.forEach((col, i) => {
        const cell = (cells[i] ?? '').trim();
        if (col === 'name') row.name = cell;
        else if (col === 'quantity') row.quantity = toInt(cell);
        else if (col === 'unitCost') row.unitCostPaise = rupeesToPaise(cell);
        else if (col === 'serialOrTag') row.serialOrTag = cell || undefined;
        else if (col && cell) extra[col] = cell;
      });
      if (Object.keys(extra).length) row.extra = extra;
      return row;
    });
  },
};
