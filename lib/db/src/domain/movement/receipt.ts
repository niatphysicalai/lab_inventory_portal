/**
 * Receipt rules shared by every receiver (FR-09): CM→lab shipments and lab→lab transfers (receiving Lab
 * Associate) and hand-backs (Central Manager). Accepted + flagged must equal what was sent; flagged units
 * need a reason and a note; a photo is optional (T-05).
 */
import type { FlagReason } from '@/contracts/domain/enums';
import { DomainError } from '@/domain/errors';

export interface ReceiptLineInput {
  quantityAccepted: number;
  quantityFlagged: number;
  flagReason?: FlagReason | null;
  flagNote?: string | null;
}

export function validateReceiptLine(line: ReceiptLineInput, quantitySent: number, label: string) {
  const { quantityAccepted: acc, quantityFlagged: flag } = line;
  if (!Number.isInteger(acc) || !Number.isInteger(flag) || acc < 0 || flag < 0)
    throw new DomainError(
      'VALIDATION_FAILED',
      `${label}: quantities must be whole numbers of 0 or more.`,
    );
  if (acc + flag !== quantitySent)
    throw new DomainError(
      'VALIDATION_FAILED',
      `${label}: ${quantitySent} were sent, but ${acc} accepted and ${flag} flagged add up to ${acc + flag}.`,
      'Accept or flag every unit that was sent.',
    );
  if (flag > 0) {
    if (!line.flagReason)
      throw new DomainError(
        'NOTE_REQUIRED',
        `${label}: say whether the flagged items are missing or damaged.`,
      );
    if (!line.flagNote?.trim())
      throw new DomainError(
        'NOTE_REQUIRED',
        `${label}: write a note saying what is missing or damaged.`,
        'Add a short note, then try again.',
      );
  }
}
