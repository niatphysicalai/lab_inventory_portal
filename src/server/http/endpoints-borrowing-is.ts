/**
 * Thin `/api/v1` endpoints for Instructor and Student borrowing commands, reusing the existing
 * approved `borrowingService` (src/server/services/borrowing/borrowing-service.ts) without
 * modifying any backend business rules, state machine, or authorization logic.
 *
 *   POST /api/v1/student-requests              Student creates a borrowing request (FR-12)
 *   POST /api/v1/student-requests/:id/cancel   Student cancels a waiting request (FR-12)
 *   POST /api/v1/student-requests/:id/approve  Instructor approves & reserves stock (FR-13, T-06)
 *   POST /api/v1/student-requests/:id/reject   Instructor rejects with mandatory note (FR-13)
 *   POST /api/v1/student-requests/:id/accept   Student accepts handed-over stock (FR-14, T-10)
 *   POST /api/v1/student-requests/:id/return   Student initiates return (FR-15, T-11)
 */
import { api, type ApiRequest } from '@/server/http/handler';
import { borrowingService } from '@/server/services/borrowing/borrowing-service';

const id = (r: ApiRequest) => r.params.id!;

export const borrowingInstructorStudent = {
  createRequest: api(
    { body: 'json', successStatus: 201, permission: 'studentRequest.create' },
    async (r) => borrowingService.createRequest(r.runtime.deps, r.ctx, r.body, r.idempotencyKey),
  ),
  cancelRequest: api({ body: 'json', permission: 'studentRequest.cancelOwn' }, async (r) =>
    borrowingService.cancelRequest(r.runtime.deps, r.ctx, id(r), r.body, r.idempotencyKey),
  ),
  approve: api({ body: 'json', permission: 'studentRequest.decide' }, async (r) =>
    borrowingService.approve(r.runtime.deps, r.ctx, id(r), r.body, r.idempotencyKey),
  ),
  reject: api({ body: 'json', permission: 'studentRequest.decide' }, async (r) =>
    borrowingService.reject(r.runtime.deps, r.ctx, id(r), r.body, r.idempotencyKey),
  ),
  studentAccept: api({ body: 'json', permission: 'handover.accept' }, async (r) =>
    borrowingService.studentAccept(r.runtime.deps, r.ctx, id(r), r.body, r.idempotencyKey),
  ),
  startReturn: api({ body: 'json', permission: 'return.start' }, async (r) =>
    borrowingService.startReturn(r.runtime.deps, r.ctx, id(r), r.body, r.idempotencyKey),
  ),
};
