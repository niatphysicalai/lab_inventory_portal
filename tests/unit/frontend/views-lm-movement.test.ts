import { describe, expect, it } from 'vitest';
import { centralRequestStage, groupInLabStock } from '@/data-access/views-lm-movement';

describe('D-030 request progress and In lab grouping', () => {
  it('derives the stage from the request state and its shipment state', () => {
    expect(centralRequestStage('WAITING', null)).toBe('WAITING');
    expect(centralRequestStage('ACTIONED', 'RESERVED')).toBe('PREPARED');
    expect(centralRequestStage('ACTIONED', 'IN_TRANSIT')).toBe('IN_TRANSIT');
    expect(centralRequestStage('ACTIONED', 'COMPLETED')).toBe('RECEIVED');
  });

  it('groups bulk allocations by item and serialized units by name', () => {
    const line = (
      allocationId: string,
      itemId: string,
      name: string,
      q: number,
      serial?: string,
    ) => ({
      allocationId,
      version: 1,
      itemId,
      itemName: name,
      serialOrTag: serial ?? null,
      unitCostPaise: 100,
      quantity: q,
    });
    const groups = groupInLabStock([
      line('a1', 'i1', 'Servo', 3),
      line('a2', 'i1', 'Servo', 2),
      line('a3', 'i2', 'Raspberry Pi', 1, 'RPI-1'),
      line('a4', 'i3', 'Raspberry Pi', 1, 'RPI-2'),
    ]);
    expect(groups.map((g) => [g.name, g.serialized, g.available, g.lines.length])).toEqual([
      ['Raspberry Pi', true, 2, 2],
      ['Servo', false, 5, 2],
    ]);
  });
});
