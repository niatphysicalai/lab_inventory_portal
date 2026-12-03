/**
 * `/api/v1/lm/...` endpoints for Lab Manager audits, day-end and lab closure (D-030). Each handler calls ONE
 * application service. The lab always comes from the signed-in account; no request carries a lab id.
 */
import { api, type ApiRequest } from '@/server/http/handler';
import { handbacksService } from '@/server/services';
import { auditRunService } from '@/server/services/audit/audit-run-service';
import { closingViewService } from '@/server/services/audit/closing-view-service';
import { dayEndService } from '@/server/services/audit/day-end-service';

const id = (r: ApiRequest) => r.params.id!;
const data = (value: unknown) => ({ data: value });

export const lmAuditing = {
  audits: api({ permission: 'audit.read' }, async (r) =>
    data(await auditRunService.list(r.runtime.deps, r.ctx)),
  ),
  startAudit: api({ body: 'json', successStatus: 201, permission: 'audit.run' }, async (r) =>
    auditRunService.start(r.runtime.deps, r.ctx, r.body, r.idempotencyKey),
  ),
  audit: api({ permission: 'audit.read' }, async (r) => {
    const a = await auditRunService.get(r.runtime.deps, r.ctx, id(r));
    return a ? data(a) : null;
  }),
  saveMarks: api({ body: 'json', permission: 'audit.run' }, async (r) =>
    auditRunService.saveMarks(r.runtime.deps, r.ctx, id(r), r.body, r.idempotencyKey),
  ),
  submitAudit: api({ body: 'json', permission: 'audit.run' }, async (r) =>
    auditRunService.submit(r.runtime.deps, r.ctx, id(r), r.body, r.idempotencyKey),
  ),
  dayEnd: api({ permission: 'checklist.read' }, async (r) =>
    data(await dayEndService.today(r.runtime.deps, r.ctx)),
  ),
  closeDay: api({ body: 'json', permission: 'dayEnd.close' }, async (r) =>
    dayEndService.close(r.runtime.deps, r.ctx, r.body, r.idempotencyKey),
  ),
  closing: api({ permission: 'handback.ship' }, async (r) =>
    data(await closingViewService.get(r.runtime.deps, r.ctx)),
  ),
  shipHandback: api({ body: 'json', successStatus: 201, permission: 'handback.ship' }, async (r) =>
    handbacksService.ship(r.runtime.deps, r.ctx, r.body, r.idempotencyKey),
  ),
};
