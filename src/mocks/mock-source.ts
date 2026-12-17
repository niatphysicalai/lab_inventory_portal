/**
 * MOCK DATA ONLY — an in-memory implementation of the Central Manager data-access interface.
 *
 * It validates inputs with the shared contract schemas and applies changes to in-memory tables so the UI
 * can be exercised end to end. It is NOT the production business logic (that belongs to src/server/services,
 * built by the backend agents) and nothing here is persisted. Where a product rule is still open, the mock
 * follows the approved design proposal and says so in a comment with the open-question id.
 */
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import {
  AssignLabStaffRequest,
  CreateItemRequest,
  CreateLabRequest,
  CreateShipmentRequest,
  CreateStaffRequest,
  DeactivateStaffRequest,
  DeclineTransferRequestRequest,
  ImportRow,
  LabLifecycleCommand,
  ReceiveShipmentRequest,
  SignInRequest,
  StartTransferRequest,
  UpdateChecklistRequest,
  UpdateLabRequest,
  UpdateStaffRequest,
  PHOTO_CONTENT_TYPES,
  type Allocation,
  type ApiError,
  type ApiList,
  type ErrorCode,
  type HistoryEventType,
  type HistoryLine,
  type HistoryLineView,
  type InventoryStatus,
  type Item,
  type Lab,
  type LabSummary,
  type ListQuery,
  type Shipment,
  type StockRow,
  type UUID,
  type User,
} from '@/contracts';
import type { CentralManagerDataSource } from '@/data-access/types';
import type { InLabHolderView, MovementView } from '@/data-access/views-movement';
import type {
  CommandResult,
  DayEndRowView,
  ImportPreview,
  LabOption,
  ShipmentSummaryView,
  ShipmentView,
  TransferRequestView,
} from '@/data-access/views';
import { parseCsv } from '@/mocks/csv';
import { getMockDb, nextId, todayIst, type MockDb } from '@/mocks/db';
import { createMockDb, mockCentralRequestProgress, type FixtureDb } from '@/mocks/fixtures';
import { groupInLabStock } from '@/data-access/views-lm-movement';

type ErrorBody = ApiError['error'];

const fail = <T>(
  code: ErrorCode,
  message: string,
  extra: Partial<ErrorBody> = {},
): CommandResult<T> => ({
  ok: false,
  error: { code, message, requestId: `mock-${randomUUID().slice(0, 8)}`, ...extra },
});
const ok = <T>(data: T): CommandResult<T> => ({ ok: true, data });

function validate<S extends z.ZodType>(
  schema: S,
  input: unknown,
): { data: z.infer<S> } | { error: CommandResult<never> } {
  const parsed = schema.safeParse(input);
  if (parsed.success) return { data: parsed.data };
  return {
    error: fail('VALIDATION_FAILED', 'Some details need fixing.', {
      action: 'Correct the highlighted fields and try again.',
      fieldErrors: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    }),
  };
}

function paginate<T>(rows: T[], q: Pick<ListQuery, 'page' | 'pageSize'>): ApiList<T> {
  const pageSize = q.pageSize ?? 25;
  const total = rows.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, q.page ?? 1), totalPages);
  return {
    data: rows.slice((page - 1) * pageSize, page * pageSize),
    page: { page, pageSize, total, totalPages },
  };
}

const contains = (value: string | null | undefined, q: string | undefined) =>
  !q || (value ?? '').toLowerCase().includes(q.toLowerCase());

const addDays = (day: string, days: number) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

