import { it, expect } from 'vitest';
import { spreadsheetCsv } from '@/domain/stock/spreadsheet';
import { validateStockRows } from '@/domain/stock/import-rows';
import { categoriesFor } from '@/domain/stock/categories';
import { csvStockParser } from '@/server/import/stock-csv';
const parse = (text: string) =>
  validateStockRows(
    csvStockParser.parse({
      name: 'sheet.csv',
      type: 'text/csv',
      bytes: new TextEncoder().encode(spreadsheetCsv(text)),
    }),
  );
it('preserves Google Sheets cells and validates stock and optional library photos', () => {
  const header = 'Item name\tQuantity\tUnit cost\tCategory\tImage\n';
  expect(parse(header + 'Board, red\t2\t₹1,250.50\tSensors\tSG90 Servo Motor')).toMatchObject({
    ok: true,
    rows: [
      {
        name: 'Board, red',
        quantity: 2,
        unitCostPaise: 125050,
        extra: { Category: 'Sensors' },
        imageUrl: '/component-images/sg90-servo-motor.webp',
      },
    ],
  });
  for (const row of ['\t2\t5', 'Part\t\t5', 'Part\t2\t', 'Part\t2\t5\tTools\tunknown'])
    expect(parse(header + row).ok).toBe(false);
  expect(() => parse('Name,Qty,Quantity,Unit cost\nPart,1,2,50')).toThrow();
});
it('uses existing category columns, then the component catalogue', () => {
  expect(categoriesFor({ name: 'Kit', extra: { Categories: 'Sensors | Motors' } })).toEqual([
    'Sensors',
    'Motors',
  ]);
  expect(categoriesFor({ name: 'SG90 Servo Motor', extra: {} })).toEqual(['Actuators']);
});
