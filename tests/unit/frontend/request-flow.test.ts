import { describe, expect, it } from 'vitest';
import {
  flowSteps,
  groupLabel,
  groupRequests,
  groupState,
  type FlowPart,
} from '@/client/request-flow';

let n = 0;
const part = (over: Partial<FlowPart> = {}): FlowPart => {
  n += 1;
  return {
    id: `r${n}`,
    version: 1,
    status: 'WAITING',
    item: { id: `i${n}`, name: `Part ${n}`, serialOrTag: null },
    quantity: 1,
    reason: 'Line follower',
    decisionNote: null,
    requestedAt: '2026-12-01T10:00:00.000Z',
    units: {},
    ...over,
  };
};
const only = (...parts: FlowPart[]) => {
  const [group, ...rest] = groupRequests(parts);
  if (!group || rest.length) throw new Error('expected one group');
  return group;
};
const states = (...parts: FlowPart[]) => flowSteps(only(...parts)).map((s) => s.state);

describe('groupRequests', () => {
  it('joins parts sent together and puts the newest request first', () => {
    const a = part();
    const b = part({ requestedAt: '2026-12-01T10:00:01.000Z' });
    const other = part({ reason: 'Drone', requestedAt: '2026-12-01T10:00:02.000Z' });
    expect(groupRequests([other, b, a]).map((g) => g.parts)).toEqual([[other], [a, b]]);
  });
  it('keeps apart later requests, a repeated item and different students', () => {
    const a = part();
    const later = part({ requestedAt: '2026-12-01T10:05:00.000Z' });
    expect(groupRequests([a, later])).toHaveLength(2);
    expect(groupRequests([a, part({ item: a.item })])).toHaveLength(2);
    const owners = new Map([[a.id, 'x']]);
    expect(groupRequests([a, part()], (r) => owners.get(r.id) ?? 'y')).toHaveLength(2);
  });
});

describe('flowSteps', () => {
  it('follows one part from raised to returned', () => {
    expect(states(part())).toEqual(['completed', 'pending', 'upcoming', 'upcoming', 'upcoming']);
    expect(states(part({ status: 'APPROVED' }))[2]).toBe('pending');
    expect(states(part({ status: 'HANDED_OVER', units: { HANDED_OVER: 1 } }))[3]).toBe('pending');
    expect(states(part({ status: 'HANDED_OVER', units: { WITH_STUDENT: 1 } }))[4]).toBe('pending');
    expect(states(part({ status: 'CLOSED' }))).toEqual(Array(5).fill('completed'));
  });
  it('keeps every step open that a part is still waiting on', () => {
    const parts = [part(), part({ status: 'HANDED_OVER', units: { HANDED_OVER: 1 } })];
    expect(states(...parts)).toEqual(['completed', 'pending', 'pending', 'pending', 'upcoming']);
    expect(groupState(only(...parts))).toBe('action');
  });
  it('ignores a rejected part unless all were rejected', () => {
    const rejected = part({ status: 'REJECTED' });
    expect(states(rejected, part({ status: 'APPROVED' }))[1]).toBe('completed');
    expect(states(rejected)[1]).toBe('rejected');
    expect(groupLabel(only(rejected))).toBe('Not approved');
  });
  it('asks for action when a return is overdue', () => {
    const late = part({
      status: 'HANDED_OVER',
      units: { WITH_STUDENT: 1 },
      dueAt: '2026-12-02T10:00:00.000Z',
      isOverdue: true,
    });
    expect(groupLabel(only(late))).toBe('Return overdue');
    expect(flowSteps(only(late))[4]?.description).toContain('Overdue');
  });
});
