import 'server-only';
import { and, asc, eq } from 'drizzle-orm';
import type { HistoryLineView, InventoryStatus } from '@/contracts';
import { allocations, historyLines, items } from '@/server/db/schema';
import { labsRepository } from '@/server/repositories';
import { borrowingRepository } from '@/server/repositories/borrowing/borrowing';
import { listHistory } from '@/server/repositories/read/stock-and-history';
import { iso, isoRequired } from '@/server/services/shared/mappers';
import { lineView } from '@/server/services/stock/stock-service';
import { requireStudent } from '@/data-access/student-server';
import type {
  StudentBorrowingRecord,
  StudentCatalogItem,
  StudentHomeData,
  StudentMyItemsPageData,
  StudentNavCounts,
  StudentProfileData,
  StudentRequestDetailData,
  StudentRequestPageData,
  StudentStockPageData,
} from '@/data-access/student/views';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const photoUrl = (id: string) => `/api/v1/photos/${id}`;

function withPhotoUrl(line: HistoryLineView): HistoryLineView {
  return line.photoId ? { ...line, photoUrl: photoUrl(line.photoId) } : line;
}

async function fetchOwnBorrowingRecords(
  db: Awaited<ReturnType<typeof requireStudent>>['deps']['db'],
  studentId: string,
): Promise<StudentBorrowingRecord[]> {
  const rows = await borrowingRepository.listRequests(db, { studentId });
  if (!rows.length) return [];

  const reqIds = rows.map((r) => r.request.id);
  const [allocs, hPhotos, times, probs] = await Promise.all([
    borrowingRepository.allocationsForRequests(db, reqIds),
    borrowingRepository.handoverPhotosFor(db, reqIds),
    borrowingRepository.eventTimes(db, reqIds),
    borrowingRepository.returnProblemsFor(db, reqIds),
  ]);

  const unitsByReq = new Map<string, Partial<Record<InventoryStatus, number>>>();
  for (const a of allocs) {
    if (!a.studentRequestId) continue;
    const bag = unitsByReq.get(a.studentRequestId) ?? {};
    bag[a.status] = (bag[a.status] ?? 0) + a.quantity;
    unitsByReq.set(a.studentRequestId, bag);
  }

  const photosByReq = new Map<string, StudentBorrowingRecord['handoverPhotos']>();
  for (const p of hPhotos) {
    const bag = photosByReq.get(p.studentRequestId) ?? {};
    bag[p.position] = { photoId: p.photoId, url: photoUrl(p.photoId) };
    photosByReq.set(p.studentRequestId, bag);
  }

  const timeOf = (reqId: string, eventType: (typeof historyLines.$inferSelect)['eventType']) =>
    times.find((t) => t.requestId === reqId && t.eventType === eventType);

  return rows
    .map<StudentBorrowingRecord>((r) => {
      const id = r.request.id;
      const handed = timeOf(id, 'HANDED_OVER');
      const accepted = timeOf(id, 'STUDENT_ACCEPTED');
      const retStarted = timeOf(id, 'RETURN_STARTED');
      const retAccepted = timeOf(id, 'RETURN_ACCEPTED');
      const retProblem = timeOf(id, 'RETURN_PROBLEM_RECORDED');
      const fourPhotos = photosByReq.get(id) ?? {};
      const legacyId = Object.keys(fourPhotos).length === 0 ? (handed?.photoId ?? null) : null;
      const returnPhotoId = retAccepted?.photoId ?? retProblem?.photoId ?? null;
      const prob = probs.find((p) => p.requestId === id);

      return {
        id,
        version: r.request.version,
        status: r.request.status,
        item: {
          id: r.request.itemId,
          name: r.itemName,
          serialOrTag: r.serialOrTag ?? null,
        },
        lab: { id: r.request.labId, name: r.labName },
        quantity: r.request.quantity,
        reason: r.request.reason,
        decisionNote: r.request.decisionNote ?? null,
        requestedAt: isoRequired(r.request.createdAt),
        decidedAt: iso(r.request.decidedAt),
        dueAt: iso(r.request.dueAt),
        isOverdue: Boolean(r.request.dueAt && r.request.dueAt.getTime() < Date.now()),
        handedOverAt: handed ? isoRequired(handed.at) : null,
        acceptedAt: accepted ? isoRequired(accepted.at) : null,
        returnStartedAt: retStarted ? isoRequired(retStarted.at) : null,
        returnedAcceptedAt: retAccepted ? isoRequired(retAccepted.at) : null,
        units: unitsByReq.get(id) ?? {},
        handoverPhotos: fourPhotos,
        legacyHandoverPhoto: legacyId ? { photoId: legacyId, url: photoUrl(legacyId) } : null,
        returnPhoto: returnPhotoId
          ? { photoId: returnPhotoId, url: photoUrl(returnPhotoId) }
          : null,
        problemNote: prob?.note ?? null,
        problemRecorded: Boolean(prob),
      };
    })
    .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
}

/**
 * Only IN_LAB items at the student's own active campus lab (PRD FR-12).
 * Never exposes Central Store, other campuses, unit cost, or non-IN_LAB allocations.
 */
