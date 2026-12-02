import { describe, expect, it } from 'vitest';
import {
  INVENTORY_STATUSES,
  INVENTORY_STATUS_LABEL,
  LAB_LIFECYCLE_LABEL,
  ROLE_LABEL,
} from '@/contracts/domain/enums';
import { PERMISSIONS, ROLE_PERMISSIONS, roleHasPermission } from '@/contracts/auth/permissions';
import { ApiErrorSchema, ERROR_CODES, ERROR_HTTP_STATUS, ListQuery } from '@/contracts/api/common';
import { ReceiptLine } from '@/contracts/api/shipments';
import { StartTransferRequest } from '@/contracts/api/transfers';

const UUID_A = '0193a1b2-0000-7000-8000-000000000001';
const UUID_B = '0193a1b2-0000-7000-8000-000000000002';

describe('domain enums match the PRD exactly', () => {
  it('has exactly the nine PRD inventory statuses with exact labels (PRD §4)', () => {
    expect(INVENTORY_STATUSES).toHaveLength(9);
    expect(Object.values(INVENTORY_STATUS_LABEL)).toEqual([
      'With Central Manager',
      'In transit',
      'In lab',
      'Reserved for student',
      'Handed over',
      'With student',
      'Returned',
      'Reserved for transfer',
      'Flagged',
    ]);
  });

  it('uses the PRD role names', () => {
    expect(Object.values(ROLE_LABEL)).toEqual([
      'Central Manager',
      'Lab Associate',
      'Instructor',
      'Student',
    ]);
  });

  it('keeps the lab lifecycle separate (FR-03)', () => {
    expect(Object.values(LAB_LIFECYCLE_LABEL)).toEqual(['Active', 'Closing', 'Deactivated']);
  });
});

describe('role permissions', () => {
  it('only references declared permissions', () => {
    for (const perms of Object.values(ROLE_PERMISSIONS)) {
      for (const p of perms) expect(PERMISSIONS).toContain(p);
    }
  });

  it('reserves CM-only actions for the Central Manager', () => {
    const cmOnly = [
      'lab.create',
      'lab.deactivate',
      'staff.create',
      'stock.import',
      'shipment.create',
      'transfer.start',
      'transferRequest.decide',
      'checklist.edit',
      'problems.read',
      'handback.receive',
    ] as const;
    for (const p of cmOnly) {
      expect(roleHasPermission('CENTRAL_MANAGER', p)).toBe(true);
      expect(roleHasPermission('LAB_ASSOCIATE', p)).toBe(false);
      expect(roleHasPermission('INSTRUCTOR', p)).toBe(false);
      expect(roleHasPermission('STUDENT', p)).toBe(false);
    }
  });

  it('does not let students raise transfer requests (FR-10)', () => {
    expect(roleHasPermission('STUDENT', 'transferRequest.create')).toBe(false);
  });

  it('lets only the Instructor decide student requests (FR-13)', () => {
    expect(roleHasPermission('INSTRUCTOR', 'studentRequest.decide')).toBe(true);
    expect(roleHasPermission('CENTRAL_MANAGER', 'studentRequest.decide')).toBe(false);
    expect(roleHasPermission('LAB_ASSOCIATE', 'studentRequest.decide')).toBe(false);
  });
});

describe('API common contracts', () => {
  it('maps every error code to an HTTP status', () => {
    for (const code of ERROR_CODES) expect(ERROR_HTTP_STATUS[code]).toBeGreaterThanOrEqual(400);
  });

  it('validates the error envelope', () => {
    const ok = ApiErrorSchema.safeParse({
      error: { code: 'ITEM_CHANGED', message: 'This item has changed.', requestId: 'r1' },
    });
    expect(ok.success).toBe(true);
  });

  it('defaults and caps pagination', () => {
    expect(ListQuery.parse({})).toMatchObject({ page: 1, pageSize: 25 });
    expect(ListQuery.safeParse({ pageSize: 101 }).success).toBe(false);
  });
});

describe('movement contracts', () => {
  it('requires a reason and note when items are flagged (FR-09)', () => {
    const base = { shipmentLineId: UUID_A, quantityAccepted: 3 };
    expect(ReceiptLine.safeParse({ ...base, quantityFlagged: 0 }).success).toBe(true);
    expect(ReceiptLine.safeParse({ ...base, quantityFlagged: 1 }).success).toBe(false);
    expect(
      ReceiptLine.safeParse({
        ...base,
        quantityFlagged: 1,
        flagReason: 'DAMAGED',
        flagNote: 'Cracked casing',
      }).success,
    ).toBe(true);
  });

  it('refuses a transfer to the same lab', () => {
    const line = { allocationId: UUID_B, expectedVersion: 1, quantity: 1 };
    expect(
      StartTransferRequest.safeParse({ fromLabId: UUID_A, toLabId: UUID_A, lines: [line] }).success,
    ).toBe(false);
    expect(
      StartTransferRequest.safeParse({ fromLabId: UUID_A, toLabId: UUID_B, lines: [line] }).success,
    ).toBe(true);
  });
});
