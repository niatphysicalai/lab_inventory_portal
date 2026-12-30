/**
 * `/api/v1` endpoints for Lab Manager hand-over and returns (FR-14, FR-15, D-030). Each handler only reads the request
 * and calls ONE borrowing service function; the route files under src/app/api/v1 re-export these.
 *
 * Instructor and Student steps (approve, reject, accept, start a return) have NO endpoint yet: their modules are not
 * built (D-030 §5). They run only through the shared services from tests and the development-only command.
 *
 *   GET  /student-requests?view=handover|awaiting|returns   Lab Manager lists for their own lab
 *   GET  /student-requests/:id                              one request with its photos and history
 *   POST /student-requests/:id/handover                     four photos → Handed over (T-09)
 *   POST /returns/:id/accept                                four photos (+ optional note) → In lab (T-12)
 *   POST /returns/:id/problem                               missing or damaged return → Problems (status unchanged, Q-03)
 * `:id` is the student request id (one item line).
 */
import { api, type ApiRequest } from '@/server/http/handler';
import { borrowingService } from '@/server/services/borrowing/borrowing-service';

const id = (r: ApiRequest) => r.params.id!;
const data = (value: unknown) => ({ data: value });

export const borrowing = {
  list: api({ query: ['view'], permission: 'studentRequest.read' }, async (r) =>
    data(await borrowingService.list(r.runtime.deps, r.ctx, r.query)),
  ),
  get: api({ permission: 'studentRequest.read' }, async (r) => {
    const detail = await borrowingService.detail(r.runtime.deps, r.ctx, id(r));
    return detail ? data(detail) : null;
  }),
  handOver: api({ body: 'json', permission: 'handover.perform' }, async (r) =>
    borrowingService.handOver(r.runtime.deps, r.ctx, id(r), r.body, r.idempotencyKey),
  ),
  cancelHandOver: api({ body: 'json', permission: 'handover.perform' }, async (r) =>
    borrowingService.cancelHandOver(r.runtime.deps, r.ctx, id(r), r.body, r.idempotencyKey),
  ),
  acceptReturn: api({ body: 'json', permission: 'return.accept' }, async (r) =>
    borrowingService.acceptReturn(r.runtime.deps, r.ctx, id(r), r.body, r.idempotencyKey),
  ),
  recordReturnProblem: api({ body: 'json', permission: 'return.accept' }, async (r) =>
    borrowingService.recordReturnProblem(r.runtime.deps, r.ctx, id(r), r.body, r.idempotencyKey),
  ),
};
