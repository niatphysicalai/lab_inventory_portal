import type { AuthContext } from '@/contracts';
import { csvStockParser } from '@/server/import/stock-csv';
import type { HttpRuntime } from '@/server/http/runtime';
import { resolveSession, sessionUser } from '@/server/auth/session';
import {
  checklistService,
  labsService,
  monitoringService,
  peopleService,
  shipmentsService,
  stockService,
  transfersService,
} from '@/server/services';
import { movementReadsService } from '@/server/services/movement/movement-reads-service';
import type { CentralManagerDataSource } from '@/data-access/types';
import type { CommandResult } from '@/data-access/views';
import { dashboardService } from '@/server/services/overview/dashboard-service';

/**
 * The real implementation of `CentralManagerDataSource` (integration phase): every method calls an
 * application service with the signed-in Central Manager's AuthContext. Screens use the reads; the browser
 * sends commands through `/api/v1` (src/data-access/client.ts). The command methods here exist so the
 * interface stays complete for server-side callers; they run the same services and checks.
 */
const photoUrl = (photoId: string | null | undefined) =>
  photoId ? `/api/v1/photos/${photoId}` : undefined;

function withPhotoUrl<T extends { photoId: string | null }>(line: T) {
  const url = photoUrl(line.photoId);
  return url ? { ...line, photoUrl: url } : line;
}

