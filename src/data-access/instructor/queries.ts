import 'server-only';
import { and, asc, eq, inArray, or } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { HistoryLineView, InventoryStatus, RequestStatus, UUID } from '@/contracts';
import { groupRequests } from '@/client/request-flow';
import { INVENTORY_STATUSES } from '@/contracts';
import { allocations, historyLines, items, labs, users } from '@/server/db/schema';
import { itemsRepository, labsRepository } from '@/server/repositories';
import { borrowingRepository } from '@/server/repositories/borrowing/borrowing';
import { listHistory } from '@/server/repositories/read/stock-and-history';
import { monitoringService } from '@/server/services/overview/monitoring-service';
import { iso, isoRequired } from '@/server/services/shared/mappers';
import { lineView } from '@/server/services/stock/stock-service';
import { requireInstructor } from '@/data-access/instructor-server';
import type {
  InstructorHomeData,
  InstructorItemDetailView,
  InstructorNavCounts,
  InstructorRequestDetail,
  InstructorRequestsPageData,
  InstructorRequestSummary,
  InstructorStockAllocationView,
  InstructorStockGroupView,
  InstructorStockPageData,
  InstructorStudentDetailData,
  InstructorStudentRecordsPageData,
  InstructorStudentRequestRecord,
  InstructorStudentSummary,
} from '@/data-access/instructor/views';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const photoUrl = (id: string) => `/api/v1/photos/${id}`;

function withPhotoUrl(line: HistoryLineView): HistoryLineView {
  return line.photoId ? { ...line, photoUrl: photoUrl(line.photoId) } : line;
}

/** Resolves an optional campus filter, ignoring anything outside the Instructor's assigned labs. */
function resolveLabScope(assignedLabIds: string[], requestedLabId?: string | null): string[] {
  if (requestedLabId && assignedLabIds.includes(requestedLabId)) return [requestedLabId];
  return assignedLabIds;
}

async function fetchRequestsForLabs(
  db: Awaited<ReturnType<typeof requireInstructor>>['deps']['db'],
  labIds: string[],
  statuses?: RequestStatus[],
): Promise<InstructorRequestSummary[]> {
  if (!labIds.length) return [];
  const perLab = await Promise.all(
    labIds.map((labId) => borrowingRepository.listRequests(db, { labId, statuses })),
  );
  const rows = perLab.flat();
  if (!rows.length) return [];

  const reqIds = rows.map((r) => r.request.id);
  const allocs = await borrowingRepository.allocationsForRequests(db, reqIds);
  const allocsByReq = new Map<string, Partial<Record<InventoryStatus, number>>>();
  for (const a of allocs) {
    if (!a.studentRequestId) continue;
    const bag = allocsByReq.get(a.studentRequestId) ?? {};
    bag[a.status] = (bag[a.status] ?? 0) + a.quantity;
    allocsByReq.set(a.studentRequestId, bag);
  }

  // Unique (labId, itemId) pairs to display current advisory In lab availability.
  const pairKeys = new Map<string, { labId: string; itemId: string }>();
  for (const r of rows) {
    pairKeys.set(`${r.request.labId}:${r.request.itemId}`, {
      labId: r.request.labId,
      itemId: r.request.itemId,
    });
  }
  const availEntries = await Promise.all(
    [...pairKeys.entries()].map(
      async ([k, pair]) =>
        [k, await borrowingRepository.inLabUnits(db, pair.labId, pair.itemId)] as const,
    ),
  );
  const availMap = new Map(availEntries);

  return rows
    .map<InstructorRequestSummary>((r) => ({
      id: r.request.id,
      version: r.request.version,
      status: r.request.status,
      lab: { id: r.request.labId, name: r.labName },
      student: {
        id: r.request.studentId,
        name: r.studentName,
        studentNumber: r.studentNumber ?? null,
      },
      item: {
        id: r.request.itemId,
        name: r.itemName,
        serialOrTag: r.serialOrTag ?? null,
        imageUrl: r.imageUrl ?? null,
      },
      quantity: r.request.quantity,
      availableInLab: availMap.get(`${r.request.labId}:${r.request.itemId}`) ?? 0,
      reason: r.request.reason,
      decisionNote: r.request.decisionNote ?? null,
      instructor: r.request.instructorId
        ? { id: r.request.instructorId, name: r.instructorName ?? 'Instructor' }
        : null,
      requestedAt: isoRequired(r.request.createdAt),
      decidedAt: iso(r.request.decidedAt),
      units: allocsByReq.get(r.request.id) ?? {},
    }))
    .sort((a, b) => {
      // Waiting oldest first so urgent approvals rise to top; decided newest first.
      if (a.status === 'WAITING' && b.status !== 'WAITING') return -1;
      if (a.status !== 'WAITING' && b.status === 'WAITING') return 1;
      if (a.status === 'WAITING' && b.status === 'WAITING') {
        return a.requestedAt.localeCompare(b.requestedAt);
      }
      return (b.decidedAt ?? b.requestedAt).localeCompare(a.decidedAt ?? a.requestedAt);
    });
}

