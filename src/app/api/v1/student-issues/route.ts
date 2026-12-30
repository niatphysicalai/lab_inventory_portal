import { api, type ApiRequest } from '@/server/http/handler';
import { studentIssuesService } from '@/server/services/overview/student-issues-service';

export const runtime = 'nodejs';

export const GET = api(
  {
    query: ['status', 'category', 'labId', 'page'],
    permission: 'studentIssue.review',
  },
  async (r: ApiRequest) =>
    studentIssuesService.list(r.runtime.deps, r.ctx, {
      page: Number(r.query.page),
      status: typeof r.query.status === 'string' ? r.query.status : undefined,
      category: typeof r.query.category === 'string' ? r.query.category : undefined,
      labId: typeof r.query.labId === 'string' ? r.query.labId : undefined,
    }),
);

export const POST = api(
  {
    body: 'json',
    successStatus: 201,
    permission: 'studentIssue.createOwn',
  },
  async (r: ApiRequest) =>
    studentIssuesService.create(r.runtime.deps, r.ctx, r.body, r.idempotencyKey),
);