export function createServiceDataSource(
  access: () => Promise<{ ctx: AuthContext; runtime: HttpRuntime }>,
  today: () => string,
): CentralManagerDataSource {
  const svc = async () => {
    const { ctx, runtime } = await access();
    return { ctx, deps: runtime.deps, runtime };
  };

  return {
    kind: 'api',
    today,

    async getSessionUser(token) {
      const { runtime } = await access();
      const s = await resolveSession(runtime.deps.db, token, new Date(), runtime.config.session);
      return s ? sessionUser(s.user) : null;
    },

    /* ---------------- reads ---------------- */
    async getHome() {
      const { deps, ctx } = await svc();
      return monitoringService.home(deps, ctx);
    },
    async listLabs(query) {
      const { deps, ctx } = await svc();
      return labsService.list(deps, ctx, query);
    },
    async listLabOptions() {
      const { deps, ctx } = await svc();
      return labsService.options(deps, ctx);
    },
    async getLab(id) {
      const { deps, ctx } = await svc();
      return labsService.get(deps, ctx, id);
    },
    async listStaff(query) {
      const { deps, ctx } = await svc();
      return peopleService.list(deps, ctx, query);
    },
    async getStaff(id) {
      const { deps, ctx } = await svc();
      return peopleService.get(deps, ctx, id);
    },
    async listStock(query) {
      const { deps, ctx } = await svc();
      return stockService.list(deps, ctx, query);
    },
    async getItem(id) {
      const { deps, ctx } = await svc();
      return stockService.get(deps, ctx, id);
    },
    async listItemHistory(id, query) {
      const { deps, ctx } = await svc();
      const list = await stockService.historyLines(deps, ctx, id, query);
      return { ...list, data: list.data.map(withPhotoUrl) };
    },
    async listLabHistory(labId, query) {
      const { deps, ctx } = await svc();
      const list = await labsService.history(deps, ctx, labId, query);
      return { ...list, data: list.data.map(withPhotoUrl) };
    },
    async listShipments(query) {
      const { deps, ctx } = await svc();
      return shipmentsService.list(deps, ctx, query);
    },
    async getShipment(id) {
      const { deps, ctx } = await svc();
      return shipmentsService.get(deps, ctx, id);
    },
    async listTransferRequests(query) {
      const { deps, ctx } = await svc();
      return transfersService.listRequests(deps, ctx, query);
    },
    async getTransferRequest(id) {
      const { deps, ctx } = await svc();
      return transfersService.getRequest(deps, ctx, id);
    },
    async listProblems(query) {
      const { deps, ctx } = await svc();
      return monitoringService.problems(deps, ctx, query);
    },
    async listAudits(query) {
      const { deps, ctx } = await svc();
      return monitoringService.audits(deps, ctx, query);
    },
    async getAudit(id) {
      const { deps, ctx } = await svc();
      const audit = await monitoringService.audit(deps, ctx, id);
      return audit
        ? {
            ...audit,
            lines: audit.lines.map((l) => ({ ...l, photoUrl: photoUrl(l.photoId) ?? null })),
          }
        : null;
    },
    async getChecklist(query) {
      const { deps, ctx } = await svc();
      return checklistService.get(deps, ctx, query);
    },
    async listDayEnd(query) {
      const { deps, ctx } = await svc();
      return monitoringService.dayEnd(deps, ctx, query);
    },
    async getStudentLog(id) {
      const { deps, ctx } = await svc();
      const log = await monitoringService.studentLog(deps, ctx, id);
      return log ? { ...log, history: log.history.map(withPhotoUrl) } : null;
    },

    /* ===== reads: agent1-home (only this agent edits between these markers) ===== */
    async getDashboard() {
      const { deps, ctx } = await svc();
      return dashboardService.dashboard(deps, ctx);
    },
    async getNavCounts() {
      const { deps, ctx } = await svc();
      return dashboardService.navCounts(deps, ctx);
    },
    /* ===== end agent1-home ===== */

    /* ===== reads: agent2-stock (only this agent edits between these markers) ===== */
    async listStockGroups(query) {
      const { deps, ctx } = await svc();
      // Imported here so this section stays self-contained (shared file, per-agent markers).
      const { stockGroupsService } = await import('@/server/services/stock/stock-groups-service');
      return stockGroupsService.list(deps, ctx, query);
    },
    /* ===== end agent2-stock ===== */

    /* ===== reads: agent3-movement (only this agent edits between these markers) ===== */
    async getCentralAvailability(itemIds) {
      const { deps, ctx } = await svc();
      return movementReadsService.centralAvailability(deps, ctx, itemIds);
    },
    async listInLabHolders(itemIds) {
      const { deps, ctx } = await svc();
      return movementReadsService.inLabHolders(deps, ctx, itemIds);
    },
    async listMovements(query) {
      const { deps, ctx } = await svc();
      const rows = await movementReadsService.movements(deps, ctx, query);
      return rows.map((r) => ({ ...r, note: r.note ?? null }));
    },
    async listCentralRequests(query) {
      const { deps, ctx } = await svc();
      const { centralRequestsService } =
        await import('@/server/services/movement/central-requests-service');
      const { withProgress } = await import('@/data-access/views-lm-movement');
      const list = await centralRequestsService.list(deps, ctx, {
        ...query,
        page: 1,
        pageSize: 100, // the shared list limit (ListQuery max 100)
      });
      const ids = list.data.map((r) => r.resultingShipmentId).filter((x): x is string => !!x);
      const byId = new Map(
        (await movementReadsService.centralRequestShipments(deps, ctx, ids)).map((s) => [s.id, s]),
      );
      return list.data.map((r) =>
        withProgress(r, r.resultingShipmentId ? byId.get(r.resultingShipmentId) : undefined),
      );
    },
    async getCentralRequest(id) {
      const { deps, ctx } = await svc();
      const { centralRequestsService } =
        await import('@/server/services/movement/central-requests-service');
      const { withProgress } = await import('@/data-access/views-lm-movement');
      const r = await centralRequestsService.get(deps, ctx, id);
      if (!r) return null;
      const [s] = r.resultingShipmentId
        ? await movementReadsService.centralRequestShipments(deps, ctx, [r.resultingShipmentId])
        : [];
      return withProgress(r, s);
    },
    async listLabInLabStock(labId) {
      const { deps, ctx } = await svc();
      const { centralRequestsService } =
        await import('@/server/services/movement/central-requests-service');
      const { groupInLabStock } = await import('@/data-access/views-lm-movement');
      return groupInLabStock(await centralRequestsService.inLabStock(deps, ctx, labId));
    },
    async countIncomingForCentral() {
      const { deps, ctx } = await svc();
      return movementReadsService.incomingForCentralCount(deps, ctx);
    },
    async getShipmentHistory(id) {
      const { deps, ctx } = await svc();
      return (await movementReadsService.shipmentHistory(deps, ctx, id)).map(withPhotoUrl);
    },
    /* ===== end agent3-movement ===== */

    /* ===== reads: agent4-audits-day-end (only this agent edits between these markers) ===== */
    async listAuditsFiltered(query) {
      const { deps, ctx } = await svc();
      return monitoringService.audits(deps, ctx, query);
    },
    async listDayEndChecklist(query) {
      const { deps, ctx } = await svc();
      return monitoringService.dayEnd(deps, ctx, query);
    },
    /* ===== end agent4-audits-day-end ===== */

    /* ===== reads: agent5-admin-shell (only this agent edits between these markers) ===== */
    /* ===== end agent5-admin-shell ===== */

    /* ---------------- commands (same services as /api/v1) ---------------- */
    async signIn() {
      // Sign-in happens only through POST /api/v1/auth/sign-in (Origin check, trusted-proxy IP and
      // throttling). This server-side path is intentionally not usable (security audit S10).
      return {
        ok: false,
        error: {
          code: 'BAD_REQUEST',
          message: 'Sign in through the sign-in page.',
          requestId: 'server',
        },
      };
    },
    async createLab(input, key) {
      const { deps, ctx } = await svc();
      return labsService.create(deps, ctx, input, key);
    },
    async updateLab(id, input, key) {
      const { deps, ctx } = await svc();
      return labsService.update(deps, ctx, id, input, key);
    },
    async assignLabStaff(id, input, key) {
      const { deps, ctx } = await svc();
      return labsService.assignStaff(deps, ctx, id, input, key);
    },
    async deactivateLab(id, input, key) {
      const { deps, ctx } = await svc();
      return labsService.beginDeactivation(deps, ctx, id, input, key);
    },
    async reactivateLab(id, input, key) {
      const { deps, ctx } = await svc();
      return labsService.reactivate(deps, ctx, id, input, key);
    },
    async createStaff(input, key) {
      const { deps, ctx } = await svc();
      return peopleService.create(deps, ctx, input, key);
    },
    async updateStaff(id, input, key) {
      const { deps, ctx } = await svc();
      return peopleService.update(deps, ctx, id, input, key);
    },
    async deactivateStaff(id, input, key) {
      const { deps, ctx } = await svc();
      return peopleService.deactivate(deps, ctx, id, input, key);
    },
    async previewStockImport(file) {
      const { deps, ctx } = await svc();
      const rows = csvStockParser.parse({
        name: file.name,
        type: 'text/csv',
        bytes: new TextEncoder().encode(file.text),
      });
      const r = await stockService.previewImport(deps, ctx, { rows });
      return r.ok ? { ok: true, data: { fileName: file.name, ...r.data } } : r;
    },
    async importStock(file, destinationLabId, key) {
      const { deps, ctx } = await svc();
      const rows = csvStockParser.parse({
        name: file.name,
        type: 'text/csv',
        bytes: new TextEncoder().encode(file.text),
      });
      return stockService.importStock(
        deps,
        ctx,
        { rows, ...(destinationLabId ? { destinationLabId } : {}) },
        key,
      );
    },
    async createItem(input, key) {
      const { deps, ctx } = await svc();
      return stockService.createItem(deps, ctx, input, key);
    },
    async correctItem(id, input, key) {
      const { deps, ctx } = await svc();
      return stockService.correct(deps, ctx, id, input, key);
    },
    async createShipment(input, key) {
      const { deps, ctx } = await svc();
      return shipmentsService.create(deps, ctx, input, key);
    },
    async receiveShipment(id, input, key) {
      const { deps, ctx } = await svc();
      return shipmentsService.receive(deps, ctx, id, input, key);
    },
    async declineTransferRequest(id, input, key) {
      const { deps, ctx } = await svc();
      const r = await transfersService.decline(deps, ctx, id, input, key);
      if (!r.ok) return r;
      const view = await transfersService.getRequest(deps, ctx, id);
      return { ok: true, data: view! };
    },
    async startTransfer(input, key) {
      const { deps, ctx } = await svc();
      return transfersService.start(deps, ctx, input, key);
    },
    async updateChecklist(input, key) {
      const { deps, ctx } = await svc();
      return checklistService.update(deps, ctx, input, key);
    },
    async uploadPhoto(): Promise<CommandResult<{ photoId: string }>> {
      // A photo needs its bytes: the browser uploads it with POST /api/v1/photos (multipart).
      return {
        ok: false,
        error: {
          code: 'BAD_REQUEST',
          message: 'Photos are uploaded from the browser.',
          requestId: 'server',
        },
      };
    },
  };
}
