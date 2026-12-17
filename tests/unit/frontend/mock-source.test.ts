import { beforeEach, describe, expect, it } from 'vitest';
import { createMockDb } from '@/mocks/fixtures';
import { createMockDataSource } from '@/mocks/mock-source';
import { mockId, type MockDb } from '@/mocks/db';

let db: MockDb;
let source: ReturnType<typeof createMockDataSource>;
let n = 0;
const key = () => `test-key-${++n}`;

beforeEach(() => {
  db = createMockDb();
  source = createMockDataSource(db);
});

/**
 * TEST-ONLY simulation of other roles' steps: the five demo campuses are all Active (D-029), so a hand-back is
 * not in the fixtures. Here Jaipur Lab begins closing and its Lab Associate ships three shelf allocations back.
 */
function closingLabWithHandback(d: MockDb) {
  const lab = d.labs.find((l) => l.name === 'Jaipur Lab')!;
  lab.lifecycle = 'CLOSING';
  lab.closingStartedAt = new Date().toISOString();
  lab.version += 1;
  const shelf = d.allocations.filter((a) => a.labId === lab.id && a.status === 'IN_LAB');
  const serialIds = new Set(d.items.filter((i) => i.serialOrTag).map((i) => i.id));
  const picks = [
    ...shelf.filter((a) => !serialIds.has(a.itemId)).slice(0, 2),
    shelf.find((a) => serialIds.has(a.itemId))!,
  ];
  const id = mockId('ship', 0xfff00);
  const now = new Date().toISOString();
  for (const a of picks)
    Object.assign(a, { status: 'IN_TRANSIT', shipmentId: id, version: a.version + 1 });
  d.shipments.push({
    id,
    kind: 'LAB_HANDBACK',
    state: 'IN_TRANSIT',
    fromLabId: lab.id,
    toLabId: null,
    createdById: lab.labAssociateId!,
    senderId: lab.labAssociateId!,
    transferRequestId: null,
    note: null,
    createdAt: now,
    shippedAt: now,
    completedAt: null,
    version: 1,
    lines: picks.map((a, k) => ({
      id: mockId('line', 0xfff00 + k),
      shipmentId: id,
      itemId: a.itemId,
      allocationId: a.id,
      quantitySent: a.quantity,
      quantityAccepted: 0,
      quantityFlagged: 0,
      receivedById: null,
      receivedAt: null,
      flagReason: null,
      flagNote: null,
      flagPhotoId: null,
    })),
  });
  return lab;
}