/** Parts one student asked for together count as one request, as on the Instructor's board. */
export const groupPendingRequests = (requests: InstructorRequestSummary[]) =>
  groupRequests(requests, (r) => `${r.student.id}:${r.lab.id}`);

export async function getInstructorNavCounts(): Promise<InstructorNavCounts> {
  const { deps, assignedLabIds } = await requireInstructor();
  const pending = await fetchRequestsForLabs(deps.db, assignedLabIds, ['WAITING']);
  return { pendingRequests: groupPendingRequests(pending).length };
}

export async function getInstructorHome(labId?: string): Promise<InstructorHomeData> {
  const { user, deps, assignedLabs, assignedLabIds } = await requireInstructor();
  const allPending = await fetchRequestsForLabs(deps.db, assignedLabIds, ['WAITING']);
  const selectedLabId = labId && assignedLabIds.includes(labId) ? labId : null;
  const filtered = selectedLabId
    ? allPending.filter((r) => r.lab.id === selectedLabId)
    : allPending;
  return {
    instructor: { id: user.id, name: user.name, email: user.email },
    assignedLabs,
    selectedLabId,
    pendingCount: filtered.length,
    totalPendingAcrossLabs: allPending.length,
    pendingRequests: filtered,
  };
}

export async function listInstructorRequests(filter: {
  labId?: string;
  status?: string;
  q?: string;
}): Promise<InstructorRequestsPageData> {
  const { deps, assignedLabs, assignedLabIds } = await requireInstructor();
  const scopedIds = resolveLabScope(assignedLabIds, filter.labId);
  const all = await fetchRequestsForLabs(deps.db, scopedIds);

  const countsByStatus = {
    WAITING: 0,
    APPROVED: 0,
    REJECTED: 0,
    OTHER: 0,
  };
  for (const r of all) {
    if (r.status === 'WAITING') countsByStatus.WAITING += 1;
    else if (r.status === 'APPROVED') countsByStatus.APPROVED += 1;
    else if (r.status === 'REJECTED') countsByStatus.REJECTED += 1;
    else countsByStatus.OTHER += 1;
  }

  let requests = all;
  const st = (filter.status ?? 'WAITING').toUpperCase();
  if (
    st === 'WAITING' ||
    st === 'APPROVED' ||
    st === 'REJECTED' ||
    st === 'HANDED_OVER' ||
    st === 'CLOSED' ||
    st === 'CANCELLED'
  ) {
    requests = requests.filter((r) => r.status === st);
  } else if (st === 'HISTORY') {
    requests = requests.filter((r) => r.status !== 'WAITING');
  }
  const needle = filter.q?.trim().toLowerCase();
  if (needle) {
    requests = requests.filter(
      (r) =>
        r.student.name.toLowerCase().includes(needle) ||
        (r.student.studentNumber ?? '').toLowerCase().includes(needle) ||
        r.item.name.toLowerCase().includes(needle) ||
        (r.item.serialOrTag ?? '').toLowerCase().includes(needle) ||
        r.reason.toLowerCase().includes(needle),
    );
  }

  return { assignedLabs, requests, countsByStatus };
}

