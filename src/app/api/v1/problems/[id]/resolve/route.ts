import { api, type ApiRequest } from '@/server/http/handler';
import { problemResolutionService } from '@/server/services/overview/problem-resolution-service';

export const runtime = 'nodejs';

export const POST = api({ body: 'json', permission: 'problems.read' }, async (r: ApiRequest) =>
  problemResolutionService.resolve(r.runtime.deps, r.ctx, r.params.id!, r.body, r.idempotencyKey),
);
