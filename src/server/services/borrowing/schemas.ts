/**
 * Input schemas for borrowing commands (FR-12 – FR-15, D-030). Kept with the service (not in 🔒 src/contracts) until
 * the orchestrator promotes them. Ids are UUIDs; texts are trimmed and bounded.
 */
import { z } from 'zod';
import { Uuid } from '@/contracts/api/common';

const uuid = Uuid;
const version = z.number().int().min(1).optional();
const text = (max: number) => z.string().trim().max(max, `Use at most ${max} characters.`);

export const CreateStudentRequestInput = z.object({
  itemId: uuid,
  quantity: z.number().int().min(1, 'Enter how many, 1 or more.'),
  reason: text(500).min(1, 'Write a reason.'),
});

export const ApproveInput = z.object({ version });

export const RejectInput = z.object({
  version,
  note: text(500).min(1, 'Write a short note the student can see.'),
});

export const StudentStepInput = z.object({ version });

/** Four handover photos by position. All four are checked by the service so the message can name the missing ones. */
export const HandOverInput = z.object({
  version,
  photos: z
    .object({
      FRONT: uuid.optional(),
      BACK: uuid.optional(),
      LEFT: uuid.optional(),
      RIGHT: uuid.optional(),
    })
    .strict(),
});

export const AcceptReturnInput = z.object({
  version,
  photoId: uuid,
  note: text(500).optional(),
});

export const ReturnProblemInput = z.object({
  version,
  reason: z.enum(['MISSING', 'DAMAGED']),
  note: text(500).min(1, 'Write what is missing or damaged.'),
  photoId: uuid,
});

export const BorrowingListQuery = z.object({
  view: z.enum(['handover', 'awaiting', 'returns']),
});
