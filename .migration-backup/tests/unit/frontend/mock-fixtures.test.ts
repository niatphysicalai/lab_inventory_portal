import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { INVENTORY_STATUSES, LAB_LIFECYCLES, PROBLEM_SOURCES } from '@/contracts';
import { todayIst } from '@/mocks/db';
import { createMockDb, MOCK_LAB_COUNT } from '@/mocks/fixtures';

const uuid = z.uuid();

describe('mock fixtures conform to the approved contracts (docs/frontend/MOCK_DATA_CONTRACT.md)', () => {
  const db = createMockDb();

  it('has about 40 fictional labs in all three lifecycle states', () => {
    expect(MOCK_LAB_COUNT).toBe(40);
    expect(db.labs).toHaveLength(40);
    for (const l of LAB_LIFECYCLES) expect(db.labs.some((lab) => lab.lifecycle === l)).toBe(true);
    expect(new Set(db.labs.map((l) => l.collegeKey)).size).toBe(40); // one lab per college
  });

  it('uses UUID-shaped ids everywhere', () => {
    const ids = [
      ...db.users,
      ...db.labs,
      ...db.items,
      ...db.allocations,
      ...db.history,
      ...db.shipments,
      ...db.problems,
      ...db.audits,
    ].map((x) => x.id);
    for (const id of ids) expect(uuid.safeParse(id).success, id).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('represents every approved inventory status and nothing else', () => {
    const used = new Set(db.allocations.map((a) => a.status));
    for (const s of INVENTORY_STATUSES) expect(used.has(s), s).toBe(true);
    for (const s of used) expect(INVENTORY_STATUSES).toContain(s);
  });

  it('gives every allocation exactly one existing responsible person and a positive quantity', () => {
    for (const a of db.allocations) {
      expect(a.quantity).toBeGreaterThan(0);
      expect(db.users.some((u) => u.id === a.responsibleUserId)).toBe(true);
    }
  });

  it('keeps quantities consistent: allocations add up to each item total', () => {
    for (const item of db.items) {
      const sum = db.allocations
        .filter((a) => a.itemId === item.id)
        .reduce((s, a) => s + a.quantity, 0);
      expect(sum, item.name).toBe(item.totalQuantity);
    }
  });

  it('keeps serial or tag numbers unique', () => {
    const serials = db.items.map((i) => i.serialOrTag).filter(Boolean);
    expect(new Set(serials).size).toBe(serials.length);
  });

  it('includes assigned and unassigned staff, and a deactivated account', () => {
    const las = db.users.filter((u) => u.role === 'LAB_ASSOCIATE');
    expect(las.some((u) => db.labs.some((l) => l.labAssociateId === u.id))).toBe(true);
    expect(
      las.some((u) => u.status === 'ACTIVE' && !db.labs.some((l) => l.labAssociateId === u.id)),
    ).toBe(true);
    expect(las.some((u) => u.status === 'DEACTIVATED')).toBe(true);
    expect(db.labs.some((l) => l.lifecycle === 'ACTIVE' && !l.labAssociateId)).toBe(true);
    expect(db.users.filter((u) => u.role === 'CENTRAL_MANAGER')).toHaveLength(1);
  });

  it('includes a partial shipment, a hand-back waiting for the CM and pending transfer requests', () => {
    expect(
      db.shipments.some(
        (s) =>
          s.lines.some((l) => l.quantityFlagged > 0 && l.quantityAccepted > 0) &&
          s.lines.some((l) => !l.receivedAt),
      ),
    ).toBe(true);
    expect(db.shipments.some((s) => s.kind === 'LAB_HANDBACK' && s.state === 'IN_TRANSIT')).toBe(
      true,
    );
    expect(db.transferRequests.filter((r) => r.state === 'WAITING').length).toBeGreaterThan(0);
  });

  it('covers every problem source, each linked to a history line', () => {
    for (const s of PROBLEM_SOURCES)
      expect(
        db.problems.some((p) => p.source === s),
        s,
      ).toBe(true);
    for (const p of db.problems)
      expect(db.history.some((h) => h.id === p.historyLineId)).toBe(true);
  });

  it('has audits with both groups, a missing line, and photos for high-value present lines', () => {
    expect(db.auditLines.some((l) => l.group === 'WITH_STUDENT')).toBe(true);
    expect(db.auditLines.some((l) => l.mark === 'MISSING')).toBe(true);
    for (const l of db.auditLines) {
      const item = db.items.find((i) => i.id === l.itemId);
      if (l.mark === 'PRESENT' && item && item.unitCostPaise > 500_000)
        expect(l.photoId, item.name).not.toBeNull();
    }
  });

  it('has day-end records for today and history for every allocation', () => {
    expect(db.dayEnd.some((d) => d.day === todayIst())).toBe(true);
    for (const a of db.allocations)
      expect(
        db.history.some((h) => h.allocationId === a.id),
        a.id,
      ).toBe(true);
  });

  it('records hand-over and return photos in borrowing histories', () => {
    expect(db.history.some((h) => h.eventType === 'HANDED_OVER' && h.photoId)).toBe(true);
    expect(db.history.some((h) => h.eventType === 'RETURN_ACCEPTED' && h.photoId)).toBe(true);
  });
});
