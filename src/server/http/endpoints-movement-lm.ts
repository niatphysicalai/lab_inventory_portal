/**
 * `/api/v1` endpoints for Lab Manager movement and Central Manager requests to campuses (D-030). Same pattern as
 * src/server/http/endpoints.ts: each handler only reads the request and calls ONE application service.
 * Permissions, lab scope, state rules, idempotency and transactions are enforced in the services.
 *
 *   GET  /central-requests                      list (CM all campuses; Lab Manager own campus)
 *   POST /central-requests                      CM asks a campus for items
 *   GET  /central-requests/:id                  one request
 *   POST /central-requests/:id/prepare          campus Lab Manager prepares (T-14)
 *   POST /shipments/:id/ship-to-central         campus Lab Manager ships a prepared shipment (T-15)
 *   POST /transfers/:id/ship                    supplying Lab Manager ships a transfer (T-13)
 *   POST /lm/transfer-requests                  Lab Manager asks for items (FR-10)
 */
import { LIST_KEYS } from '@/server/http/query-keys';
import { api, type ApiRequest } from '@/server/http/handler';
import { centralRequestsService } from '@/server/services/movement/central-requests-service';
import { transfersService } from '@/server/services/movement/transfers-service';

const id = (r: ApiRequest, name = 'id') => r.params[name]!;
const data = (value: unknown) => ({ data: value });

export const centralRequests = {
  list: api({ query: [...LIST_KEYS, 'state', 'labId'] }, async (r) =>
    centralRequestsService.list(r.runtime.deps, r.ctx, r.query),
  ),
  create: api(
    { body: 'json', successStatus: 201, permission: 'centralRequest.create' },
    async (r) => centralRequestsService.create(r.runtime.deps, r.ctx, r.body, r.idempotencyKey),
  ),
  get: api({}, async (r) => {
    const req = await centralRequestsService.get(r.runtime.deps, r.ctx, id(r));
    return req ? data(req) : null;
  }),
  prepare: api({ body: 'json', permission: 'centralRequest.prepare' }, async (r) =>
    centralRequestsService.prepare(r.runtime.deps, r.ctx, id(r), r.body, r.idempotencyKey),
  ),
  ship: api({ body: 'json', permission: 'centralRequest.prepare' }, async (r) =>
    centralRequestsService.ship(r.runtime.deps, r.ctx, id(r), r.body, r.idempotencyKey),
  ),
};

export const lmTransfers = {
  ship: api({ body: 'json', permission: 'transfer.ship' }, async (r) =>
    transfersService.ship(r.runtime.deps, r.ctx, id(r), r.body, r.idempotencyKey),
  ),
  createRequest: api(
    { body: 'json', successStatus: 201, permission: 'transferRequest.create' },
    async (r) => transfersService.createRequest(r.runtime.deps, r.ctx, r.body, r.idempotencyKey),
  ),
};