export async function getInstructorRequestDetail(
  requestId: string,
): Promise<InstructorRequestDetail | null> {
  if (!UUID_RE.test(requestId)) return null;
  const { deps, assignedLabIds } = await requireInstructor();
  const [row] = await borrowingRepository.listRequests(deps.db, { id: requestId });
  if (!row || !assignedLabIds.includes(row.request.labId)) return null;

  const [allocs, hPhotos, times, availableInLab, rawHistory] = await Promise.all([
    borrowingRepository.allocationsForRequests(deps.db, [requestId]),
    borrowingRepository.handoverPhotosFor(deps.db, [requestId]),
    borrowingRepository.eventTimes(deps.db, [requestId]),
    borrowingRepository.inLabUnits(deps.db, row.request.labId, row.request.itemId),
    listHistory(deps.db, { itemId: row.request.itemId }, 500),
  ]);

  const units: Partial<Record<InventoryStatus, number>> = {};
  for (const a of allocs) units[a.status] = (units[a.status] ?? 0) + a.quantity;

  const handoverPhotos: InstructorRequestDetail['handoverPhotos'] = {};
  for (const p of hPhotos) {
    handoverPhotos[p.position] = { photoId: p.photoId, url: photoUrl(p.photoId) };
  }
  const legacyId = hPhotos.length
    ? null
    : (times.find((t) => t.eventType === 'HANDED_OVER')?.photoId ?? null);

  const openStatuses: InventoryStatus[] = [
    'RESERVED_FOR_STUDENT',
    'HANDED_OVER',
    'WITH_STUDENT',
    'RETURNED',
  ];
  const activeAlloc = allocs.find((a) => openStatuses.includes(a.status));
  const holder = activeAlloc
    ? await borrowingRepository.findUser(deps.db, activeAlloc.responsibleUserId)
    : null;

  const history = rawHistory
    .filter((h) => h.studentRequestId === requestId)
    .map((h) => withPhotoUrl(lineView(h)));

  return {
    id: row.request.id,
    version: row.request.version,
    status: row.request.status,
    lab: { id: row.request.labId, name: row.labName },
    student: {
      id: row.request.studentId,
      name: row.studentName,
      studentNumber: row.studentNumber ?? null,
    },
    item: {
      id: row.request.itemId,
      name: row.itemName,
      serialOrTag: row.serialOrTag ?? null,
    },
    quantity: row.request.quantity,
    availableInLab,
    reason: row.request.reason,
    decisionNote: row.request.decisionNote ?? null,
    instructor: row.request.instructorId
      ? { id: row.request.instructorId, name: row.instructorName ?? 'Instructor' }
      : null,
    requestedAt: isoRequired(row.request.createdAt),
    decidedAt: iso(row.request.decidedAt),
    units,
    handoverPhotos,
    legacyHandoverPhoto: legacyId ? { photoId: legacyId, url: photoUrl(legacyId) } : null,
    history,
    responsible: holder ? { id: holder.id, name: holder.name } : null,
  };
}

