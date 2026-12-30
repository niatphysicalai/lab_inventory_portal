/**
 * Stock rows (FR-06): one shared rule set for the spreadsheet import and "Add one item".
 * The whole file is refused if any row is invalid; this function reports every problem at once.
 * Limits pending Q-25; "serial or tag means quantity 1" is D-023 item 4, pending Q-24.
 */
import type { RowError } from '@/domain/errors';

import catalogue from '@/contracts/component-images.json';
const images = new Map(catalogue.map((i) => [i.name.trim().toLowerCase(), i.imageUrl]));
export interface StockRowInput {
  isConsumable?: boolean;
  name: string;
  quantity: number;
  unitCostPaise: number;
  serialOrTag?: string | null;
  extra?: Record<string, string>;
}

export interface ValidStockRow {
  imageUrl?: string;
  isConsumable?: boolean;
  name: string;
  quantity: number;
  unitCostPaise: number;
  serialOrTag: string | null;
  extra: Record<string, string>;
}

/** Largest unit cost the database type holds safely in JavaScript (integer paise). */
const MAX_PAISE = Number.MAX_SAFE_INTEGER;
const MAX_QUANTITY = 2_147_483_647; // PostgreSQL integer

/**
 * Validates every row (1-based numbering as shown to the person; row 1 is the first data row).
 * Returns the cleaned rows, or the full list of row errors.
 */
export function validateStockRows(
  rows: readonly unknown[],
): { ok: true; rows: ValidStockRow[] } | { ok: false; errors: RowError[] } {
  const errors: RowError[] = [];
  const out: ValidStockRow[] = [];
  const seenSerials = new Map<string, number>();

  if (rows.length === 0)
    return { ok: false, errors: [{ row: 0, message: 'The file has no rows.' }] };

  rows.forEach((raw, index) => {
    const row = index + 1;
    const r = (raw ?? {}) as Partial<StockRowInput>;
    const name = typeof r.name === 'string' ? r.name.trim() : '';
    if (!name) errors.push({ row, column: 'name', message: 'Name is missing.' });
    else if (name.length > 200)
      errors.push({ row, column: 'name', message: 'Name is longer than 200 characters.' });

    const quantity = r.quantity;
    const quantityOk =
      typeof quantity === 'number' &&
      Number.isInteger(quantity) &&
      quantity >= 1 &&
      quantity <= MAX_QUANTITY;
    if (!quantityOk)
      errors.push({
        row,
        column: 'quantity',
        message: 'Quantity must be a whole number of 1 or more.',
      });

    const cost = r.unitCostPaise;
    if (typeof cost !== 'number' || !Number.isInteger(cost) || cost < 0 || cost > MAX_PAISE)
      errors.push({
        row,
        column: 'unitCost',
        message: 'Unit cost must be 0 or more, in rupees with up to two decimals.',
      });

    const serial =
      typeof r.serialOrTag === 'string' && r.serialOrTag.trim() ? r.serialOrTag.trim() : null;
    if (serial) {
      if (serial.length > 100)
        errors.push({
          row,
          column: 'serialOrTag',
          message: 'Serial or tag is longer than 100 characters.',
        });
      const key = serial.toLowerCase();
      const first = seenSerials.get(key);
      if (first !== undefined)
        errors.push({
          row,
          column: 'serialOrTag',
          message: `Serial or tag ${serial} is also used on row ${first}.`,
        });
      else seenSerials.set(key, row);
      if (quantityOk && quantity !== 1)
        errors.push({
          row,
          column: 'quantity',
          message: 'An item with a serial or tag number must have quantity 1.',
        });
    }

    const extra: Record<string, string> = {};
    if (r.extra && typeof r.extra === 'object') {
      for (const [k, v] of Object.entries(r.extra)) {
        if (typeof v === 'string' && v.trim()) extra[k.trim()] = v.trim();
      }
    }

    const imageKey = Object.keys(extra).find((k) => k.toLowerCase() === 'image');
    const imageUrl = imageKey ? images.get(extra[imageKey]!.toLowerCase()) : undefined;
    if (imageKey && !imageUrl)
      errors.push({
        row,
        column: 'Image',
        message: 'Choose a component name from the image library or leave Image blank.',
      });
    if (imageKey) delete extra[imageKey];
    out.push({
      ...(imageUrl ? { imageUrl } : {}),
      ...(r.isConsumable === true ? { isConsumable: true } : {}),
      name,
      quantity: quantityOk ? (quantity as number) : 0,
      unitCostPaise: typeof cost === 'number' ? cost : 0,
      serialOrTag: serial,
      extra,
    });
  });

  return errors.length ? { ok: false, errors } : { ok: true, rows: out };
}
