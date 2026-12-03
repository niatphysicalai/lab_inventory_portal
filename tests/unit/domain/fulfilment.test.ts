import { describe, expect, it } from 'vitest';
import { classifyRequest, lineFulfilment } from '@/domain/movement/fulfilment';

const central = new Map([
  ['arduino', 30],
  ['servo', 5],
]);

describe('request fulfilment classification (D-029)', () => {
  it('is Central Store when every line is covered', () => {
    expect(classifyRequest([{ itemId: 'arduino', quantity: 20 }], central)).toBe('CENTRAL_STORE');
  });
  it('needs a source when the Central Store is short', () => {
    expect(classifyRequest([{ itemId: 'servo', quantity: 6 }], central)).toBe('NEEDS_SOURCE');
  });
  it('needs a source for free-text lines', () => {
    expect(classifyRequest([{ itemId: null, quantity: 1 }], central)).toBe('NEEDS_SOURCE');
  });
  it('sums lines for the same item', () => {
    expect(
      classifyRequest(
        [
          { itemId: 'arduino', quantity: 20 },
          { itemId: 'arduino', quantity: 20 },
        ],
        central,
      ),
    ).toBe('NEEDS_SOURCE');
  });
  it('reports per-line availability', () => {
    expect(lineFulfilment({ itemId: 'servo', quantity: 3 }, central)).toEqual({
      itemId: 'servo',
      quantity: 3,
      centralAvailable: 5,
      coveredByCentral: true,
    });
  });
  it('an empty request needs a source', () => {
    expect(classifyRequest([], central)).toBe('NEEDS_SOURCE');
  });
});