export async function listInstructorStock(filter: {
  labId?: string;
  q?: string;
  status?: string;
  page?: number;
  pageSize?: number;
}): Promise<InstructorStockPageData> {
  const { deps, assignedLabs, assignedLabIds } = await requireInstructor();
  const scopedIds = resolveLabScope(assignedLabIds, filter.labId);
  const labNameById = new Map(assignedLabs.map((l) => [l.id, l.name]));

  const responsible = alias(users, 'resp');
  const student = alias(users, 'stud');
  const srcLab = alias(labs, 'src_lab');
  const dstLab = alias(labs, 'dst_lab');

  const rows = await deps.db
    .select({
      allocationId: allocations.id,
      itemId: items.id,
      itemName: items.name,
      unitCostPaise: items.unitCostPaise,
      serialOrTag: items.serialOrTag,
      imageUrl: items.imageUrl,
      quantity: allocations.quantity,
      status: allocations.status,
      labId: allocations.labId,
      destinationLabId: allocations.destinationLabId,
      srcLabName: srcLab.name,
      dstLabName: dstLab.name,
      responsibleId: responsible.id,
      responsibleName: responsible.name,
      responsibleRole: responsible.role,
      studentId: student.id,
      studentName: student.name,
    })
    .from(allocations)
    .innerJoin(items, eq(items.id, allocations.itemId))
    .innerJoin(responsible, eq(responsible.id, allocations.responsibleUserId))
    .leftJoin(student, eq(student.id, allocations.studentId))
    .leftJoin(srcLab, eq(srcLab.id, allocations.labId))
    .leftJoin(dstLab, eq(dstLab.id, allocations.destinationLabId))
    .where(
      or(inArray(allocations.labId, scopedIds), inArray(allocations.destinationLabId, scopedIds)),
    )
    .orderBy(asc(items.name), asc(allocations.id));

  const validStatus =
    filter.status &&
    filter.status !== 'WITH_CENTRAL_MANAGER' &&
    (INVENTORY_STATUSES as readonly string[]).includes(filter.status)
      ? (filter.status as InventoryStatus)
      : undefined;
  const needle = filter.q?.trim().toLowerCase() ?? '';
  const filtered = Boolean(
    needle || validStatus || (filter.labId && assignedLabIds.includes(filter.labId)),
  );

  const byKey = new Map<
    string,
    {
      name: string;
      serialized: boolean;
      imageUrl: string | null;
      itemId: UUID | null;
      all: InstructorStockAllocationView[];
      matching: InstructorStockAllocationView[];
    }
  >();

  for (const r of rows) {
    if (r.status === 'WITH_CENTRAL_MANAGER') continue;
    const primaryLabId =
      r.labId && scopedIds.includes(r.labId)
        ? r.labId
        : r.destinationLabId && scopedIds.includes(r.destinationLabId)
          ? r.destinationLabId
          : null;
    if (!primaryLabId) continue;

    const coming = r.destinationLabId === primaryLabId && r.labId !== primaryLabId;
    let movement: InstructorStockAllocationView['movement'] = null;
    if (coming) movement = { direction: 'FROM', place: r.srcLabName ?? 'Central Store' };
    else if (r.status === 'IN_TRANSIT' || r.status === 'RESERVED_FOR_TRANSFER') {
      movement = { direction: 'TO', place: r.dstLabName ?? 'Central Store' };
    }

    const view: InstructorStockAllocationView = {
      allocationId: r.allocationId,
      itemId: r.itemId,
      serialOrTag: r.serialOrTag,
      quantity: r.quantity,
      status: r.status,
      lab: {
        id: primaryLabId,
        name: labNameById.get(primaryLabId) ?? r.srcLabName ?? r.dstLabName ?? 'Campus',
      },
      movement,
      responsible: { id: r.responsibleId, name: r.responsibleName, role: r.responsibleRole },
      student: r.studentId && r.studentName ? { id: r.studentId, name: r.studentName } : null,
    };

    const serialized = r.serialOrTag !== null;
    const key = serialized
      ? `serial:${r.itemName.trim().replace(/\s+/g, ' ').toLowerCase()}|${r.unitCostPaise}`
      : `item:${r.itemId}`;

    const matchesQuery =
      !needle ||
      r.itemName.toLowerCase().includes(needle) ||
      (r.serialOrTag ?? '').toLowerCase().includes(needle);
    const matchesStatus = !validStatus || r.status === validStatus;
    const matches = matchesQuery && matchesStatus;

    let entry = byKey.get(key);
    if (!entry) {
      entry = {
        name: r.itemName,
        serialized,
        imageUrl: r.imageUrl ?? null,
        itemId: serialized ? null : r.itemId,
        all: [],
        matching: [],
      };
      byKey.set(key, entry);
    }
    entry.all.push(view);
    if (matches) entry.matching.push(view);
  }

  const statusOrder = (s: InventoryStatus) => INVENTORY_STATUSES.indexOf(s);
  const groups: InstructorStockGroupView[] = [];
  for (const [key, entry] of byKey.entries()) {
    if (!entry.matching.length) continue;
    const sortedAllocs = entry.matching.sort(
      (a, b) =>
        a.lab.name.localeCompare(b.lab.name) ||
        statusOrder(a.status) - statusOrder(b.status) ||
        (a.serialOrTag ?? '').localeCompare(b.serialOrTag ?? ''),
    );
    const labNames = [...new Set(entry.all.map((a) => a.lab.name))].sort();
    groups.push({
      key,
      name: entry.name,
      serialized: entry.serialized,
      imageUrl: entry.imageUrl,
      itemId: entry.itemId,
      totalQuantity: entry.all.reduce((s, a) => s + a.quantity, 0),
      availableQuantity: entry.all
        .filter((a) => a.status === 'IN_LAB')
        .reduce((s, a) => s + a.quantity, 0),
      matchingQuantity: entry.matching.reduce((s, a) => s + a.quantity, 0),
      allocationCount: entry.all.length,
      labNames,
      allocations: sortedAllocs,
    });
  }
  groups.sort((a, b) => a.name.localeCompare(b.name));

  const pageSize = Math.min(100, Math.max(1, filter.pageSize ?? 25));
  const total = groups.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(totalPages, Math.max(1, filter.page ?? 1));
  const slice = groups.slice((page - 1) * pageSize, page * pageSize);

  return {
    assignedLabs,
    data: slice,
    page: { page, pageSize, total, totalPages },
    filtered,
  };
}

