import { api, type ApiRequest } from '@/server/http/handler';
import { studentIssuesService } from '@/server/services/overview/student-issues-service';

export const runtime = 'nodejs';

export const POST = api(
  {
    body: 'json',
    permission: 'studentIssue.review',
  },
  async (r: ApiRequest) =>
    studentIssuesService.verify(r.runtime.deps, r.ctx, r.params.id!, r.body, r.idempotencyKey),
);
