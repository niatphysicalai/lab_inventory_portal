import 'server-only';
import { requireLabManager } from '@/data-access/lm-server';
import type { BorrowingList, BorrowingRequestDetail } from '@/data-access/views-lm-borrowing';
import { borrowingService } from '@/server/services/borrowing/borrowing-service';

/**
 * Server-side reads for Lab Manager hand-over and returns (FR-14, FR-15, D-030). Each call takes the role and campus
 * ONLY from the session (`requireLabManager`) and runs the borrowing service, which re-checks permission and scope.
 *
 * For Home (Agent 2):
 *   lmPendingHandovers(): Promise<BorrowingList>        Approved + Reserved for student — "Ready to hand over" (tasks)
 *   lmPendingReturns(): Promise<BorrowingList>          Returned, waiting for the Lab Manager's check (tasks)
 *   lmAwaitingStudentAcceptance(): Promise<BorrowingList> Handed over, not yet accepted (NOT tasks; the Lab Manager
 *                                                       stays responsible until the student accepts)
 * `BorrowingList = { count: number; items: BorrowingRequestSummary[] }` (src/data-access/views-lm-borrowing.ts).
 * Links: `/lm/handover/{id}` and `/lm/returns/{id}` (id = student request id).
 */
export async function lmPendingHandovers(): Promise<BorrowingList> {
  const { deps, ctx } = await requireLabManager();
  return borrowingService.list(deps, ctx, { view: 'handover' });
}

export async function lmAwaitingStudentAcceptance(): Promise<BorrowingList> {
  const { deps, ctx } = await requireLabManager();
  return borrowingService.list(deps, ctx, { view: 'awaiting' });
}

export async function lmPendingReturns(): Promise<BorrowingList> {
  const { deps, ctx } = await requireLabManager();
  return borrowingService.list(deps, ctx, { view: 'returns' });
}

/** One request of the Lab Manager's own lab, or null (another lab's request is "not found"). */
export async function lmBorrowingRequest(
  requestId: string,
): Promise<BorrowingRequestDetail | null> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requestId))
    return null;
  const { deps, ctx } = await requireLabManager();
  return borrowingService.detail(deps, ctx, requestId);
}