export async function getInstructorItemDetail(
  itemId: string,
): Promise<InstructorItemDetailView | null> {
  if (!UUID_RE.test(itemId)) return null;
  const { deps, assignedLabs, assignedLabIds } = await requireInstructor();
  const item = await itemsRepository.findById(deps.db, itemId);
  if (!item) return null;

  const responsible = alias(users, 'resp');
  const student = alias(users, 'stud');
  const srcLab = alias(labs, 'src_lab');
  const dstLab = alias(labs, 'dst_lab');

  const rows = await deps.db
    .select({
      allocationId: allocations.id,
      itemId: allocations.itemId,
      quantity: allocations.quantity,
      status: allocations.status,
      labId: allocations.labId,
      destinationLabId: allocations.destinationLabId,
      srcLabName: srcLab.name,
      dstLabName: dstLab.name,
      responsibleId: responsible.id,
      responsibleName: responsible.name,
      responsibleRole: responsible.role,
      studentId: student.id,
      studentName: student.name,
    })
    .from(allocations)
    .innerJoin(responsible, eq(responsible.id, allocations.responsibleUserId))
    .leftJoin(student, eq(student.id, allocations.studentId))
    .leftJoin(srcLab, eq(srcLab.id, allocations.labId))
    .leftJoin(dstLab, eq(dstLab.id, allocations.destinationLabId))
    .where(
      and(
        eq(allocations.itemId, itemId),
        or(
          inArray(allocations.labId, assignedLabIds),
          inArray(allocations.destinationLabId, assignedLabIds),
        ),
      ),
    );

  if (!rows.length) return null;

  const labNameById = new Map(assignedLabs.map((l) => [l.id, l.name]));
  const allocViews: InstructorStockAllocationView[] = rows
    .filter((r) => r.status !== 'WITH_CENTRAL_MANAGER')
    .map((r) => {
      const primaryLabId =
        r.labId && assignedLabIds.includes(r.labId) ? r.labId : (r.destinationLabId as string);
      const coming = r.destinationLabId === primaryLabId && r.labId !== primaryLabId;
      let movement: InstructorStockAllocationView['movement'] = null;
      if (coming) movement = { direction: 'FROM', place: r.srcLabName ?? 'Central Store' };
      else if (r.status === 'IN_TRANSIT' || r.status === 'RESERVED_FOR_TRANSFER') {
        movement = { direction: 'TO', place: r.dstLabName ?? 'Central Store' };
      }
      return {
        allocationId: r.allocationId,
        itemId: r.itemId,
        serialOrTag: item.serialOrTag,
        quantity: r.quantity,
        status: r.status,
        lab: {
          id: primaryLabId,
          name: labNameById.get(primaryLabId) ?? r.srcLabName ?? r.dstLabName ?? 'Campus',
        },
        movement,
        responsible: { id: r.responsibleId, name: r.responsibleName, role: r.responsibleRole },
        student: r.studentId && r.studentName ? { id: r.studentId, name: r.studentName } : null,
      };
    });

  // Only history lines touching assigned labs (matches stockService visibleHistory rule).
  const rawHistory = await listHistory(deps.db, { itemId }, 500);
  const scopedHistory = rawHistory
    .filter(
      (l) =>
        (l.fromLabId && assignedLabIds.includes(l.fromLabId)) ||
        (l.toLabId && assignedLabIds.includes(l.toLabId)),
    )
    .map((l) => withPhotoUrl(lineView(l)));

  const allLabs = await labsRepository.list(deps.db);
  const labNames = Object.fromEntries(allLabs.map((l) => [l.id, l.name]));

  return {
    item: {
      id: item.id,
      name: item.name,
      serialOrTag: item.serialOrTag,
      imageUrl: item.imageUrl ?? null,
      unitCostPaise: item.unitCostPaise,
      createdAt: isoRequired(item.createdAt),
      extra: (item.extra ?? {}) as Record<string, string>,
    },
    allocations: allocViews,
    totalQuantityInScope: allocViews.reduce((s, a) => s + a.quantity, 0),
    availableQuantityInScope: allocViews
      .filter((a) => a.status === 'IN_LAB')
      .reduce((s, a) => s + a.quantity, 0),
    history: scopedHistory,
    labNames,
  };
}

