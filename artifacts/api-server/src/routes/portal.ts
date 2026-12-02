import { Router } from 'express';
import { Readable } from 'node:stream';
import { pageData } from '@workspace/db/page-data';
import { auth, auditing, overview, stock, labs, photos, shipments, staff, transfers } from '@workspace/db/http';

type Handler = (request: Request, context: {params: Promise<Record<string, string>>}) => Promise<Response>;
type RouteModule = Record<string, Handler | string>;

/** Adapt the original Web Request/Response handlers without changing validation or permissions. */
export const portalRouter = Router();
export function registerPortalRoute(path: string, module: RouteModule) {
  for (const method of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']) {
    if (typeof module[method] !== 'function') continue;
    portalRouter[method.toLowerCase() as 'get'](path, async (req, res, next) => {
      try {
        const headers = new Headers();
        for (const [name, value] of Object.entries(req.headers)) {
          if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(', ') : value);
        }
        const init: RequestInit & {duplex?: string} = { method, headers };
        if (!['GET', 'HEAD'].includes(method)) {
          init.body = Readable.toWeb(req) as ReadableStream<Uint8Array>;
          init.duplex = 'half';
        }
        // APP_ORIGIN is operator-configured; never derive trusted CSRF origin from incoming Host.
        const origin = process.env.APP_ORIGIN ?? 'http://localhost';
        const request = new Request(new URL(req.originalUrl, origin), init);
        const response = await (module[method] as Handler)(request, {
          params: Promise.resolve(req.params as Record<string, string>),
        });
        res.status(response.status);
        response.headers.forEach((value, name) => {
          if (name !== 'set-cookie') res.setHeader(name, value);
        });
        const cookies = response.headers.getSetCookie();
        if (cookies.length) res.setHeader('set-cookie', cookies);
        res.end(Buffer.from(await response.arrayBuffer()));
      } catch (error) { next(error); }
    });
  }
}

registerPortalRoute('/page-data', { GET: pageData });
registerPortalRoute('/auth/sign-in', { POST: auth.signIn });
registerPortalRoute('/auth/sign-out', { POST: auth.signOut });
registerPortalRoute('/auth/change-password', { POST: auth.changePassword });
registerPortalRoute('/auth/session', { GET: auth.session });
registerPortalRoute('/audits/:id', { GET: auditing.audit });
registerPortalRoute('/audits', { GET: auditing.audits });
registerPortalRoute('/checklist', { GET: auditing.getChecklist, PUT: auditing.updateChecklist });
registerPortalRoute('/day-end', { GET: auditing.dayEnd });
registerPortalRoute('/home', { GET: overview.home });
registerPortalRoute('/items/:id/history', { GET: stock.itemHistory });
registerPortalRoute('/items/:id', { GET: stock.getItem, PATCH: stock.correctItem });
registerPortalRoute('/items', { POST: stock.createItem });
registerPortalRoute('/labs/options', { GET: labs.options });
registerPortalRoute('/labs/:id/closing', { GET: labs.closing });
registerPortalRoute('/labs/:id/deactivate', { POST: labs.deactivate });
registerPortalRoute('/labs/:id/reactivate', { POST: labs.reactivate });
registerPortalRoute('/labs/:id/staff', { PUT: labs.assignStaff });
registerPortalRoute('/labs/:id', { GET: labs.get, PATCH: labs.update });
registerPortalRoute('/labs', { GET: labs.list, POST: labs.create });
registerPortalRoute('/photos/:id', { GET: photos.get });
registerPortalRoute('/photos', { POST: photos.upload });
registerPortalRoute('/problems', { GET: overview.problems });
registerPortalRoute('/shipments/:id/receive', { POST: shipments.receive });
registerPortalRoute('/shipments/:id', { GET: shipments.get });
registerPortalRoute('/shipments', { GET: shipments.list, POST: shipments.create });
registerPortalRoute('/staff/:id/deactivate', { POST: staff.deactivate });
registerPortalRoute('/staff/:id/reassign', { POST: staff.reassign });
registerPortalRoute('/staff/:id/reset-password', { POST: staff.resetPassword });
registerPortalRoute('/staff/:id', { GET: staff.get, PATCH: staff.update });
registerPortalRoute('/staff', { GET: staff.list, POST: staff.create });
registerPortalRoute('/stock/imports/preview', { POST: stock.previewImport });
registerPortalRoute('/stock/imports', { POST: stock.import });
registerPortalRoute('/stock/overview', { GET: overview.stockOverview });
registerPortalRoute('/stock', { GET: stock.list });
registerPortalRoute('/students/:id/log', { GET: overview.studentLog });
registerPortalRoute('/transfer-requests/:id/decline', { POST: transfers.decline });
registerPortalRoute('/transfer-requests/:id', { GET: transfers.getRequest });
registerPortalRoute('/transfer-requests', { GET: transfers.listRequests });
registerPortalRoute('/transfers', { POST: transfers.start });