async function fetchAvailableCatalog(
  db: Awaited<ReturnType<typeof requireStudent>>['deps']['db'],
  labId: string,
): Promise<StudentCatalogItem[]> {
  const rows = await db
    .select({
      itemId: items.id,
      name: items.name,
      serialOrTag: items.serialOrTag,
      imageUrl: items.imageUrl,
      extra: items.extra,
      quantity: allocations.quantity,
    })
    .from(allocations)
    .innerJoin(items, eq(items.id, allocations.itemId))
    .where(and(eq(allocations.labId, labId), eq(allocations.status, 'IN_LAB')))
    .orderBy(asc(items.name), asc(items.serialOrTag));

  const byItem = new Map<string, StudentCatalogItem>();
  for (const r of rows) {
    const existing = byItem.get(r.itemId);
    if (existing) {
      existing.availableQuantity += r.quantity;
    } else {
      byItem.set(r.itemId, {
        itemId: r.itemId,
        name: r.name,
        serialized: r.serialOrTag !== null,
        serialOrTag: r.serialOrTag,
        imageUrl: r.imageUrl ?? null,
        availableQuantity: r.quantity,
        extra: (r.extra ?? {}) as Record<string, string>,
      });
    }
  }
  return [...byItem.values()].filter((i) => i.availableQuantity > 0);
}

export async function getStudentNavCounts(): Promise<StudentNavCounts> {
  const { deps, user } = await requireStudent();
  const records = await fetchOwnBorrowingRecords(deps.db, user.id);
  const awaitingAcceptance = records.filter((r) => (r.units.HANDED_OVER ?? 0) > 0).length;
  return { awaitingAcceptance };
}

export async function getStudentHome(): Promise<StudentHomeData> {
  const { deps, user, lab, labActive } = await requireStudent();
  const records = await fetchOwnBorrowingRecords(deps.db, user.id);

  const awaitingAcceptance = records.filter((r) => (r.units.HANDED_OVER ?? 0) > 0);
  const currentlyHeld = records.filter((r) => (r.units.WITH_STUDENT ?? 0) > 0);
  const returnsInProgress = records.filter((r) => (r.units.RETURNED ?? 0) > 0);
  // Active requests: waiting for approval, approved awaiting handover, or recent decisions (rejected/cancelled).
  const activeRequests = records.filter(
    (r) =>
      r.status === 'WAITING' ||
      r.status === 'APPROVED' ||
      r.status === 'REJECTED' ||
      r.status === 'CANCELLED' ||
      (r.units.HANDED_OVER ?? 0) > 0,
  );

  return {
    student: { id: user.id, name: user.name },
    lab,
    labActive,
    activeRequests: activeRequests.slice(0, 8),
    awaitingAcceptance,
    currentlyHeld,
    returnsInProgress,
  };
}

export async function listStudentAvailableStock(q?: string): Promise<StudentStockPageData> {
  const { deps, lab, labActive } = await requireStudent();
  const query = q?.trim() ?? '';
  if (!lab || !labActive) {
    return { lab, labActive: false, items: [], totalAvailableItems: 0, query };
  }
  const all = await fetchAvailableCatalog(deps.db, lab.id);
  const needle = query.toLowerCase();
  const filtered = needle
    ? all.filter(
        (i) =>
          i.name.toLowerCase().includes(needle) ||
          (i.serialOrTag ?? '').toLowerCase().includes(needle) ||
          Object.values(i.extra).some((v) => v.toLowerCase().includes(needle)),
      )
    : all;

  return {
    lab,
    labActive: true,
    items: filtered,
    totalAvailableItems: all.length,
    query,
  };
}

export async function getStudentRequestPageData(
  preselectedItemId?: string,
): Promise<StudentRequestPageData> {
  const { deps, user, lab, labActive } = await requireStudent();
  const [availableItems, requests] = await Promise.all([
    lab && labActive ? fetchAvailableCatalog(deps.db, lab.id) : Promise.resolve([]),
    fetchOwnBorrowingRecords(deps.db, user.id),
  ]);
  const preselected =
    preselectedItemId && availableItems.some((i) => i.itemId === preselectedItemId)
      ? preselectedItemId
      : null;

  return {
    lab,
    labActive,
    availableItems,
    preselectedItemId: preselected,
    requests,
  };
}

export async function getStudentMyItems(): Promise<StudentMyItemsPageData> {
  const { deps, user, lab } = await requireStudent();
  const records = await fetchOwnBorrowingRecords(deps.db, user.id);

  const awaitingAcceptance = records.filter((r) => (r.units.HANDED_OVER ?? 0) > 0);
  const currentlyHeld = records.filter((r) => (r.units.WITH_STUDENT ?? 0) > 0);
  const returnsInProgress = records.filter((r) => (r.units.RETURNED ?? 0) > 0);
  const borrowingHistory = records.filter(
    (r) =>
      r.status === 'CLOSED' ||
      r.status === 'REJECTED' ||
      r.status === 'CANCELLED' ||
      (r.handedOverAt !== null &&
        (r.units.HANDED_OVER ?? 0) === 0 &&
        (r.units.WITH_STUDENT ?? 0) === 0 &&
        (r.units.RETURNED ?? 0) === 0),
  );

  return {
    lab,
    awaitingAcceptance,
    currentlyHeld,
    returnsInProgress,
    borrowingHistory,
  };
}

export async function getStudentRequestDetail(
  requestId: string,
): Promise<StudentRequestDetailData | null> {
  if (!UUID_RE.test(requestId)) return null;
  const { deps, user } = await requireStudent();
  const records = await fetchOwnBorrowingRecords(deps.db, user.id);
  const record = records.find((r) => r.id === requestId);
  if (!record) return null;

  const [rawHistory, allLabs] = await Promise.all([
    listHistory(deps.db, { itemId: record.item.id }, 500),
    labsRepository.list(deps.db),
  ]);
  const history = rawHistory
    .filter((h) => h.studentRequestId === requestId)
    .map((h) => withPhotoUrl(lineView(h)));

  return {
    ...record,
    history,
    labNames: Object.fromEntries(allLabs.map((l) => [l.id, l.name])),
  };
}

export async function getStudentProfile(): Promise<StudentProfileData> {
  const { profile, lab } = await requireStudent();
  return {
    ...profile,
    lab,
  };
}
