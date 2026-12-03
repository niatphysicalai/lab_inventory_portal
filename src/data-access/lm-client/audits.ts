/** Browser commands for Lab Manager audits, day-end and lab closure. Every call is an HTTP request (D-008). */
import type { Shipment, UUID } from '@/contracts';
import { send } from '@/data-access/client';
import type { AuditMarkInput, LmDayEndView } from '@/data-access/views-lm-audits';

export const startAudit = (auditDate: string, key: string) =>
  send<{ id: UUID }>('POST', '/lm/audits', { json: { auditDate } }, key);

export const saveAuditMarks = (id: UUID, marks: AuditMarkInput[], key: string) =>
  send<{ saved: number }>('PUT', `/lm/audits/${id}/marks`, { json: { marks } }, key);

export const submitAudit = (
  id: UUID,
  input: { expectedVersion: number; marks: AuditMarkInput[] },
  key: string,
) =>
  send<{ id: UUID; missingCount: number; lineCount: number }>(
    'POST',
    `/lm/audits/${id}/submit`,
    { json: input },
    key,
  );

export const closeDay = (tickedItemIds: UUID[], key: string) =>
  send<LmDayEndView>('POST', '/lm/day-end/close', { json: { tickedItemIds } }, key);

export const shipHandback = (
  lines: { allocationId: UUID; expectedVersion: number; quantity: number }[],
  key: string,
) => send<Shipment>('POST', '/lm/closing/handbacks', { json: { lines } }, key);