export async function listInstructorStudents(filter: {
  labId?: string;
  q?: string;
}): Promise<InstructorStudentRecordsPageData> {
  const { deps, assignedLabs, assignedLabIds } = await requireInstructor();
  const scopedIds = resolveLabScope(assignedLabIds, filter.labId);
  const allLabRows = await labsRepository.list(deps.db);
  const scopedLabRows = allLabRows.filter((l) => scopedIds.includes(l.id));
  const labByCollegeKey = new Map(
    scopedLabRows
      .filter((l) => l.collegeKey)
      .map((l) => [l.collegeKey!.toLowerCase(), { id: l.id, name: l.name }]),
  );

  const studentRows = await deps.db
    .select()
    .from(users)
    .where(eq(users.role, 'STUDENT'))
    .orderBy(asc(users.name));

  const scopedStudents = studentRows.filter(
    (s) => s.collegeId && labByCollegeKey.has(s.collegeId.toLowerCase()),
  );
  if (!scopedStudents.length) return { assignedLabs, students: [] };

  const studentIds = scopedStudents.map((s) => s.id);
  const [allocRows, waitingReqs] = await Promise.all([
    deps.db
      .select({
        studentId: allocations.studentId,
        status: allocations.status,
        quantity: allocations.quantity,
      })
      .from(allocations)
      .where(inArray(allocations.studentId, studentIds)),
    fetchRequestsForLabs(deps.db, scopedIds, ['WAITING']),
  ]);

  const held = new Map<string, number>();
  const awaiting = new Map<string, number>();
  const returning = new Map<string, number>();
  for (const a of allocRows) {
    if (!a.studentId) continue;
    if (a.status === 'WITH_STUDENT')
      held.set(a.studentId, (held.get(a.studentId) ?? 0) + a.quantity);
    else if (a.status === 'HANDED_OVER')
      awaiting.set(a.studentId, (awaiting.get(a.studentId) ?? 0) + a.quantity);
    else if (a.status === 'RETURNED')
      returning.set(a.studentId, (returning.get(a.studentId) ?? 0) + a.quantity);
  }
  const pendingCount = new Map<string, number>();
  for (const r of waitingReqs) {
    pendingCount.set(r.student.id, (pendingCount.get(r.student.id) ?? 0) + 1);
  }

  const needle = filter.q?.trim().toLowerCase() ?? '';
  const summaries: InstructorStudentSummary[] = scopedStudents
    .map((s) => ({
      id: s.id,
      name: s.name,
      studentNumber: s.niatId ?? s.studentId ?? null,
      collegeName: s.collegeName ?? null,
      lab: labByCollegeKey.get(s.collegeId!.toLowerCase())!,
      currentlyHeldUnits: held.get(s.id) ?? 0,
      awaitingAcceptanceUnits: awaiting.get(s.id) ?? 0,
      returningUnits: returning.get(s.id) ?? 0,
      pendingRequestCount: pendingCount.get(s.id) ?? 0,
    }))
    .filter((s) => {
      if (!needle) return true;
      return (
        s.name.toLowerCase().includes(needle) ||
        (s.studentNumber ?? '').toLowerCase().includes(needle) ||
        s.lab.name.toLowerCase().includes(needle)
      );
    })
    .sort(
      (a, b) =>
        b.currentlyHeldUnits +
          b.returningUnits +
          b.awaitingAcceptanceUnits -
          (a.currentlyHeldUnits + a.returningUnits + a.awaitingAcceptanceUnits) ||
        b.pendingRequestCount - a.pendingRequestCount ||
        a.name.localeCompare(b.name),
    );

  return { assignedLabs, students: summaries };
}