export function createMockDataSource(
  db: MockDb = getMockDb(() => createMockDb()),
): CentralManagerDataSource {
  /* ---------- lookups ---------- */
  const user = (id: UUID | null | undefined) => db.users.find((u) => u.id === id) ?? null;
  const lab = (id: UUID | null | undefined) => db.labs.find((l) => l.id === id) ?? null;
  const item = (id: UUID) => db.items.find((i) => i.id === id) ?? null;
  const person = (u: User | null) => (u ? { id: u.id, name: u.name } : null);
  const nameOf = (id: UUID | null | undefined) => user(id)?.name ?? 'Unknown person';
  const cm = () => db.users.find((u) => u.role === 'CENTRAL_MANAGER') as User;
  const now = () => new Date().toISOString();
  const today = () => todayIst();

  const unitsAt = (labId: UUID) =>
    db.allocations.filter((a) => a.labId === labId).reduce((s, a) => s + a.quantity, 0);

  const stockRow = (a: Allocation): StockRow => {
    const it = item(a.itemId) as Item;
    const holder = user(a.responsibleUserId) as User;
    const shownLab = lab(a.labId) ?? lab(a.destinationLabId);
    return {
      allocationId: a.id,
      itemId: a.itemId,
      name: it.name,
      serialOrTag: it.serialOrTag,
      quantity: a.quantity,
      status: a.status,
      lab: shownLab ? { id: shownLab.id, name: shownLab.name } : null,
      responsible: { id: holder.id, name: holder.name, role: holder.role },
      version: a.version,
    };
  };

  const labSummary = (l: Lab): LabSummary => {
    const audits = db.audits
      .filter((a) => a.labId === l.id && a.submittedAt)
      .map((a) => a.auditDate)
      .sort();
    return {
      id: l.id,
      name: l.name,
      collegeName: l.collegeName,
      location: l.location,
      lifecycle: l.lifecycle,
      labAssociate: person(user(l.labAssociateId)),
      instructor: person(user(l.instructorId)),
      itemCount: unitsAt(l.id),
      latestAuditDate: audits.at(-1) ?? null,
      dayClosedToday: db.dayEnd.some((d) => d.labId === l.id && d.day === today()),
      version: l.version,
    };
  };

  const historyView = (h: HistoryLine): HistoryLineView => ({
    ...h,
    actor: { id: h.actorId, name: nameOf(h.actorId) },
    ...(h.fromResponsibleId
      ? { fromResponsible: { id: h.fromResponsibleId, name: nameOf(h.fromResponsibleId) } }
      : {}),
    ...(h.toResponsibleId
      ? { toResponsible: { id: h.toResponsibleId, name: nameOf(h.toResponsibleId) } }
      : {}),
    ...(h.photoId ? { photoUrl: `mock:${h.photoId}` } : {}),
  });

  const shipmentSummary = (s: Shipment): ShipmentSummaryView => {
    const units = s.lines.reduce((t, l) => t + l.quantitySent, 0);
    const received = s.lines.reduce((t, l) => t + l.quantityAccepted + l.quantityFlagged, 0);
    const from = lab(s.fromLabId);
    const to = lab(s.toLabId);
    return {
      id: s.id,
      kind: s.kind,
      state: s.state,
      fromLab: from ? { id: from.id, name: from.name } : null,
      toLab: to ? { id: to.id, name: to.name } : null,
      sender: { id: s.senderId, name: nameOf(s.senderId) },
      lineCount: s.lines.length,
      createdAt: s.createdAt,
      shippedAt: s.shippedAt,
      completedAt: s.completedAt,
      version: s.version,
      itemsSummary: s.lines
        .map((l) => `${l.quantitySent} × ${item(l.itemId)?.name ?? 'Item'}`)
        .join('; '),
      units,
      unitsReceived: received,
    };
  };

  const shipmentView = (s: Shipment): ShipmentView => {
    const from = lab(s.fromLabId);
    const to = lab(s.toLabId);
    return {
      ...s,
      fromLab: from ? { id: from.id, name: from.name } : null,
      toLab: to ? { id: to.id, name: to.name } : null,
      sender: { id: s.senderId, name: nameOf(s.senderId) },
      lines: s.lines.map((l) => ({
        ...l,
        itemName: item(l.itemId)?.name ?? 'Item',
        serialOrTag: item(l.itemId)?.serialOrTag ?? null,
      })),
    };
  };

  const transferRequestView = (r: (typeof db.transferRequests)[number]): TransferRequestView => ({
    ...r,
    lab: { id: r.labId, name: lab(r.labId)?.name ?? 'Unknown lab' },
    requestedBy: { id: r.requestedById, name: nameOf(r.requestedById) },
    decidedBy: r.decidedById ? { id: r.decidedById, name: nameOf(r.decidedById) } : null,
  });

  /* ---------- write helpers ---------- */
  function idempotent<T>(
    key: string,
    payload: unknown,
    run: () => CommandResult<T>,
  ): CommandResult<T> {
    const hash = JSON.stringify(payload);
    const seen = db.idempotency.get(key);
    if (seen) {
      return seen.hash === hash
        ? (seen.result as CommandResult<T>)
        : fail('IDEMPOTENCY_KEY_REUSED', 'This action was already sent with different details.', {
            action: 'Reload the page and try again.',
          });
    }
    const result = run();
    db.idempotency.set(key, { hash, result });
    return result;
  }

  const changed = <T>(currentVersion: number, status?: InventoryStatus): CommandResult<T> =>
    fail(
      'ITEM_CHANGED',
      'This has changed since you opened this page. Someone else acted on it first.',
      {
        action: 'Reload to see the latest version.',
        current: { version: currentVersion, ...(status ? { status } : {}) },
      },
    );

  const addHistory = (
    a: Allocation,
    e: {
      type: HistoryEventType;
      actor: UUID;
      from: InventoryStatus | null;
      to: InventoryStatus | null;
      fromResp: UUID | null;
      toResp: UUID | null;
      fromLab?: UUID | null;
      toLab?: UUID | null;
      note?: string | null;
      photoId?: UUID | null;
      shipmentId?: UUID | null;
      quantity?: number;
    },
    correlationId: UUID,
  ) => {
    const line: HistoryLine = {
      id: nextId(db, 'hist'),
      occurredAt: now(),
      eventType: e.type,
      actorId: e.actor,
      itemId: a.itemId,
      allocationId: a.id,
      quantity: e.quantity ?? a.quantity,
      fromStatus: e.from,
      toStatus: e.to,
      fromResponsibleId: e.fromResp,
      toResponsibleId: e.toResp,
      fromLabId: e.fromLab ?? null,
      toLabId: e.toLab ?? null,
      note: e.note ?? null,
      photoId: e.photoId ?? null,
      shipmentId: e.shipmentId ?? null,
      studentRequestId: null,
      auditId: null,
      correlationId,
    };
    db.history.push(line);
    return line;
  };

  /** Moves `quantity` out of `a`; returns the allocation that now represents that quantity. */
  const split = (a: Allocation, quantity: number): Allocation => {
    if (quantity === a.quantity) return a;
    a.quantity -= quantity;
    a.version += 1;
    a.updatedAt = now();
    const part: Allocation = { ...a, id: nextId(db, 'alloc'), quantity, version: 1 };
    db.allocations.push(part);
    return part;
  };
  const touch = (a: Allocation, patch: Partial<Allocation>) => {
    Object.assign(a, patch);
    a.version += 1;
    a.updatedAt = now();
  };

  const createStock = (rows: ImportRow[], destinationLabId: UUID | undefined) => {
    const manager = cm();
    const correlationId = nextId(db, 'corr');
    const created: { item: Item; alloc: Allocation }[] = [];
    for (const row of rows) {
      const it: Item = {
        id: nextId(db, 'item'),
        name: row.name,
        unitCostPaise: row.unitCostPaise,
        serialOrTag: row.serialOrTag ?? null,
        extra: row.extra ?? {},
        totalQuantity: row.quantity,
        createdById: manager.id,
        createdAt: now(),
        version: 1,
      };
      db.items.push(it);
      const alloc: Allocation = {
        id: nextId(db, 'alloc'),
        itemId: it.id,
        quantity: row.quantity,
        status: 'WITH_CENTRAL_MANAGER',
        responsibleUserId: manager.id,
        labId: null,
        destinationLabId: null,
        shipmentId: null,
        studentRequestId: null,
        studentId: null,
        updatedAt: now(),
        version: 1,
      };
      db.allocations.push(alloc);
      // Whether creation is shown as a history line is pending Q-22; the mock records it.
      addHistory(
        alloc,
        {
          type: 'STOCK_CREATED',
          actor: manager.id,
          from: null,
          to: 'WITH_CENTRAL_MANAGER',
          fromResp: null,
          toResp: manager.id,
        },
        correlationId,
      );
      created.push({ item: it, alloc });
    }
    let shipmentId: UUID | undefined;
    if (destinationLabId) {
      const shipment = ship(
        created.map((c) => ({ alloc: c.alloc, quantity: c.alloc.quantity })),
        destinationLabId,
        correlationId,
      );
      shipmentId = shipment.id;
    }
    return { created, shipmentId };
  };

  const ship = (
    picks: { alloc: Allocation; quantity: number }[],
    toLabId: UUID,
    correlationId: UUID,
  ) => {
    const manager = cm();
    const shipment: Shipment = {
      id: nextId(db, 'ship'),
      kind: 'CENTRAL_TO_LAB',
      state: 'IN_TRANSIT',
      fromLabId: null,
      toLabId,
      createdById: manager.id,
      senderId: manager.id,
      transferRequestId: null,
      createdAt: now(),
      shippedAt: now(),
      completedAt: null,
      version: 1,
      lines: [],
    };
    for (const p of picks) {
      const moved = split(p.alloc, p.quantity);
      touch(moved, { status: 'IN_TRANSIT', destinationLabId: toLabId, shipmentId: shipment.id });
      shipment.lines.push({
        id: nextId(db, 'line'),
        shipmentId: shipment.id,
        itemId: moved.itemId,
        allocationId: moved.id,
        quantitySent: p.quantity,
        quantityAccepted: 0,
        quantityFlagged: 0,
        receivedById: null,
        receivedAt: null,
        flagReason: null,
        flagNote: null,
        flagPhotoId: null,
      });
      addHistory(
        moved,
        {
          type: 'SHIPMENT_SENT',
          actor: manager.id,
          from: 'WITH_CENTRAL_MANAGER',
          to: 'IN_TRANSIT',
          fromResp: manager.id,
          toResp: manager.id,
          toLab: toLabId,
          shipmentId: shipment.id,
        },
        correlationId,
      );
    }
    db.shipments.push(shipment);
    const target = lab(toLabId);
    if (target?.labAssociateId) {
      db.alerts.push({
        id: nextId(db, 'alert'),
        recipientId: target.labAssociateId,
        type: 'SHIPMENT_SENT',
        subjectType: 'shipment',
        subjectId: shipment.id,
        createdAt: now(),
        message: 'Items are on the way to your lab.',
        labId: toLabId,
        href: '',
      });
    }
    return shipment;
  };

  /* ---------- stock file reading (mock parser; real parsing is server-side, D-018) ---------- */
  const readStockFile = (file: { name: string; text: string }): CommandResult<ImportPreview> => {
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
      return fail('UNSUPPORTED_MEDIA_TYPE', 'With mock data, only .csv files can be read.', {
        action:
          'Save the sheet as .csv and choose it again. Excel files are read once the real upload service is connected.',
      });
    }
    if (!lower.endsWith('.csv')) {
      return fail('UNSUPPORTED_MEDIA_TYPE', 'This file type cannot be read.', {
        action: 'Choose an .xlsx or .csv file.',
      });
    }
    if (file.text.length > 5 * 1024 * 1024) {
      return fail('PAYLOAD_TOO_LARGE', 'This file is larger than 5 MB.', {
        action: 'Split it into smaller files.',
      });
    }
    const table = parseCsv(file.text);
    const header = (table[0] ?? []).map((h) => h.trim());
    const norm = header.map((h) => h.toLowerCase().replace(/[^a-z]/g, ''));
    const col = (...names: string[]) => norm.findIndex((h) => names.includes(h));
    const nameCol = col('name', 'itemname');
    const qtyCol = col('quantity', 'qty');
    const costCol = col('unitcost', 'unitcostrupees', 'cost');
    const serialCol = col(
      'serialortagnumber',
      'serial',
      'serialnumber',
      'tag',
      'tagnumber',
      'serialortag',
    );
    const missingCols = [
      nameCol < 0 ? 'Name' : null,
      qtyCol < 0 ? 'Quantity' : null,
      costCol < 0 ? 'Unit cost' : null,
    ].filter((c): c is string => c !== null);
    if (missingCols.length) {
      return fail(
        'VALIDATION_FAILED',
        `Nothing was saved. The file has no ${missingCols.join(', ')} column.`,
        {
          action: 'Add the missing column headings in the first row and upload the file again.',
          rowErrors: missingCols.map((c) => ({
            row: 1,
            column: c,
            message: `Column "${c}" is missing`,
          })),
        },
      );
    }
    const rowErrors: { row: number; column?: string; message: string }[] = [];
    const rows: ImportRow[] = [];
    const seenSerial = new Map<string, number>();
    table.slice(1).forEach((cells, i) => {
      const rowNo = i + 2;
      const get = (c: number) => (c >= 0 ? (cells[c] ?? '').trim() : '');
      const name = get(nameCol);
      const qtyText = get(qtyCol);
      const costText = get(costCol).replace(/[₹,\s]/g, '');
      const serial = get(serialCol);
      let bad = false;
      if (!name) {
        rowErrors.push({ row: rowNo, column: 'Name', message: 'Name is missing' });
        bad = true;
      }
      const quantity = Number(qtyText);
      if (!qtyText) {
        rowErrors.push({ row: rowNo, column: 'Quantity', message: 'Quantity is missing' });
        bad = true;
      } else if (!Number.isInteger(quantity) || quantity < 1) {
        rowErrors.push({
          row: rowNo,
          column: 'Quantity',
          message: `"${qtyText}" is not a whole number of 1 or more`,
        });
        bad = true;
      }
      const rupees = Number(costText);
      if (!costText) {
        rowErrors.push({ row: rowNo, column: 'Unit cost', message: 'Unit cost is missing' });
        bad = true;
      } else if (!Number.isFinite(rupees) || rupees < 0 || !/^\d+(\.\d{1,2})?$/.test(costText)) {
        rowErrors.push({
          row: rowNo,
          column: 'Unit cost',
          message: `"${get(costCol)}" is not an amount in rupees`,
        });
        bad = true;
      }
      if (serial) {
        const firstRow = seenSerial.get(serial.toLowerCase());
        const existing = db.items.find(
          (it) => it.serialOrTag?.toLowerCase() === serial.toLowerCase(),
        );
        if (firstRow) {
          rowErrors.push({
            row: rowNo,
            column: 'Serial or tag number',
            message: `${serial} is used twice in this file (rows ${firstRow} and ${rowNo})`,
          });
          bad = true;
        } else if (existing) {
          const where = db.allocations.find((a) => a.itemId === existing.id);
          const place = where ? (lab(where.labId)?.name ?? 'central store') : 'central store';
          rowErrors.push({
            row: rowNo,
            column: 'Serial or tag number',
            message: `${serial} is already used by an existing item: ${existing.name} (${place})`,
          });
          bad = true;
        } else seenSerial.set(serial.toLowerCase(), rowNo);
      }
      if (bad) return;
      const extra: Record<string, string> = {};
      header.forEach((h, c) => {
        if (![nameCol, qtyCol, costCol, serialCol].includes(c) && h && (cells[c] ?? '').trim())
          extra[h] = (cells[c] ?? '').trim();
      });
      rows.push({
        name,
        quantity,
        unitCostPaise: Math.round(rupees * 100),
        ...(serial ? { serialOrTag: serial } : {}),
        ...(Object.keys(extra).length ? { extra } : {}),
      });
    });
    if (table.length < 2) {
      return fail('VALIDATION_FAILED', 'Nothing was saved. The file has no item rows.', {
        action: 'Add at least one item below the heading row.',
      });
    }
    if (rowErrors.length) {
      const badRows = new Set(rowErrors.map((e) => e.row)).size;
      return fail(
        'VALIDATION_FAILED',
        `Nothing was saved. ${badRows} ${badRows === 1 ? 'row has' : 'rows have'} problems.`,
        {
          action: 'Fix these rows in your file and upload it again.',
          rowErrors,
        },
      );
    }
    return ok({
      fileName: file.name,
      rowCount: rows.length,
      unitCount: rows.reduce((s, r) => s + r.quantity, 0),
      totalValuePaise: rows.reduce((s, r) => s + r.quantity * r.unitCostPaise, 0),
      rows: rows.slice(0, 50),
    });
  };

  const labCanReceive = (l: Lab | null): boolean =>
    !!l && l.lifecycle === 'ACTIVE' && !!l.labAssociateId;

  /* ---------- the data source ---------- */
  return {
    kind: 'mock',
    today,

    /* ===== mock reads: agent1-home (only this agent edits between these markers) ===== */
    // Minimal, tests only: the running app uses the real services.
    async getDashboard() {
      return {
        today: today(),
        overview: { requestsWaiting: 0, campusRequests: 0 },
        transferRequests: { total: 0, items: [] },
        stockRequests: { total: 0, items: [] },
        campusRequests: { total: 0, items: [] },
        labOperations: { today: today(), closing: [], notClosedToday: [], activeLabs: 0 },
      };
    },
    async getNavCounts() {
      return { incoming: 0, requests: 0, problems: 0 };
    },
    /* ===== end agent1-home ===== */

    /* ===== mock reads: agent2-stock (only this agent edits between these markers) ===== */
    /** Minimal test double of the grouped Stock read; same grouping and matching rules as the service. */
    async listStockGroups(query) {
      type View = import('@/data-access/views-stock').StockGroupView;
      type Place = import('@/data-access/views-stock').StockPlaceView;
      const q = query.q?.trim().toLowerCase();
      const page = Number(query.page ?? 1);
      const pageSize = Number(query.pageSize ?? 25);
      const keyOf = (it: Item) =>
        it.serialOrTag === null
          ? `item:${it.id}`
          : `serial:${it.name.trim().replace(/\s+/g, ' ').toLowerCase()}|${it.unitCostPaise}`;
      const placeOf = (id: UUID | null): Place => {
        const l = lab(id);
        return l ? { kind: 'LAB', id: l.id, name: l.name } : { kind: 'CENTRAL' };
      };
      const matches = (a: Allocation, it: Item) => {
        if (q && !it.name.toLowerCase().includes(q) && !contains(it.serialOrTag, q)) return false;
        if (query.location === 'central') {
          if (a.labId !== null && !(a.status === 'IN_TRANSIT' && a.destinationLabId === null))
            return false;
        } else if (
          query.location &&
          a.labId !== query.location &&
          a.destinationLabId !== query.location
        )
          return false;
        return !query.status || a.status === query.status;
      };
      const groups = new Map<string, View>();
      for (const a of db.allocations) {
        const it = item(a.itemId) as Item;
        const key = keyOf(it);
        const holder = user(a.responsibleUserId) as User;
        const moving = a.status === 'IN_TRANSIT';
        const g = groups.get(key) ?? {
          key,
          name: it.name,
          unitCostPaise: it.unitCostPaise,
          serialized: it.serialOrTag !== null,
          itemId: it.serialOrTag === null ? it.id : null,
          totalQuantity: 0,
          availableQuantity: 0,
          locationCount: 0,
          matchingQuantity: 0,
          allocationCount: 0,
          matchedBySerial: false,
          allocations: [],
        };
        groups.set(key, g);
        g.totalQuantity += a.quantity;
        g.allocationCount += 1;
        if (a.status === 'WITH_CENTRAL_MANAGER' || a.status === 'IN_LAB')
          g.availableQuantity += a.quantity;
        if (!matches(a, it)) continue;
        g.matchingQuantity += a.quantity;
        if (q && contains(it.serialOrTag, q)) g.matchedBySerial = true;
        g.allocations.push({
          allocationId: a.id,
          itemId: it.id,
          serialOrTag: it.serialOrTag,
          quantity: a.quantity,
          status: a.status,
          place: placeOf(moving ? a.destinationLabId : a.labId),
          from: moving ? placeOf(a.labId) : null,
          to: moving || a.status === 'RESERVED_FOR_TRANSFER' ? placeOf(a.destinationLabId) : null,
          responsible: { id: holder.id, name: holder.name, role: holder.role },
          version: a.version,
        });
      }
      for (const a of db.allocations) {
        const g = groups.get(keyOf(item(a.itemId) as Item)) as View;
        const where = a.status === 'IN_TRANSIT' ? a.destinationLabId : a.labId;
        (g as View & { places?: Set<string> }).places ??= new Set();
        (g as View & { places: Set<string> }).places.add(where ?? 'central');
      }
      const rows = [...groups.values()]
        .map(({ places, ...g }: View & { places?: Set<string> }) => ({
          ...g,
          locationCount: places?.size ?? 0,
        }))
        .filter((g) => g.allocations.length > 0)
        .sort((x, y) => x.name.toLowerCase().localeCompare(y.name.toLowerCase()));
      const total = rows.length;
      return {
        data: rows.slice((page - 1) * pageSize, page * pageSize),
        page: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
        filtered: Boolean(q || query.location || query.status),
      };
    },
    /* ===== end agent2-stock ===== */

    /* ===== mock reads: agent3-movement (only this agent edits between these markers) ===== */
    async getCentralAvailability(itemIds) {
      const out: Record<UUID, number> = {};
      for (const a of db.allocations)
        if (itemIds.includes(a.itemId) && a.status === 'WITH_CENTRAL_MANAGER' && a.labId === null)
          out[a.itemId] = (out[a.itemId] ?? 0) + a.quantity;
      return out;
    },
    async listInLabHolders(itemIds) {
      const byKey = new Map<string, InLabHolderView>();
      for (const a of db.allocations) {
        if (!itemIds.includes(a.itemId) || a.status !== 'IN_LAB' || !a.labId) continue;
        const l = lab(a.labId);
        if (!l) continue;
        const k = `${a.itemId}:${l.id}`;
        const row = byKey.get(k) ?? {
          itemId: a.itemId,
          lab: { id: l.id, name: l.name, lifecycle: l.lifecycle },
          labAssociate: person(user(l.labAssociateId)),
          quantity: 0,
        };
        row.quantity += a.quantity;
        byKey.set(k, row);
      }
      return [...byKey.values()].sort((x, y) => x.lab.name.localeCompare(y.lab.name));
    },
    async listMovements(q) {
      return db.shipments
        .filter(
          (s) =>
            (s.kind === 'CENTRAL_TO_LAB' || s.kind === 'LAB_TO_LAB') &&
            (!q.open || s.state !== 'COMPLETED') &&
            (!q.ids || q.ids.includes(s.id)),
        )
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((s): MovementView => ({
          ...shipmentSummary(s),
          note: s.note ?? null,
          transferRequestId: s.transferRequestId,
          unitsAccepted: s.lines.reduce((t, l) => t + l.quantityAccepted, 0),
          unitsFlagged: s.lines.reduce((t, l) => t + l.quantityFlagged, 0),
          receiver: person(user(lab(s.toLabId)?.labAssociateId)),
        }));
    },
    async listCentralRequests(q) {
      const requests = (db as Partial<FixtureDb>).centralRequests ?? [];
      return requests
        .filter((r) => (!q.state || r.state === q.state) && (!q.labId || r.labId === q.labId))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((r) => mockCentralRequestProgress(db, r, shipmentSummary));
    },
    async getCentralRequest(id) {
      const r = ((db as Partial<FixtureDb>).centralRequests ?? []).find((x) => x.id === id);
      return r ? mockCentralRequestProgress(db, r, shipmentSummary) : null;
    },
    async listLabInLabStock(labId) {
      return groupInLabStock(
        db.allocations
          .filter((a) => a.labId === labId && a.status === 'IN_LAB')
          .map((a) => {
            const it = item(a.itemId) as Item;
            return {
              allocationId: a.id,
              version: a.version,
              itemId: a.itemId,
              itemName: it.name,
              serialOrTag: it.serialOrTag,
              unitCostPaise: it.unitCostPaise,
              quantity: a.quantity,
            };
          }),
      );
    },
    async countIncomingForCentral() {
      return db.shipments.filter(
        (s) =>
          s.state === 'IN_TRANSIT' && (s.kind === 'LAB_HANDBACK' || s.kind === 'LAB_TO_CENTRAL'),
      ).length;
    },
    async getShipmentHistory(id) {
      return db.history
        .filter((h) => h.shipmentId === id)
        .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
        .map(historyView);
    },
    /* ===== end agent3-movement ===== */

    /* ===== mock reads: agent4-audits-day-end (only this agent edits between these markers) ===== */
    async listAuditsFiltered(q) {
      const all = await this.listAudits({ ...q, page: 1, pageSize: 100 } as never);
      const rows = q.missing ? all.data.filter((a) => a.missingCount > 0) : all.data;
      return paginate(rows, { page: q.page ?? 1, pageSize: q.pageSize ?? 25 } as never);
    },
    async listDayEndChecklist(q) {
      const rows = await this.listDayEnd(q);
      return rows.map((r) => {
        const version = r.record
          ? db.checklists.find((c) => c.id === r.record!.checklistVersionId)
          : undefined;
        return {
          ...r,
          answers: (version?.items ?? []).map((i) => ({
            id: i.id,
            label: i.label,
            position: i.position,
            ticked: r.record!.tickedItemIds.includes(i.id),
          })),
        };
      });
    },
    /* ===== end agent4-audits-day-end ===== */

    /* ===== mock reads: agent5-admin-shell (only this agent edits between these markers) ===== */
    /* ===== end agent5-admin-shell ===== */

    async getSessionUser(token) {
      if (!token) return null;
      const u = user(db.sessions.get(token));
      if (!u || u.status !== 'ACTIVE') return null;
      return { id: u.id, name: u.name, role: u.role, niatId: u.niatId ?? null, email: u.email };
    },

    async getHome() {
      const waiting = db.transferRequests
        .filter((r) => r.state === 'WAITING')
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      const flagged = db.allocations.filter((a) => a.status === 'FLAGGED');
      const closing = db.labs.filter((l) => l.lifecycle === 'CLOSING');
      const active = db.labs.filter((l) => l.lifecycle === 'ACTIVE');
      const notClosed = active.filter(
        (l) => !db.dayEnd.some((d) => d.labId === l.id && d.day === today()),
      );
      const oldest = waiting[0];
      const daysWaiting = oldest
        ? Math.floor((Date.now() - Date.parse(oldest.createdAt)) / 86_400_000)
        : 0;
      const names = (ids: (UUID | null)[], max = 3) => {
        const list = [...new Set(ids.map((id) => lab(id)?.name).filter(Boolean))] as string[];
        return list.length > max
          ? `${list.slice(0, max).join(', ')} and ${list.length - max} more`
          : list.join(', ');
      };
      const closingDetail = (l: Lab) => {
        const inLab = db.allocations
          .filter((a) => a.labId === l.id && a.status === 'IN_LAB')
          .reduce((s, a) => s + a.quantity, 0);
        const back = db.allocations
          .filter(
            (a) => a.labId === l.id && a.status === 'IN_TRANSIT' && a.destinationLabId === null,
          )
          .reduce((s, a) => s + a.quantity, 0);
        return `${l.name}: ${inLab} ${inLab === 1 ? 'item' : 'items'} still to be shipped back, ${back} waiting for your acceptance`;
      };
      const manager = cm();
      return {
        pending: [
          {
            kind: 'TRANSFER_REQUESTS_TO_DECIDE',
            count: waiting.length,
            href: '/cm/requests',
            detail: waiting.length
              ? `Oldest waiting ${daysWaiting === 0 ? 'since today' : `${daysWaiting} ${daysWaiting === 1 ? 'day' : 'days'}`} · ${names(waiting.map((r) => r.labId))}`
              : 'None',
          },
          {
            kind: 'FLAGGED_ITEMS',
            count: flagged.length,
            href: '/cm/problems?source=FLAGGED_ON_RECEIPT',
            detail: flagged.length
              ? `${flagged.reduce((s, a) => s + a.quantity, 0)} units · ${names(flagged.map((a) => a.labId))}`
              : 'None',
          },
          {
            kind: 'LABS_CLOSING',
            count: closing.length,
            href:
              closing.length === 1
                ? `/cm/labs/${(closing[0] as Lab).id}`
                : '/cm/labs?lifecycle=CLOSING',
            detail: closing.length ? closing.map(closingDetail).join(' · ') : 'None',
          },
          {
            kind: 'LABS_NOT_CLOSED_DAY',
            count: notClosed.length,
            href: '/cm/day-end?status=open',
            detail: `${notClosed.length} of ${active.length} active labs · ${names(notClosed.map((l) => l.id))}`,
          },
        ],
        alerts: db.alerts
          .filter((a) => a.recipientId === manager.id)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .slice(0, 10)
          .map((a) => ({
            id: a.id,
            type: a.type,
            subjectType: a.subjectType,
            subjectId: a.subjectId,
            createdAt: a.createdAt,
            href: a.href,
            message: a.message,
            labName: lab(a.labId)?.name ?? null,
          })),
      };
    },

    async listLabs(q) {
      const rows = db.labs
        .filter(
          (l) =>
            (!q.lifecycle || l.lifecycle === q.lifecycle) &&
            (contains(l.name, q.q) || contains(l.collegeName, q.q) || contains(l.location, q.q)),
        )
        .map(labSummary);
      const sort = q.sort ?? 'name';
      rows.sort((a, b) =>
        sort === '-items'
          ? b.itemCount - a.itemCount
          : sort === 'audit'
            ? (a.latestAuditDate ?? '').localeCompare(b.latestAuditDate ?? '')
            : a.name.localeCompare(b.name),
      );
      return paginate(rows, q);
    },

    async listLabOptions(): Promise<LabOption[]> {
      return db.labs
        .map((l) => ({
          id: l.id,
          name: l.name,
          collegeName: l.collegeName,
          lifecycle: l.lifecycle,
          labAssociate: person(user(l.labAssociateId)),
          instructor: person(user(l.instructorId)),
        }))
        .sort((a, b) => a.name.localeCompare(b.name));
    },

    async getLab(id) {
      const l = lab(id);
      if (!l) return null;
      const allocations = db.allocations
        .filter((a) => a.labId === l.id || a.destinationLabId === l.id)
        .map(stockRow)
        .sort((a, b) => a.name.localeCompare(b.name));
      return { ...labSummary(l), collegeKey: l.collegeKey, allocations };
    },

    async listStaff(q) {
      const rows = db.users
        .filter(
          (u) =>
            (u.role === 'LAB_ASSOCIATE' || u.role === 'INSTRUCTOR') &&
            (!q.role || u.role === q.role) &&
            (!q.status || u.status === q.status) &&
            (contains(u.name, q.q) || contains(u.niatId, q.q) || contains(u.email, q.q)),
        )
        .map((u) => ({
          id: u.id,
          name: u.name,
          niatId: u.niatId ?? '',
          email: u.email ?? null,
          role: u.role as 'LAB_ASSOCIATE' | 'INSTRUCTOR',
          status: u.status,
          labs: db.labs
            .filter((l) => l.labAssociateId === u.id || l.instructorId === u.id)
            .map((l) => ({ id: l.id, name: l.name })),
          version: u.version,
        }))
        .sort((a, b) => a.name.localeCompare(b.name));
      return paginate(rows, q);
    },

    async getStaff(id) {
      const u = user(id);
      if (!u || (u.role !== 'LAB_ASSOCIATE' && u.role !== 'INSTRUCTOR')) return null;
      return {
        id: u.id,
        name: u.name,
        niatId: u.niatId ?? '',
        email: u.email ?? null,
        role: u.role,
        status: u.status,
        labs: db.labs
          .filter((l) => l.labAssociateId === u.id || l.instructorId === u.id)
          .map((l) => ({ id: l.id, name: l.name })),
        version: u.version,
        responsibleUnits: db.allocations
          .filter((a) => a.responsibleUserId === u.id)
          .reduce((s, a) => s + a.quantity, 0),
      };
    },

    async listStock(q) {
      const statuses =
        q.status === undefined ? null : Array.isArray(q.status) ? q.status : [q.status];
      const rows = db.allocations
        .filter((a) => {
          const it = item(a.itemId) as Item;
          if (q.central && !(a.labId === null && a.destinationLabId === null)) return false;
          if (q.labId && a.labId !== q.labId && a.destinationLabId !== q.labId) return false;
          if (statuses && !statuses.includes(a.status)) return false;
          if (q.holderId && a.responsibleUserId !== q.holderId) return false;
          return contains(it.name, q.q) || contains(it.serialOrTag, q.q);
        })
        .map(stockRow);
      rows.sort(
        (a, b) =>
          a.name.localeCompare(b.name) ||
          (a.serialOrTag ?? '').localeCompare(b.serialOrTag ?? '') ||
          a.status.localeCompare(b.status),
      );
      return paginate(rows, q);
    },

    async getItem(id) {
      const it = item(id);
      if (!it) return null;
      return { ...it, allocations: db.allocations.filter((a) => a.itemId === id).map(stockRow) };
    },

    async listItemHistory(id, q) {
      const rows = db.history
        .filter((h) => h.itemId === id)
        .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
        .map(historyView);
      return paginate(rows, q);
    },

    async listLabHistory(labId, q) {
      const here = new Set(
        db.allocations
          .filter((a) => a.labId === labId || a.destinationLabId === labId)
          .map((a) => a.id),
      );
      const rows = db.history
        .filter((h) => h.fromLabId === labId || h.toLabId === labId || here.has(h.allocationId))
        .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
        .map(historyView);
      return paginate(rows, q);
    },

    async listShipments(q) {
      const rows = db.shipments
        .filter(
          (s) =>
            (!q.kind || s.kind === q.kind) &&
            (!q.state || s.state === q.state) &&
            (!q.labId || s.fromLabId === q.labId || s.toLabId === q.labId),
        )
        .filter(
          (s) =>
            !q.direction ||
            (q.direction === 'INCOMING' ? s.toLabId === null : s.fromLabId === null),
        )
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map(shipmentSummary);
      return paginate(rows, q);
    },

    async getShipment(id) {
      const s = db.shipments.find((x) => x.id === id);
      return s ? shipmentView(s) : null;
    },

    async listTransferRequests(q) {
      const rows = db.transferRequests
        .filter((r) => (!q.state || r.state === q.state) && (!q.labId || r.labId === q.labId))
        .sort((a, b) =>
          q.state === 'WAITING'
            ? a.createdAt.localeCompare(b.createdAt)
            : (b.decidedAt ?? b.createdAt).localeCompare(a.decidedAt ?? a.createdAt),
        )
        .map(transferRequestView);
      return paginate(rows, q);
    },

    async getTransferRequest(id) {
      const r = db.transferRequests.find((x) => x.id === id);
      return r ? transferRequestView(r) : null;
    },

    async listProblems(q) {
      const rows = db.problems
        .filter((p) => (!q.labId || p.labId === q.labId) && (!q.source || p.source === q.source))
        .sort((a, b) => b.reportedAt.localeCompare(a.reportedAt))
        .map((p) => ({
          id: p.id,
          source: p.source,
          lab: lab(p.labId) ? { id: p.labId as UUID, name: (lab(p.labId) as Lab).name } : null,
          item: { id: p.itemId, name: item(p.itemId)?.name ?? 'Item' },
          quantity: p.quantity,
          reportedBy: { id: p.reportedById, name: nameOf(p.reportedById) },
          reportedAt: p.reportedAt,
          note: p.note,
          itemHistoryHref: `/cm/items/${p.itemId}?entry=${p.historyLineId}#history`,
        }));
      return paginate(rows, q);
    },

    async listAudits(q) {
      const rows = db.audits
        .filter(
          (a) =>
            a.submittedAt &&
            (!q.labId || a.labId === q.labId) &&
            (!q.date || a.auditDate === q.date) &&
            (!q.from || a.auditDate >= q.from) &&
            (!q.to || a.auditDate <= q.to),
        )
        .sort(
          (a, b) =>
            b.auditDate.localeCompare(a.auditDate) ||
            (lab(a.labId)?.name ?? '').localeCompare(lab(b.labId)?.name ?? ''),
        )
        .map((a) => {
          const lines = db.auditLines.filter((l) => l.auditId === a.id);
          return {
            id: a.id,
            lab: { id: a.labId, name: lab(a.labId)?.name ?? 'Unknown lab' },
            auditDate: a.auditDate,
            submittedBy: a.submittedById
              ? { id: a.submittedById, name: nameOf(a.submittedById) }
              : null,
            submittedAt: a.submittedAt,
            lineCount: lines.length,
            missingCount: lines.filter((l) => l.mark === 'MISSING').length,
          };
        });
      return paginate(rows, q);
    },

    async getAudit(id) {
      const a = db.audits.find((x) => x.id === id);
      if (!a) return null;
      const lines = db.auditLines.filter((l) => l.auditId === id);
      return {
        id: a.id,
        lab: { id: a.labId, name: lab(a.labId)?.name ?? 'Unknown lab' },
        auditDate: a.auditDate,
        submittedBy: a.submittedById
          ? { id: a.submittedById, name: nameOf(a.submittedById) }
          : null,
        submittedAt: a.submittedAt,
        lineCount: lines.length,
        missingCount: lines.filter((l) => l.mark === 'MISSING').length,
        lines: lines.map((l) => ({
          id: l.id,
          itemId: l.itemId,
          itemName: item(l.itemId)?.name ?? 'Item',
          quantity: l.quantity,
          group: l.group,
          student: l.studentId ? { id: l.studentId, name: nameOf(l.studentId) } : null,
          mark: l.mark,
          photoUrl: l.photoId ? `mock:${l.photoId}` : null,
        })),
      };
    },

    async getChecklist(q) {
      const day = q.day ?? today();
      const candidates = db.checklists
        .filter((c) => c.effectiveFrom <= day)
        .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
      return candidates[0] ?? null;
    },

    async listDayEnd(q): Promise<DayEndRowView[]> {
      return db.labs
        .filter((l) => l.lifecycle !== 'DEACTIVATED' && (!q.labId || l.id === q.labId))
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((l) => {
          const record = db.dayEnd.find((d) => d.labId === l.id && d.day === q.day);
          const version = record
            ? db.checklists.find((c) => c.id === record.checklistVersionId)
            : undefined;
          return {
            lab: { id: l.id, name: l.name, lifecycle: l.lifecycle },
            closed: !!record,
            ...(record
              ? {
                  record: {
                    ...record,
                    closedByName: nameOf(record.closedById),
                    checklistEffectiveFrom: version?.effectiveFrom ?? '',
                  },
                }
              : {}),
          };
        });
    },

    async getStudentLog(id) {
      const s = user(id);
      if (!s || s.role !== 'STUDENT') return null;
      const l = db.labs.find((x) => x.collegeKey === s.collegeId) ?? null;
      const requestIds = new Set(
        db.studentRequests.filter((r) => r.studentId === id).map((r) => r.id),
      );
      const allocIds = new Set(
        db.history
          .filter((h) => h.studentRequestId && requestIds.has(h.studentRequestId))
          .map((h) => h.allocationId),
      );
      return {
        student: {
          id: s.id,
          name: s.name,
          studentId: s.studentId ?? null,
          collegeName: s.collegeName ?? null,
          lab: l ? { id: l.id, name: l.name } : null,
        },
        holding: db.allocations
          .filter(
            (a) => a.responsibleUserId === id || (a.studentId === id && a.status !== 'IN_LAB'),
          )
          .map(stockRow),
        history: db.history
          .filter((h) => allocIds.has(h.allocationId) && h.studentRequestId !== null)
          .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
          .map(historyView),
      };
    },

    /* ---------------- commands ---------------- */

    async signIn(input) {
      const v = validate(SignInRequest, input);
      if ('error' in v) return v.error;
      const needle = v.data.niatId.toLowerCase();
      const u = db.users.find(
        (x) =>
          (x.niatId?.toLowerCase() === needle || x.email?.toLowerCase() === needle) &&
          x.role !== 'STUDENT',
      );
      const secret = u ? db.passwords.get(u.id) : undefined;
      if (!u || !secret || secret !== v.data.password || u.status !== 'ACTIVE') {
        return fail(
          'UNAUTHENTICATED',
          'NIAT ID or password is incorrect, or the account is not active.',
        );
      }
      const token = randomUUID();
      db.sessions.set(token, u.id);
      return ok({
        user: { id: u.id, name: u.name, role: u.role, niatId: u.niatId ?? null, email: u.email },
        sessionToken: token,
      });
    },

    async createLab(input, key) {
      return idempotent(key, input, () => {
        const v = validate(CreateLabRequest, input);
        if ('error' in v) return v.error;
        const clash = db.labs.find(
          (l) =>
            (!!v.data.collegeKey &&
              (l.collegeKey ?? '').toLowerCase() === v.data.collegeKey.toLowerCase()) ||
            l.collegeName.trim().toLowerCase() === v.data.collegeName.trim().toLowerCase(),
        );
        if (clash)
          return fail(
            'DUPLICATE',
            `A lab already exists for this college: ${clash.name}. Each college has one lab.`,
            {
              fieldErrors: [
                { path: 'collegeKey', message: 'A lab already exists for this college.' },
              ],
            },
          );
        const l: Lab = {
          id: nextId(db, 'lab'),
          ...v.data,
          collegeKey: v.data.collegeKey ?? null,
          lifecycle: 'ACTIVE',
          labAssociateId: null,
          instructorId: null,
          createdAt: now(),
          closingStartedAt: null,
          deactivatedAt: null,
          version: 1,
        };
        db.labs.push(l);
        return ok(l);
      });
    },

    async updateLab(id, input, key) {
      return idempotent(key, { id, input }, () => {
        const v = validate(UpdateLabRequest, input);
        if ('error' in v) return v.error;
        const l = lab(id);
        if (!l) return fail('NOT_FOUND', 'We couldn’t find this lab.');
        if (l.version !== v.data.expectedVersion) return changed(l.version);
        Object.assign(
          l,
          Object.fromEntries(
            Object.entries(v.data).filter(
              ([key, value]) => key !== 'expectedVersion' && value !== undefined,
            ),
          ),
        );
        l.version += 1;
        return ok({ ...l });
      });
    },

    async assignLabStaff(id, input, key) {
      return idempotent(key, { id, input }, () => {
        const v = validate(AssignLabStaffRequest, input);
        if ('error' in v) return v.error;
        const l = lab(id);
        if (!l) return fail('NOT_FOUND', 'We couldn’t find this lab.');
        if (l.version !== v.data.expectedVersion) return changed(l.version);
        if (v.data.labAssociateId) {
          const la = user(v.data.labAssociateId);
          if (!la || la.role !== 'LAB_ASSOCIATE' || la.status !== 'ACTIVE')
            return fail('VALIDATION_FAILED', 'Choose an active Lab Manager.', {
              fieldErrors: [{ path: 'labAssociateId', message: 'Choose an active Lab Manager.' }],
            });
          const elsewhere = db.labs.find((x) => x.labAssociateId === la.id && x.id !== l.id);
          if (elsewhere)
            return fail(
              'DUPLICATE',
              `${la.name} is already the Lab Manager of ${elsewhere.name}. Each Lab Manager looks after one lab.`,
              {
                fieldErrors: [
                  { path: 'labAssociateId', message: `Already assigned to ${elsewhere.name}.` },
                ],
              },
            );
        }
        if (v.data.instructorId) {
          const ins = user(v.data.instructorId);
          if (!ins || ins.role !== 'INSTRUCTOR' || ins.status !== 'ACTIVE')
            return fail('VALIDATION_FAILED', 'Choose an active Instructor.', {
              fieldErrors: [{ path: 'instructorId', message: 'Choose an active Instructor.' }],
            });
        }
        // Items of a replaced Lab Associate are NOT moved here; reassignment is pending Q-12.
        l.labAssociateId = v.data.labAssociateId;
        l.instructorId = v.data.instructorId;
        l.version += 1;
        return ok({ ...l });
      });
    },

    async deactivateLab(id, input, key) {
      return idempotent(key, { id, input }, () => {
        const v = validate(LabLifecycleCommand, input);
        if ('error' in v) return v.error;
        const l = lab(id);
        if (!l) return fail('NOT_FOUND', 'We couldn’t find this lab.');
        if (l.version !== v.data.expectedVersion) return changed(l.version);
        if (l.lifecycle !== 'ACTIVE')
          return fail('LAB_NOT_ACTIVE', `${l.name} is not active, so it can't be deactivated.`);
        l.lifecycle = 'CLOSING';
        l.closingStartedAt = now();
        l.version += 1;
        if (l.labAssociateId)
          db.alerts.push({
            id: nextId(db, 'alert'),
            recipientId: l.labAssociateId,
            type: 'LAB_DEACTIVATION_STARTED',
            subjectType: 'lab',
            subjectId: l.id,
            createdAt: now(),
            message: 'Your lab is closing. Ship every item back to the Central Manager.',
            labId: l.id,
            href: '',
          });
        return ok({ ...l });
      });
    },

    async reactivateLab(id, input, key) {
      return idempotent(key, { id, input }, () => {
        const v = validate(LabLifecycleCommand, input);
        if ('error' in v) return v.error;
        const l = lab(id);
        if (!l) return fail('NOT_FOUND', 'We couldn’t find this lab.');
        if (l.version !== v.data.expectedVersion) return changed(l.version);
        if (l.lifecycle !== 'DEACTIVATED')
          return fail('TRANSITION_NOT_ALLOWED', 'Only a deactivated lab can be reactivated.');
        l.lifecycle = 'ACTIVE';
        l.deactivatedAt = null;
        l.closingStartedAt = null;
        l.version += 1;
        return ok({ ...l });
      });
    },

    async createStaff(input, key) {
      return idempotent(key, input, () => {
        const v = validate(CreateStaffRequest, input);
        if ('error' in v) return v.error;
        const idClash = db.users.find(
          (u) => u.niatId?.toLowerCase() === v.data.niatId.toLowerCase(),
        );
        if (idClash)
          return fail(
            'DUPLICATE',
            `This NIAT ID is already used by ${idClash.name}. Each NIAT ID can be used once.`,
            { fieldErrors: [{ path: 'niatId', message: `Already used by ${idClash.name}.` }] },
          );
        const normalizedEmail = v.data.email ?? null;
        if (normalizedEmail) {
          const clash = db.users.find((u) => u.email?.toLowerCase() === normalizedEmail);
          if (clash)
            return fail(
              'DUPLICATE',
              `This email is already used by ${clash.name}. Each email can be used once.`,
              { fieldErrors: [{ path: 'email', message: `Already used by ${clash.name}.` }] },
            );
        }
        const u: User = {
          id: nextId(db, 'user'),
          role: v.data.role,
          name: v.data.name,
          niatId: v.data.niatId,
          email: normalizedEmail,
          status: 'ACTIVE',
          mustChangePassword: true,
          createdAt: now(),
          deactivatedAt: null,
          version: 1,
        };
        db.users.push(u);
        return ok({
          staff: {
            id: u.id,
            name: u.name,
            niatId: v.data.niatId,
            email: normalizedEmail,
            role: v.data.role,
            status: 'ACTIVE',
            labs: [],
            version: 1,
          },
        });
      });
    },

    async updateStaff(id, input, key) {
      return idempotent(key, { id, input }, () => {
        const v = validate(UpdateStaffRequest, input);
        if ('error' in v) return v.error;
        const u = user(id);
        if (!u || (u.role !== 'LAB_ASSOCIATE' && u.role !== 'INSTRUCTOR'))
          return fail('NOT_FOUND', 'We couldn’t find this person.');
        if (u.version !== v.data.expectedVersion) return changed(u.version);
        if (v.data.niatId) {
          const clash = db.users.find(
            (x) => x.niatId?.toLowerCase() === v.data.niatId!.toLowerCase() && x.id !== id,
          );
          if (clash)
            return fail(
              'DUPLICATE',
              `This NIAT ID is already used by ${clash.name}. Each NIAT ID can be used once.`,
              { fieldErrors: [{ path: 'niatId', message: `Already used by ${clash.name}.` }] },
            );
          u.niatId = v.data.niatId;
        }
        if (v.data.email !== undefined) {
          if (v.data.email) {
            const clash = db.users.find(
              (x) => x.email?.toLowerCase() === v.data.email && x.id !== id,
            );
            if (clash)
              return fail(
                'DUPLICATE',
                `This email is already used by ${clash.name}. Each email can be used once.`,
                { fieldErrors: [{ path: 'email', message: `Already used by ${clash.name}.` }] },
              );
          }
          u.email = v.data.email ?? null;
        }
        if (v.data.name) u.name = v.data.name;
        u.version += 1;
        return ok({
          id: u.id,
          name: u.name,
          niatId: u.niatId ?? '',
          email: u.email ?? null,
          role: u.role,
          status: u.status,
          labs: db.labs
            .filter((l) => l.labAssociateId === u.id || l.instructorId === u.id)
            .map((l) => ({ id: l.id, name: l.name })),
          version: u.version,
        });
      });
    },

    async deactivateStaff(id, input, key) {
      return idempotent(key, { id, input }, () => {
        const v = validate(DeactivateStaffRequest, input);
        if ('error' in v) return v.error;
        const u = user(id);
        if (!u || (u.role !== 'LAB_ASSOCIATE' && u.role !== 'INSTRUCTOR'))
          return fail('NOT_FOUND', 'We couldn’t find this person.');
        if (u.version !== v.data.expectedVersion) return changed(u.version);
        if (u.status === 'DEACTIVATED')
          return fail('TRANSITION_NOT_ALLOWED', `${u.name} is already deactivated.`);
        u.status = 'DEACTIVATED';
        u.deactivatedAt = now();
        u.version += 1;
        for (const [token, uid] of db.sessions) if (uid === id) db.sessions.delete(token);
        // Lab assignments and responsibility are kept (Q-29 pending).
        return ok({
          id: u.id,
          name: u.name,
          niatId: u.niatId ?? '',
          email: u.email ?? null,
          role: u.role as 'LAB_ASSOCIATE' | 'INSTRUCTOR',
          status: u.status,
          labs: db.labs
            .filter((l) => l.labAssociateId === u.id || l.instructorId === u.id)
            .map((l) => ({ id: l.id, name: l.name })),
          version: u.version,
        });
      });
    },

    async previewStockImport(file, key) {
      return idempotent(key, { preview: file.name, size: file.text.length }, () =>
        readStockFile(file),
      );
    },

    async importStock(file, destinationLabId, key) {
      return idempotent(key, { file: file.name, size: file.text.length, destinationLabId }, () => {
        const read = readStockFile(file);
        if (!read.ok) return read;
        if (destinationLabId && !labCanReceive(lab(destinationLabId)))
          return fail('LAB_NOT_ACTIVE', 'This lab can’t receive stock right now.', {
            action: 'Choose an active lab that has a Lab Manager.',
          });
        const parsed = parseCsv(file.text);
        // Re-read every row (the preview only keeps 50) and save all of them in one step.
        const all = readAllRows(parsed);
        const { created, shipmentId } = createStock(all, destinationLabId);
        return ok({ createdItems: created.length, ...(shipmentId ? { shipmentId } : {}) });
      });
    },

    async createItem(input, key) {
      return idempotent(key, input, () => {
        const v = validate(CreateItemRequest, input);
        if ('error' in v) return v.error;
        const { destinationLabId, ...row } = v.data;
        if (
          row.serialOrTag &&
          db.items.some((it) => it.serialOrTag?.toLowerCase() === row.serialOrTag?.toLowerCase())
        ) {
          return fail('DUPLICATE', `Serial or tag number ${row.serialOrTag} is already used.`, {
            fieldErrors: [
              { path: 'serialOrTag', message: 'This serial or tag number is already used.' },
            ],
          });
        }
        if (destinationLabId && !labCanReceive(lab(destinationLabId)))
          return fail('LAB_NOT_ACTIVE', 'This lab can’t receive stock right now.', {
            fieldErrors: [
              {
                path: 'destinationLabId',
                message: 'Choose an active lab that has a Lab Manager.',
              },
            ],
          });
        const { created } = createStock([row], destinationLabId);
        return ok({ ...(created[0] as { item: Item }).item });
      });
    },

    async correctItem(id, input, key) {
      return idempotent(key, { id, input }, () => {
        const it = item(id);
        if (!it) return fail('NOT_FOUND', 'We couldn’t find this item.');
        if (it.version !== input.expectedVersion) return changed(it.version);
        const schema = z.object({
          name: z.string().trim().min(1).max(200).optional(),
          unitCostPaise: z.number().int().min(0).optional(),
          serialOrTag: z.string().trim().max(100).nullable().optional(),
          reason: z.string().trim().max(500).optional(),
        });
        const v = validate(schema, input);
        if ('error' in v) return v.error;
        const changes: string[] = [];
        if (v.data.name !== undefined && v.data.name !== it.name) {
          changes.push(`Name: ${it.name} → ${v.data.name}`);
          it.name = v.data.name;
        }
        if (v.data.unitCostPaise !== undefined && v.data.unitCostPaise !== it.unitCostPaise) {
          changes.push(`Unit cost: ₹${it.unitCostPaise / 100} → ₹${v.data.unitCostPaise / 100}`);
          it.unitCostPaise = v.data.unitCostPaise;
        }
        if (v.data.serialOrTag !== undefined) {
          const next = v.data.serialOrTag ? v.data.serialOrTag : null;
          if (next !== it.serialOrTag) {
            if (
              next &&
              db.items.some(
                (x) => x.id !== id && x.serialOrTag?.toLowerCase() === next.toLowerCase(),
              )
            )
              return fail('DUPLICATE', `Serial or tag number ${next} is already used.`, {
                fieldErrors: [{ path: 'serialOrTag', message: 'Already used.' }],
              });
            changes.push(`Serial or tag: ${it.serialOrTag ?? 'none'} → ${next ?? 'none'}`);
            it.serialOrTag = next;
          }
        }
        if (!changes.length)
          return fail('VALIDATION_FAILED', 'Nothing was changed.', {
            action: 'Change at least one detail, or cancel.',
          });
        it.version += 1;
        const anchor = db.allocations.find((a) => a.itemId === id) as Allocation;
        addHistory(
          anchor,
          {
            type: 'STOCK_CORRECTED',
            actor: cm().id,
            from: anchor.status,
            to: anchor.status,
            fromResp: anchor.responsibleUserId,
            toResp: anchor.responsibleUserId,
            note: [changes.join('; '), v.data.reason].filter(Boolean).join(' — Reason: '),
          },
          nextId(db, 'corr'),
        );
        return ok({ ...it });
      });
    },

    async createShipment(input, key) {
      return idempotent(key, input, () => {
        const v = validate(CreateShipmentRequest, input);
        if ('error' in v) return v.error;
        const target = lab(v.data.toLabId);
        // Which labs can receive is pending Q-27; the mock follows the design proposal (Active with a Lab Associate).
        if (!labCanReceive(target))
          return fail('LAB_NOT_ACTIVE', 'This lab can’t receive stock right now.', {
            action: 'Choose an active lab that has a Lab Manager.',
          });
        const picks: { alloc: Allocation; quantity: number }[] = [];
        for (const line of v.data.lines) {
          const a = db.allocations.find((x) => x.id === line.allocationId);
          if (!a) return fail('NOT_FOUND', 'One of the items no longer exists.');
          if (a.version !== line.expectedVersion || a.status !== 'WITH_CENTRAL_MANAGER')
            return changed(a.version, a.status);
          if (line.quantity > a.quantity)
            return fail(
              'VALIDATION_FAILED',
              `Only ${a.quantity} of ${item(a.itemId)?.name} are available.`,
              {
                fieldErrors: [
                  { path: `lines.${line.allocationId}`, message: `Only ${a.quantity} available.` },
                ],
              },
            );
          picks.push({ alloc: a, quantity: line.quantity });
        }
        return ok({ ...ship(picks, (target as Lab).id, nextId(db, 'corr')) });
      });
    },

    async receiveShipment(id, input, key) {
      return idempotent(key, { id, input }, () => {
        const v = validate(ReceiveShipmentRequest, input);
        if ('error' in v) return v.error;
        const s = db.shipments.find((x) => x.id === id);
        if (!s) return fail('NOT_FOUND', 'We couldn’t find this shipment.');
        if (s.kind !== 'LAB_HANDBACK')
          return fail('FORBIDDEN', 'The receiving Lab Manager accepts this shipment.');
        if (s.version !== v.data.expectedVersion) return changed(s.version);
        const manager = cm();
        const fieldErrors: { path: string; message: string }[] = [];
        for (const r of v.data.lines) {
          const line = s.lines.find((l) => l.id === r.shipmentLineId);
          if (!line) return fail('NOT_FOUND', 'One of the lines is not part of this shipment.');
          if (line.receivedAt) return changed(s.version);
          if (r.quantityAccepted + r.quantityFlagged !== line.quantitySent)
            fieldErrors.push({
              path: r.shipmentLineId,
              message: `Accepted plus flagged must equal what was sent (${line.quantitySent}).`,
            });
        }
        if (fieldErrors.length)
          return fail('VALIDATION_FAILED', 'Accepted plus flagged must equal what was sent.', {
            fieldErrors,
          });
        const correlationId = nextId(db, 'corr');
        let accepted = 0;
        let flagged = 0;
        for (const r of v.data.lines) {
          const line = s.lines.find((l) => l.id === r.shipmentLineId) as (typeof s.lines)[number];
          const alloc = db.allocations.find((a) => a.id === line.allocationId) as Allocation;
          const sender = alloc.responsibleUserId;
          if (r.quantityFlagged > 0) {
            const part = split(alloc, r.quantityFlagged);
            touch(part, { status: 'FLAGGED', shipmentId: null });
            const h = addHistory(
              part,
              {
                type: 'FLAGGED',
                actor: manager.id,
                from: 'IN_TRANSIT',
                to: 'FLAGGED',
                fromResp: sender,
                toResp: sender,
                fromLab: s.fromLabId,
                note: `${r.flagReason === 'MISSING' ? 'Missing' : 'Damaged'}: ${r.flagNote}`,
                photoId: r.flagPhotoId ?? null,
                shipmentId: s.id,
              },
              correlationId,
            );
            db.problems.push({
              id: nextId(db, 'prob'),
              source: 'FLAGGED_ON_RECEIPT',
              labId: s.fromLabId,
              itemId: part.itemId,
              allocationId: part.id,
              quantity: r.quantityFlagged,
              reportedById: manager.id,
              reportedAt: h.occurredAt,
              note: r.flagNote ?? null,
              photoId: r.flagPhotoId ?? null,
              historyLineId: h.id,
            });
            flagged += r.quantityFlagged;
          }
          if (r.quantityAccepted > 0) {
            const part = split(alloc, r.quantityAccepted);
            touch(part, {
              status: 'WITH_CENTRAL_MANAGER',
              responsibleUserId: manager.id,
              labId: null,
              destinationLabId: null,
              shipmentId: null,
            });
            addHistory(
              part,
              {
                type: 'ACCEPTED',
                actor: manager.id,
                from: 'IN_TRANSIT',
                to: 'WITH_CENTRAL_MANAGER',
                fromResp: sender,
                toResp: manager.id,
                fromLab: s.fromLabId,
                shipmentId: s.id,
              },
              correlationId,
            );
            accepted += r.quantityAccepted;
          }
          Object.assign(line, {
            quantityAccepted: r.quantityAccepted,
            quantityFlagged: r.quantityFlagged,
            receivedById: manager.id,
            receivedAt: now(),
            flagReason: r.quantityFlagged ? (r.flagReason ?? null) : null,
            flagNote: r.quantityFlagged ? (r.flagNote ?? null) : null,
            flagPhotoId: r.flagPhotoId ?? null,
          });
        }
        s.version += 1;
        const completed = s.lines.every((l) => l.receivedAt);
        if (completed) {
          s.state = 'COMPLETED';
          s.completedAt = now();
        }
        const from = lab(s.fromLabId);
        if (
          from &&
          from.lifecycle === 'CLOSING' &&
          unitsAt(from.id) === 0 &&
          !db.allocations.some((a) => a.destinationLabId === from.id)
        ) {
          // FR-03: the CM's acceptance of the last item deactivates the lab. Flagged items stay with the lab (Q-16), so they block.
          from.lifecycle = 'DEACTIVATED';
          from.deactivatedAt = now();
          from.version += 1;
        }
        return ok({
          shipmentId: s.id,
          accepted,
          flagged,
          shipmentCompleted: completed,
          lab: from ? { id: from.id, name: from.name, lifecycle: from.lifecycle } : null,
        });
      });
    },

    async declineTransferRequest(id, input, key) {
      return idempotent(key, { id, input }, () => {
        const v = validate(DeclineTransferRequestRequest, input);
        if ('error' in v) return v.error;
        const r = db.transferRequests.find((x) => x.id === id);
        if (!r) return fail('NOT_FOUND', 'We couldn’t find this request.');
        if (r.version !== v.data.expectedVersion || r.state !== 'WAITING')
          return changed(r.version);
        Object.assign(r, {
          state: 'DECLINED',
          decisionNote: v.data.note,
          decidedById: cm().id,
          decidedAt: now(),
          version: r.version + 1,
        });
        return ok(transferRequestView(r));
      });
    },

    async startTransfer(input, key) {
      return idempotent(key, input, () => {
        const v = validate(StartTransferRequest, input);
        if ('error' in v) return v.error;
        const from = lab(v.data.fromLabId);
        const to = lab(v.data.toLabId);
        if (!from || !to) return fail('NOT_FOUND', 'We couldn’t find one of the labs.');
        if (from.lifecycle !== 'ACTIVE' || !from.labAssociateId)
          return fail('LAB_NOT_ACTIVE', `${from.name} can't send a transfer right now.`, {
            action: 'Choose an active lab with a Lab Manager as the supplying lab.',
          });
        if (!labCanReceive(to))
          return fail('LAB_NOT_ACTIVE', `${to.name} can't receive stock right now.`, {
            action: 'Choose an active lab that has a Lab Manager.',
          });
        const request = v.data.transferRequestId
          ? db.transferRequests.find((r) => r.id === v.data.transferRequestId)
          : undefined;
        if (v.data.transferRequestId && (!request || request.state !== 'WAITING'))
          return fail('ITEM_CHANGED', 'This request has already been decided.', {
            action: 'Reload to see the latest version.',
          });
        const picks: { alloc: Allocation; quantity: number }[] = [];
        for (const line of v.data.lines) {
          const a = db.allocations.find((x) => x.id === line.allocationId);
          if (!a || a.labId !== from.id)
            return fail('NOT_FOUND', 'One of the items is not in the supplying lab.');
          if (a.version !== line.expectedVersion) return changed(a.version, a.status);
          if (a.status !== 'IN_LAB')
            return fail(
              'ITEM_WITH_STUDENT',
              'Only items that are In lab can be moved. Items with students or reserved can’t be moved.',
            );
          if (line.quantity > a.quantity)
            return fail(
              'VALIDATION_FAILED',
              `Only ${a.quantity} of ${item(a.itemId)?.name} are in the lab.`,
            );
          picks.push({ alloc: a, quantity: line.quantity });
        }
        const correlationId = nextId(db, 'corr');
        const shipment: Shipment = {
          id: nextId(db, 'ship'),
          kind: 'LAB_TO_LAB',
          state: 'RESERVED',
          fromLabId: from.id,
          toLabId: to.id,
          createdById: cm().id,
          senderId: from.labAssociateId,
          transferRequestId: request?.id ?? null,
          createdAt: now(),
          shippedAt: null,
          completedAt: null,
          version: 1,
          lines: [],
        };
        for (const p of picks) {
          const moved = split(p.alloc, p.quantity);
          touch(moved, {
            status: 'RESERVED_FOR_TRANSFER',
            destinationLabId: to.id,
            shipmentId: shipment.id,
          });
          shipment.lines.push({
            id: nextId(db, 'line'),
            shipmentId: shipment.id,
            itemId: moved.itemId,
            allocationId: moved.id,
            quantitySent: p.quantity,
            quantityAccepted: 0,
            quantityFlagged: 0,
            receivedById: null,
            receivedAt: null,
            flagReason: null,
            flagNote: null,
            flagPhotoId: null,
          });
          addHistory(
            moved,
            {
              type: 'TRANSFER_STARTED',
              actor: cm().id,
              from: 'IN_LAB',
              to: 'RESERVED_FOR_TRANSFER',
              fromResp: moved.responsibleUserId,
              toResp: moved.responsibleUserId,
              fromLab: from.id,
              toLab: to.id,
              shipmentId: shipment.id,
            },
            correlationId,
          );
        }
        db.shipments.push(shipment);
        if (request)
          Object.assign(request, {
            state: 'ACTIONED',
            decidedById: cm().id,
            decidedAt: now(),
            resultingShipmentId: shipment.id,
            version: request.version + 1,
          });
        db.alerts.push({
          id: nextId(db, 'alert'),
          recipientId: from.labAssociateId,
          type: 'TRANSFER_STARTED',
          subjectType: 'shipment',
          subjectId: shipment.id,
          createdAt: now(),
          message: `Pack and ship items to ${to.name}.`,
          labId: from.id,
          href: '',
        });
        return ok({ ...shipment });
      });
    },

    async updateChecklist(input, key) {
      return idempotent(key, input, () => {
        const v = validate(UpdateChecklistRequest, input);
        if ('error' in v) return v.error;
        if (!v.data.items.length) {
          // Whether an empty checklist is allowed is pending Q-33; the mock refuses it.
          return fail('VALIDATION_FAILED', 'The checklist needs at least one item.', {
            action: 'Add an item before saving.',
          });
        }
        const effectiveFrom = addDays(today(), 1);
        db.checklists = db.checklists.filter((c) => c.effectiveFrom !== effectiveFrom);
        const version = {
          id: nextId(db, 'check'),
          effectiveFrom,
          items: v.data.items.map((it, i) => ({
            id: it.id ?? nextId(db, 'citem'),
            label: it.label,
            position: i + 1,
          })),
          createdById: cm().id,
          createdAt: now(),
        };
        db.checklists.push(version);
        return ok(version);
      });
    },

    async uploadPhoto(file, step, key) {
      return idempotent(key, { file, step }, () => {
        if (!(PHOTO_CONTENT_TYPES as readonly string[]).includes(file.type))
          return fail('UNSUPPORTED_MEDIA_TYPE', 'This file is not a photo the portal can use.', {
            action: 'Choose a JPEG, PNG or WebP image.',
          });
        if (file.size > 10 * 1024 * 1024)
          return fail('PAYLOAD_TOO_LARGE', 'This photo is larger than 10 MB.', {
            action: 'Choose a smaller image.',
          });
        const id = nextId(db, 'photo');
        db.photos.push({
          id,
          storageKey: `mock/photos/${id}`,
          sha256: '0'.repeat(64),
          contentType: file.type as (typeof PHOTO_CONTENT_TYPES)[number],
          sizeBytes: file.size,
          step,
          uploadedById: cm().id,
          createdAt: now(),
        });
        return ok({ photoId: id });
      });
    },
  };

  function readAllRows(table: string[][]): ImportRow[] {
    const header = (table[0] ?? []).map((h) => h.trim());
    const norm = header.map((h) => h.toLowerCase().replace(/[^a-z]/g, ''));
    const col = (...names: string[]) => norm.findIndex((h) => names.includes(h));
    const c = {
      name: col('name', 'itemname'),
      qty: col('quantity', 'qty'),
      cost: col('unitcost', 'unitcostrupees', 'cost'),
      serial: col('serialortagnumber', 'serial', 'serialnumber', 'tag', 'tagnumber', 'serialortag'),
    };
    return table.slice(1).map((cells) => {
      const get = (i: number) => (i >= 0 ? (cells[i] ?? '').trim() : '');
      const extra: Record<string, string> = {};
      header.forEach((h, i) => {
        if (![c.name, c.qty, c.cost, c.serial].includes(i) && h && get(i)) extra[h] = get(i);
      });
      const serial = get(c.serial);
      return {
        name: get(c.name),
        quantity: Number(get(c.qty)),
        unitCostPaise: Math.round(Number(get(c.cost).replace(/[₹,\s]/g, '')) * 100),
        ...(serial ? { serialOrTag: serial } : {}),
        ...(Object.keys(extra).length ? { extra } : {}),
      };
    });
  }
}
