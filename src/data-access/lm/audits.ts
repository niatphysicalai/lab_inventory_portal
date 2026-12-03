import 'server-only';
import type {
  LmAuditDetail,
  LmAuditListItem,
  LmClosingSummary,
  LmClosingView,
  LmDayEndSummary,
  LmDayEndView,
} from '@/data-access/views-lm-audits';
import { requireLabManager } from '@/data-access/lm-server';
import { auditRunService } from '@/server/services/audit/audit-run-service';
import { closingViewService } from '@/server/services/audit/closing-view-service';
import { dayEndService } from '@/server/services/audit/day-end-service';

/**
 * Server-side readers for the Lab Manager audit, day-end and closing pages, and the summaries Home shows.
 * The lab and permissions come from the session only (`requireLabManager`); services re-check both.
 *
 * Summary signatures (for Home):
 * - `lmDayEndToday(): Promise<LmDayEndSummary>` -> `{ closed, done, total, versionEffectiveFrom }`
 * - `lmClosingSummary(): Promise<LmClosingSummary>` -> `{ closing, studentUnits, unitsToSend, handbacksInTransit }`
 * - `lmAuditsInProgress(): Promise<number>` -> audits started but not yet submitted
 */

export async function lmAudits(): Promise<LmAuditListItem[]> {
  const { deps, ctx } = await requireLabManager();
  return auditRunService.list(deps, ctx);
}

export async function lmAudit(id: string): Promise<LmAuditDetail | null> {
  const { deps, ctx } = await requireLabManager();
  return auditRunService.get(deps, ctx, id);
}

export async function lmDayEnd(): Promise<LmDayEndView> {
  const { deps, ctx } = await requireLabManager();
  return dayEndService.today(deps, ctx);
}

export async function lmDayEndToday(): Promise<LmDayEndSummary> {
  const { deps, ctx } = await requireLabManager();
  return dayEndService.summary(deps, ctx);
}

export async function lmClosing(): Promise<LmClosingView> {
  const { deps, ctx } = await requireLabManager();
  return closingViewService.get(deps, ctx);
}

export async function lmClosingSummary(): Promise<LmClosingSummary> {
  const { deps, ctx } = await requireLabManager();
  return closingViewService.summary(deps, ctx);
}

export async function lmAuditsInProgress(): Promise<number> {
  const { deps, ctx } = await requireLabManager();
  return (await auditRunService.list(deps, ctx)).filter((a) => a.state === 'IN_PROGRESS').length;
}