describe('mock data source: commands behave like the API contract', () => {
  it('refuses a second lab for the same college', async () => {
    const existing = db.labs[0];
    const r = await source.createLab(
      {
        name: 'Another',
        collegeKey: existing!.collegeKey ?? undefined,
        collegeName: 'X',
        location: 'Y',
      },
      key(),
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('DUPLICATE');
  });

  it('refuses a duplicate staff email', async () => {
    const r = await source.createStaff(
      {
        name: 'Copy',
        niatId: 'N24H01B9999',
        email: db.users.find((u) => u.role === 'LAB_ASSOCIATE')!.email!,
        role: 'LAB_ASSOCIATE',
      },
      key(),
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('DUPLICATE');
  });

  it('replays an idempotent command instead of repeating it', async () => {
    const k = key();
    const input = {
      name: 'New Lab',
      collegeKey: 'NEW-001',
      collegeName: 'New College',
      location: 'Somewhere',
    };
    const first = await source.createLab(input, k);
    const second = await source.createLab(input, k);
    expect(first).toEqual(second);
    expect(db.labs.filter((l) => l.collegeKey === 'NEW-001')).toHaveLength(1);
    const reused = await source.createLab({ ...input, name: 'Different' }, k);
    expect(reused.ok).toBe(false);
    if (!reused.ok) expect(reused.error.code).toBe('IDEMPOTENCY_KEY_REUSED');
  });

  it('reports ITEM_CHANGED when the version is stale (first action wins)', async () => {
    const lab = db.labs.find((l) => l.lifecycle === 'ACTIVE')!;
    const ok = await source.updateLab(
      lab.id,
      { expectedVersion: lab.version, name: 'Renamed' },
      key(),
    );
    expect(ok.ok).toBe(true);
    const stale = await source.updateLab(
      lab.id,
      { expectedVersion: lab.version - 1, name: 'Again' },
      key(),
    );
    expect(stale.ok).toBe(false);
    if (!stale.ok) expect(stale.error.code).toBe('ITEM_CHANGED');
  });

  it('requires accepted + flagged to equal what was sent on a hand-back', async () => {
    closingLabWithHandback(db);
    const s = db.shipments.find((x) => x.kind === 'LAB_HANDBACK')!;
    const line = s.lines[0]!;
    const r = await source.receiveShipment(
      s.id,
      {
        expectedVersion: s.version,
        lines: [{ shipmentLineId: line.id, quantityAccepted: 0, quantityFlagged: 0 }],
      },
      key(),
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('VALIDATION_FAILED');
  });

  it('accepts a hand-back: CM becomes responsible, flagged part stays with the sender, the lab stays Closing while it still holds items', async () => {
    closingLabWithHandback(db);
    const s = db.shipments.find((x) => x.kind === 'LAB_HANDBACK')!;
    const sender = s.senderId;
    const [first, ...rest] = s.lines;
    const r = await source.receiveShipment(
      s.id,
      {
        expectedVersion: s.version,
        lines: [
          {
            shipmentLineId: first!.id,
            quantityAccepted: first!.quantitySent - 1,
            quantityFlagged: 1,
            flagReason: 'DAMAGED',
            flagNote: 'Cracked',
          },
          ...rest.map((l) => ({
            shipmentLineId: l.id,
            quantityAccepted: l.quantitySent,
            quantityFlagged: 0,
          })),
        ],
      },
      key(),
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data.flagged).toBe(1);
    expect(r.data.lab?.lifecycle).toBe('CLOSING');
    const cm = db.users.find((u) => u.role === 'CENTRAL_MANAGER')!;
    const accepted = db.allocations.filter(
      (a) =>
        a.status === 'WITH_CENTRAL_MANAGER' &&
        db.history.some(
          (h) => h.allocationId === a.id && h.eventType === 'ACCEPTED' && h.shipmentId === s.id,
        ),
    );
    expect(accepted.every((a) => a.responsibleUserId === cm.id)).toBe(true);
    const flagged = db.allocations.find(
      (a) =>
        a.status === 'FLAGGED' &&
        db.history.some(
          (h) => h.allocationId === a.id && h.shipmentId === s.id && h.eventType === 'FLAGGED',
        ),
    );
    expect(flagged?.responsibleUserId).toBe(sender);
    expect(db.problems.some((p) => p.allocationId === flagged?.id)).toBe(true);
  });

  it('deactivates a closing lab when the CM accepts the last item it held', async () => {
    const lab = closingLabWithHandback(db);
    // Simulate the other roles' steps directly in the fixture data (test-only): the lab now holds only the hand-back.
    db.allocations = db.allocations.filter((a) => a.labId !== lab.id || a.status === 'IN_TRANSIT');
    const s = db.shipments.find((x) => x.kind === 'LAB_HANDBACK' && x.fromLabId === lab.id)!;
    const r = await source.receiveShipment(
      s.id,
      {
        expectedVersion: s.version,
        lines: s.lines.map((l) => ({
          shipmentLineId: l.id,
          quantityAccepted: l.quantitySent,
          quantityFlagged: 0,
        })),
      },
      key(),
    );
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data.lab?.lifecycle).toBe('DEACTIVATED');
  });

  it('saves nothing when a stock file has errors, and lists problems row by row', async () => {
    const before = db.items.length;
    const text = 'Name,Quantity,Unit cost\nGood,1,10\n,2,20\nBad qty,two,30\nNo cost,1,\n';
    const r = await source.importStock({ name: 'stock.csv', text }, undefined, key());
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.rowErrors?.map((e) => e.row)).toEqual([3, 4, 5]);
      expect(r.error.message).toContain('Nothing was saved');
    }
    expect(db.items.length).toBe(before);
  });

  it('creates every row of a valid file With Central Manager', async () => {
    const text =
      'Name,Quantity,Unit cost,Serial or tag number\nKit A,3,450.50,\nBoard B,1,8450,BRD-1\n';
    const preview = await source.previewStockImport({ name: 'ok.csv', text }, key());
    expect(preview.ok && preview.data.rowCount).toBe(2);
    expect(preview.ok && preview.data.totalValuePaise).toBe(3 * 45050 + 845000);
    const r = await source.importStock({ name: 'ok.csv', text }, undefined, key());
    expect(r.ok && r.data.createdItems).toBe(2);
    const created = db.items.find((i) => i.serialOrTag === 'BRD-1')!;
    expect(db.allocations.find((a) => a.itemId === created.id)?.status).toBe(
      'WITH_CENTRAL_MANAGER',
    );
  });

  it('refuses .xlsx with mock data instead of pretending to read it', async () => {
    const r = await source.previewStockImport({ name: 'stock.xlsx', text: '' }, key());
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
  });

  it('only moves items that are In lab when starting a transfer', async () => {
    const withStudent = db.allocations.find((a) => a.status === 'WITH_STUDENT')!;
    const from = db.labs.find((l) => l.id === withStudent.labId)!;
    const to = db.labs.find(
      (l) => l.lifecycle === 'ACTIVE' && l.labAssociateId && l.id !== from.id,
    )!;
    const r = await source.startTransfer(
      {
        fromLabId: from.id,
        toLabId: to.id,
        lines: [
          { allocationId: withStudent.id, expectedVersion: withStudent.version, quantity: 1 },
        ],
      },
      key(),
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('ITEM_WITH_STUDENT');
  });

  it('ships part of a central allocation and keeps quantities consistent', async () => {
    const a = db.allocations.find((x) => x.status === 'WITH_CENTRAL_MANAGER' && x.quantity > 5)!;
    const lab = db.labs.find((l) => l.lifecycle === 'ACTIVE' && l.labAssociateId)!;
    const r = await source.createShipment(
      { toLabId: lab.id, lines: [{ allocationId: a.id, expectedVersion: a.version, quantity: 5 }] },
      key(),
    );
    expect(r.ok).toBe(true);
    const item = db.items.find((i) => i.id === a.itemId)!;
    expect(
      db.allocations.filter((x) => x.itemId === item.id).reduce((s, x) => s + x.quantity, 0),
    ).toBe(item.totalQuantity);
    expect(
      db.allocations.some(
        (x) =>
          x.itemId === item.id &&
          x.status === 'IN_TRANSIT' &&
          x.destinationLabId === lab.id &&
          x.quantity === 5,
      ),
    ).toBe(true);
  });

  it('applies checklist changes from tomorrow without touching today', async () => {
    const today = source.today();
    const before = await source.getChecklist({ day: today });
    const r = await source.updateChecklist({ items: [{ label: 'Only item' }] }, key());
    expect(r.ok).toBe(true);
    expect((await source.getChecklist({ day: today }))?.id).toBe(before?.id);
    expect(r.ok && r.data.effectiveFrom > today).toBe(true);
  });
});

describe('mock data source: reads', () => {
  it('paginates and filters stock by status', async () => {
    const page = await source.listStock({ status: 'IN_LAB', page: 2, pageSize: 10 });
    expect(page.page.page).toBe(2);
    expect(page.data.length).toBeLessThanOrEqual(10);
    expect(page.data.every((r) => r.status === 'IN_LAB')).toBe(true);
  });

  it('lists the four Central Manager pending-work lines in order', async () => {
    const home = await source.getHome();
    expect(home.pending.map((p) => p.kind)).toEqual([
      'TRANSFER_REQUESTS_TO_DECIDE',
      'FLAGGED_ITEMS',
      'LABS_CLOSING',
      'LABS_NOT_CLOSED_DAY',
    ]);
  });

  it('signs in only with the mock Central Manager credentials', async () => {
    expect(
      (await source.signIn({ niatId: 'anjali.menon@example.org', password: 'wrong' })).ok,
    ).toBe(false);
    const ok = await source.signIn({
      niatId: 'anjali.menon@example.org',
      password: 'mock-password-123',
    });
    expect(ok.ok).toBe(true);
    if (ok.ok)
      expect((await source.getSessionUser(ok.data.sessionToken))?.role).toBe('CENTRAL_MANAGER');
  });
});
