import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { INVENTORY_STATUSES, PROBLEM_SOURCES } from '@/contracts';
import { classifyRequest } from '@/domain/movement/fulfilment';
import { istDate, todayIst } from '@/mocks/db';
import { createMockDb, MOCK_LAB_COUNT, MOCK_LAB_NAMES } from '@/mocks/fixtures';

const istDay = (iso: string) => new Date(Date.parse(iso) + 330 * 60_000).toISOString().slice(0, 10);

const uuid = z.uuid();

describe('mock fixtures conform to the approved contracts (docs/frontend/MOCK_DATA_CONTRACT.md)', () => {
  const db = createMockDb();

  it('has the five fictional demonstration campuses (D-029), all Active with a Lab Manager', () => {
    expect(MOCK_LAB_COUNT).toBe(5);
    expect(db.labs.map((l) => l.name)).toEqual([
      'Hyderabad Lab',
      'Bengaluru Lab',
      'Chennai Lab',
      'Pune Lab',
      'Jaipur Lab',
    ]);
    expect(MOCK_LAB_NAMES).toEqual(db.labs.map((l) => l.name));
    for (const lab of db.labs) {
      expect(lab.lifecycle).toBe('ACTIVE');
      expect(lab.labAssociateId).not.toBeNull();
      expect(lab.instructorId).not.toBeNull();
    }
    expect(new Set(db.labs.map((l) => l.collegeKey)).size).toBe(5); // one lab per college
    expect(new Set(db.labs.map((l) => l.labAssociateId)).size).toBe(5);
    // One Instructor covers several labs.
    expect(new Set(db.labs.map((l) => l.instructorId)).size).toBeLessThan(5);
  });

  it('splits Arduino Uno R4 across the Central Store, campuses, students and movements', () => {
    const arduino = db.items.find((i) => i.name === 'Arduino Uno R4')!;
    expect(arduino.totalQuantity).toBe(120);
    const allocs = db.allocations.filter((a) => a.itemId === arduino.id);
    const statuses = new Set(allocs.map((a) => a.status));
    for (const s of ['WITH_CENTRAL_MANAGER', 'IN_LAB', 'WITH_STUDENT', 'IN_TRANSIT'] as const)
      expect(statuses.has(s), s).toBe(true);
    const pune = db.labs.find((l) => l.name === 'Pune Lab')!;
    const jaipur = db.labs.find((l) => l.name === 'Jaipur Lab')!;
    expect(
      allocs.some((a) => a.status === 'IN_TRANSIT' && a.destinationLabId === pune.id && !a.labId),
    ).toBe(true);
    expect(allocs.some((a) => a.status === 'RESERVED_FOR_TRANSFER' && a.labId === jaipur.id)).toBe(
      true,
    );
    const studentHeld = allocs.filter((a) => a.status === 'WITH_STUDENT');
    expect(new Set(studentHeld.map((a) => a.studentId)).size).toBe(studentHeld.length);
  });

  it('has waiting requests the Central Store can and cannot cover, plus decided ones', () => {
    const central = new Map<string, number>();
    for (const a of db.allocations)
      if (a.status === 'WITH_CENTRAL_MANAGER')
        central.set(a.itemId, (central.get(a.itemId) ?? 0) + a.quantity);
    const waiting = db.transferRequests.filter((r) => r.state === 'WAITING');
    const kinds = waiting.map((r) => classifyRequest(r.lines, central));
    expect(kinds).toContain('CENTRAL_STORE');
    expect(kinds).toContain('NEEDS_SOURCE');
    expect(db.transferRequests.some((r) => r.state === 'DECLINED' && r.decisionNote)).toBe(true);
    const actioned = db.transferRequests.filter((r) => r.state === 'ACTIONED');
    expect(actioned.length).toBeGreaterThanOrEqual(2);
    for (const r of actioned) {
      const s = db.shipments.find((x) => x.id === r.resultingShipmentId);
      expect(s?.toLabId).toBe(r.labId);
      expect(s?.transferRequestId).toBe(r.id);
    }
    expect(
      actioned.some(
        (r) => db.shipments.find((x) => x.id === r.resultingShipmentId)?.kind === 'CENTRAL_TO_LAB',
      ),
    ).toBe(true);
  });

  it('has open movements: a Central Store shipment, a reserved and an in-transit transfer', () => {
    const open = db.shipments.filter((s) => s.state !== 'COMPLETED');
    expect(open.some((s) => s.kind === 'CENTRAL_TO_LAB' && s.state === 'IN_TRANSIT')).toBe(true);
    expect(open.some((s) => s.kind === 'LAB_TO_LAB' && s.state === 'RESERVED')).toBe(true);
    expect(open.some((s) => s.kind === 'LAB_TO_LAB' && s.state === 'IN_TRANSIT')).toBe(true);
    // Movement notes are copied onto each history line of that movement (D-029); flags carry the flag note.
    for (const s of db.shipments.filter((x) => x.note))
      for (const h of db.history.filter((x) => x.shipmentId === s.id && x.eventType !== 'FLAGGED'))
        expect(h.note).toBe(s.note);
  });

  it("has yesterday's (IST) history by the Central Manager and by other staff", () => {
    const yesterday = istDate(1);
    const cm = db.users.find((u) => u.role === 'CENTRAL_MANAGER')!;
    const lines = db.history.filter((h) => istDay(h.occurredAt) === yesterday);
    expect(lines.filter((h) => h.actorId === cm.id).length).toBeGreaterThanOrEqual(3);
    expect(lines.filter((h) => h.actorId !== cm.id).length).toBeGreaterThanOrEqual(3);
  });

  it('never dates anything after the seed time', () => {
    const now = Date.now();
    for (const h of db.history) expect(Date.parse(h.occurredAt)).toBeLessThanOrEqual(now);
  });

  it('keeps each allocation history in time order and ending in its current status', () => {
    for (const a of db.allocations) {
      const lines = db.history
        .filter((h) => h.allocationId === a.id)
        .sort((x, y) => x.occurredAt.localeCompare(y.occurredAt));
      const last = lines[lines.length - 1]!;
      expect(last.toStatus, a.id).toBe(a.status);
    }
  });

  it('has day-end records today and yesterday where some labs closed and some did not', () => {
    for (const day of [todayIst(), istDate(1)]) {
      const closed = new Set(db.dayEnd.filter((d) => d.day === day).map((d) => d.labId));
      expect(closed.size).toBeGreaterThan(0);
      expect(closed.size).toBeLessThan(db.labs.length);
    }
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
    // A deactivated person is never assigned to a lab.
    for (const l of db.labs)
      expect(db.users.find((u) => u.id === l.labAssociateId)?.status).toBe('ACTIVE');
    expect(db.users.filter((u) => u.role === 'CENTRAL_MANAGER')).toHaveLength(1);
  });

  it('includes a partial shipment and pending requests, and no hand-back from an Active lab', () => {
    expect(
      db.shipments.some(
        (s) =>
          s.lines.some((l) => l.quantityFlagged > 0 && l.quantityAccepted > 0) &&
          s.lines.some((l) => !l.receivedAt),
      ),
    ).toBe(true);
    // A hand-back can only be shipped from a Closing lab (T-08); all five demo campuses are Active.
    expect(db.shipments.some((s) => s.kind === 'LAB_HANDBACK')).toBe(false);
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

  it('has D-030 Central Manager requests: waiting, prepared (reserved) and partly sent in transit', () => {
    const crs = db.centralRequests;
    const hyd = db.labs.find((l) => l.name === 'Hyderabad Lab')!;
    const waiting = crs.find((r) => r.state === 'WAITING')!;
    expect(waiting.labId).toBe(hyd.id);
    expect(waiting.lines).toEqual([{ itemId: expect.any(String), quantity: 10 }]);
    expect(db.items.find((i) => i.id === waiting.lines[0]!.itemId)!.name).toMatch(/Ultrasonic/);
    expect(waiting.resultingShipmentId).toBeNull();

    const actioned = crs.filter((r) => r.state === 'ACTIONED');
    const shipmentOf = (id: string | null) => db.shipments.find((s) => s.id === id)!;
    const reserved = actioned.find((r) => shipmentOf(r.resultingShipmentId).state === 'RESERVED')!;
    const moving = actioned.find((r) => shipmentOf(r.resultingShipmentId).state === 'IN_TRANSIT')!;
    expect(moving.shortfallNote).toBeTruthy();
    for (const r of [reserved, moving]) {
      const s = shipmentOf(r.resultingShipmentId);
      expect(s).toMatchObject({ kind: 'LAB_TO_CENTRAL', fromLabId: r.labId, toLabId: null });
      const lab = db.labs.find((l) => l.id === r.labId)!;
      expect(s.senderId).toBe(lab.labAssociateId);
      for (const line of s.lines) {
        const a = db.allocations.find((x) => x.id === line.allocationId)!;
        // The campus Lab Manager stays responsible; never more than was asked for.
        expect(a).toMatchObject({
          labId: r.labId,
          destinationLabId: null,
          shipmentId: s.id,
          responsibleUserId: lab.labAssociateId,
          status: s.state === 'RESERVED' ? 'RESERVED_FOR_TRANSFER' : 'IN_TRANSIT',
        });
        const asked = r.lines.find((l) => l.itemId === a.itemId)!.quantity;
        expect(line.quantitySent).toBeLessThanOrEqual(asked);
        // One history line per change: prepared (and shipped, when in transit).
        const events = db.history
          .filter((h) => h.allocationId === a.id && h.shipmentId === s.id)
          .map((h) => h.eventType);
        expect(events).toEqual(
          s.state === 'RESERVED'
            ? ['PREPARED_FOR_CENTRAL']
            : ['PREPARED_FOR_CENTRAL', 'SHIPPED_TO_CENTRAL'],
        );
      }
    }
  });

  it('records hand-over and return photos in borrowing histories', () => {
    expect(db.history.some((h) => h.eventType === 'HANDED_OVER' && h.photoId)).toBe(true);
    expect(db.history.some((h) => h.eventType === 'RETURN_ACCEPTED' && h.photoId)).toBe(true);
  });
});
