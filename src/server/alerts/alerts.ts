/**
 * Home-screen alerts (PRD §9). Written in the same transaction as the change that causes them; shown on the
 * person's next page load. No email, SMS or WhatsApp is ever sent. Read state is pending Q-30.
 */
import { alertsRepository, type DbExecutor } from '@/server/repositories';

/** §9 triggers implemented for the Central Manager milestone (the alert type strings match the mock). */
export const ALERT_TYPES = [
  'SHIPMENT_SENT', // CM sends items to a lab → receiving Lab Associate
  'FLAGGED_ON_RECEIPT', // items flagged on receipt → Central Manager
  'TRANSFER_REQUESTED', // Lab Associate asks for a transfer → Central Manager
  'TRANSFER_STARTED', // CM starts a transfer → source Lab Associate
  'TRANSFER_SHIPPED', // … then the receiving Lab Associate once shipped
  'LAB_DEACTIVATION_STARTED', // CM starts to deactivate a lab → that lab's Lab Associate
  'HANDBACK_SHIPPED', // Lab Associate ships items back from a closing lab → Central Manager
] as const;
export type AlertType = (typeof ALERT_TYPES)[number];

export type AlertSubject = 'shipment' | 'transferRequest' | 'problem' | 'lab';

export async function raiseAlert(
  tx: DbExecutor,
  alert: {
    recipientId: string | null | undefined;
    type: AlertType;
    subjectType: AlertSubject;
    subjectId: string;
    now: Date;
  },
) {
  if (!alert.recipientId) return null; // e.g. a lab without a Lab Associate: nobody to tell
  return alertsRepository.insert(tx, {
    recipientId: alert.recipientId,
    type: alert.type,
    subjectType: alert.subjectType,
    subjectId: alert.subjectId,
    createdAt: alert.now,
  });
}