export async function getInstructorStudentLog(
  studentId: string,
): Promise<InstructorStudentDetailData | null> {
  if (!UUID_RE.test(studentId)) return null;
  const { deps, ctx, assignedLabIds } = await requireInstructor();
  const log = await monitoringService.studentLog(deps, ctx, studentId);
  if (!log) return null;
  if (!log.student.lab || !assignedLabIds.includes(log.student.lab.id)) return null;

  const reqRows = await borrowingRepository.listRequests(deps.db, {
    studentId,
    labId: log.student.lab.id,
  });
  const reqIds = reqRows.map((r) => r.request.id);
  const [hPhotos, times, probRows, allLabs] = await Promise.all([
    borrowingRepository.handoverPhotosFor(deps.db, reqIds),
    borrowingRepository.eventTimes(deps.db, reqIds),
    borrowingRepository.returnProblemsFor(deps.db, reqIds),
    labsRepository.list(deps.db),
  ]);

  const photosByReq = new Map<string, InstructorStudentRequestRecord['handoverPhotos']>();
  for (const p of hPhotos) {
    const bag = photosByReq.get(p.studentRequestId) ?? {};
    bag[p.position] = { photoId: p.photoId, url: photoUrl(p.photoId) };
    photosByReq.set(p.studentRequestId, bag);
  }
  const timeOf = (reqId: string, eventType: (typeof historyLines.$inferSelect)['eventType']) =>
    times.find((t) => t.requestId === reqId && t.eventType === eventType);

  const requests: InstructorStudentRequestRecord[] = reqRows
    .map((r) => {
      const id = r.request.id;
      const handed = timeOf(id, 'HANDED_OVER');
      const accepted = timeOf(id, 'STUDENT_ACCEPTED');
      const retStarted = timeOf(id, 'RETURN_STARTED');
      const retAccepted = timeOf(id, 'RETURN_ACCEPTED');
      const retProblem = timeOf(id, 'RETURN_PROBLEM_RECORDED');
      const fourPhotos = photosByReq.get(id) ?? {};
      const legacyPhotoId = Object.keys(fourPhotos).length === 0 ? (handed?.photoId ?? null) : null;
      const returnPhotoId = retAccepted?.photoId ?? retProblem?.photoId ?? null;
      const prob = probRows.find((p) => p.requestId === id);
      return {
        id,
        item: {
          id: r.request.itemId,
          name: r.itemName,
          serialOrTag: r.serialOrTag ?? null,
        },
        quantity: r.request.quantity,
        status: r.request.status,
        reason: r.request.reason,
        decisionNote: r.request.decisionNote ?? null,
        requestedAt: isoRequired(r.request.createdAt),
        decidedAt: iso(r.request.decidedAt),
        handedOverAt: handed ? isoRequired(handed.at) : null,
        acceptedAt: accepted ? isoRequired(accepted.at) : null,
        returnStartedAt: retStarted ? isoRequired(retStarted.at) : null,
        returnedAcceptedAt: retAccepted ? isoRequired(retAccepted.at) : null,
        handoverPhotos: fourPhotos,
        legacyHandoverPhoto: legacyPhotoId
          ? { photoId: legacyPhotoId, url: photoUrl(legacyPhotoId) }
          : null,
        returnPhoto: returnPhotoId
          ? { photoId: returnPhotoId, url: photoUrl(returnPhotoId) }
          : null,
        problemNote: prob?.note ?? null,
      };
    })
    .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));

  const history: HistoryLineView[] = log.history.map((h) => ({
    id: h.id,
    occurredAt: h.occurredAt,
    eventType: h.eventType,
    actorId: h.actorId,
    itemId: h.itemId,
    allocationId: h.allocationId,
    quantity: h.quantity,
    fromStatus: h.fromStatus,
    toStatus: h.toStatus,
    fromResponsibleId: h.fromResponsibleId,
    toResponsibleId: h.toResponsibleId,
    fromLabId: h.fromLabId,
    toLabId: h.toLabId,
    note: h.note,
    photoId: h.photoId,
    ...(h.photoId ? { photoUrl: photoUrl(h.photoId) } : {}),
    shipmentId: h.shipmentId,
    studentRequestId: h.studentRequestId,
    auditId: h.auditId,
    correlationId: h.correlationId,
    actor: h.actor,
    ...(h.fromResponsible ? { fromResponsible: h.fromResponsible } : {}),
    ...(h.toResponsible ? { toResponsible: h.toResponsible } : {}),
  }));

  return {
    student: log.student,
    holding: log.holding,
    requests,
    history,
    labNames: Object.fromEntries(allLabs.map((l) => [l.id, l.name])),
  };
}
