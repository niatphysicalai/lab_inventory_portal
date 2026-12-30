import { describe, expect, it } from 'vitest';
import { INVENTORY_STATUSES, type InventoryStatus } from '@/contracts/domain/enums';
import { DomainError } from '@/domain/errors';
import {
  TRANSITIONS,
  applyTransition,
  type Actor,
  type AllocationSnapshot,
  type LabSnapshot,
  type TransitionInput,
} from '@/domain/inventory/transitions';

const CM = 'u-cm';
const LA_A = 'u-la-a';
const LA_B = 'u-la-b';
const INS = 'u-ins';
const STU = 'u-stu';
const STU2 = 'u-stu2';

const cm: Actor = { userId: CM, role: 'CENTRAL_MANAGER', labIds: 'ALL' };
const laA: Actor = { userId: LA_A, role: 'LAB_ASSOCIATE', labIds: ['lab-a'] };
const laB: Actor = { userId: LA_B, role: 'LAB_ASSOCIATE', labIds: ['lab-b'] };
const ins: Actor = { userId: INS, role: 'INSTRUCTOR', labIds: ['lab-a', 'lab-b'] };
const stu: Actor = { userId: STU, role: 'STUDENT', labIds: ['lab-a'] };
const stu2: Actor = { userId: STU2, role: 'STUDENT', labIds: ['lab-a'] };

const lab = (id: string, la: string | null, over: Partial<LabSnapshot> = {}): LabSnapshot => ({
  id,
  name: id === 'lab-a' ? 'Lab A' : 'Lab B',
  lifecycle: 'ACTIVE',
  labAssociateId: la,
  instructorId: INS,
  ...over,
});
const labA = lab('lab-a', LA_A);
const labB = lab('lab-b', LA_B);

const alloc = (over: Partial<AllocationSnapshot>): AllocationSnapshot => ({
  id: 'al-1',
  itemId: 'it-1',
  quantity: 10,
  status: 'WITH_CENTRAL_MANAGER',
  responsibleUserId: CM,
  labId: null,
  destinationLabId: null,
  shipmentId: null,
  studentRequestId: null,
  studentId: null,
  ...over,
});

function expectError(input: TransitionInput, code: string) {
  try {
    applyTransition(input);
  } catch (e) {
    expect(e).toBeInstanceOf(DomainError);
    expect((e as DomainError).code).toBe(code);
    return e as DomainError;
  }
  throw new Error(`expected ${code}`);
}

/** One valid input per table row (T-01 – T-17). */
const VALID: Record<keyof typeof TRANSITIONS, TransitionInput> = {
  SHIP_TO_LAB: {
    action: 'SHIP_TO_LAB',
    actor: cm,
    allocation: alloc({}),
    quantity: 4,
    targetLab: labA,
    shipment: { id: 'sh-1', kind: 'CENTRAL_TO_LAB' },
  },
  ACCEPT_SHIPMENT: {
    action: 'ACCEPT_SHIPMENT',
    actor: laA,
    allocation: alloc({ status: 'IN_TRANSIT', destinationLabId: 'lab-a', shipmentId: 'sh-1' }),
    quantity: 10,
    targetLab: labA,
    shipment: { id: 'sh-1', kind: 'CENTRAL_TO_LAB' },
  },
  ACCEPT_TRANSFER: {
    action: 'ACCEPT_TRANSFER',
    actor: laB,
    allocation: alloc({
      status: 'IN_TRANSIT',
      responsibleUserId: LA_A,
      labId: 'lab-a',
      destinationLabId: 'lab-b',
      shipmentId: 'sh-2',
    }),
    quantity: 10,
    sourceLab: labA,
    targetLab: labB,
    shipment: { id: 'sh-2', kind: 'LAB_TO_LAB' },
  },
  ACCEPT_HANDBACK: {
    action: 'ACCEPT_HANDBACK',
    actor: cm,
    allocation: alloc({
      status: 'IN_TRANSIT',
      responsibleUserId: LA_A,
      labId: 'lab-a',
      shipmentId: 'sh-3',
    }),
    quantity: 10,
    sourceLab: lab('lab-a', LA_A, { lifecycle: 'CLOSING' }),
    shipment: { id: 'sh-3', kind: 'LAB_HANDBACK' },
  },
  FLAG_ON_RECEIPT: {
    action: 'FLAG_ON_RECEIPT',
    actor: laA,
    allocation: alloc({ status: 'IN_TRANSIT', destinationLabId: 'lab-a', shipmentId: 'sh-1' }),
    quantity: 10,
    evidence: { note: 'Box crushed' },
    targetLab: labA,
    shipment: { id: 'sh-1', kind: 'CENTRAL_TO_LAB' },
  },
  APPROVE_FOR_STUDENT: {
    action: 'APPROVE_FOR_STUDENT',
    actor: ins,
    allocation: alloc({ status: 'IN_LAB', responsibleUserId: LA_A, labId: 'lab-a' }),
    quantity: 2,
    sourceLab: labA,
    studentRequest: { id: 'rq-1', studentId: STU, labId: 'lab-a' },
  },
  START_TRANSFER: {
    action: 'START_TRANSFER',
    actor: cm,
    allocation: alloc({ status: 'IN_LAB', responsibleUserId: LA_A, labId: 'lab-a' }),
    quantity: 3,
    sourceLab: labA,
    targetLab: labB,
    shipment: { id: 'sh-2', kind: 'LAB_TO_LAB' },
  },
  SHIP_HANDBACK: {
    action: 'SHIP_HANDBACK',
    actor: laA,
    allocation: alloc({ status: 'IN_LAB', responsibleUserId: LA_A, labId: 'lab-a' }),
    quantity: 10,
    sourceLab: lab('lab-a', LA_A, { lifecycle: 'CLOSING' }),
    shipment: { id: 'sh-3', kind: 'LAB_HANDBACK' },
  },
  HAND_OVER: {
    action: 'HAND_OVER',
    actor: laA,
    allocation: alloc({
      status: 'RESERVED_FOR_STUDENT',
      responsibleUserId: LA_A,
      labId: 'lab-a',
      studentId: STU,
      studentRequestId: 'rq-1',
    }),
    quantity: 10,
    evidence: { photoId: 'ph-1' },
    sourceLab: labA,
  },
  STUDENT_ACCEPT: {
    action: 'STUDENT_ACCEPT',
    actor: stu,
    allocation: alloc({
      status: 'HANDED_OVER',
      responsibleUserId: LA_A,
      labId: 'lab-a',
      studentId: STU,
      studentRequestId: 'rq-1',
    }),
    quantity: 10,
  },
  START_RETURN: {
    action: 'START_RETURN',
    actor: stu,
    allocation: alloc({
      status: 'WITH_STUDENT',
      responsibleUserId: STU,
      labId: 'lab-a',
      studentId: STU,
      studentRequestId: 'rq-1',
    }),
    quantity: 10,
  },
  ACCEPT_RETURN: {
    action: 'ACCEPT_RETURN',
    actor: laA,
    allocation: alloc({
      status: 'RETURNED',
      responsibleUserId: STU,
      labId: 'lab-a',
      studentId: STU,
      studentRequestId: 'rq-1',
    }),
    quantity: 10,
    evidence: { photoId: 'ph-2' },
    sourceLab: labA,
  },
  SHIP_TRANSFER: {
    action: 'SHIP_TRANSFER',
    actor: laA,
    allocation: alloc({
      status: 'RESERVED_FOR_TRANSFER',
      responsibleUserId: LA_A,
      labId: 'lab-a',
      destinationLabId: 'lab-b',
      shipmentId: 'sh-2',
    }),
    quantity: 10,
    sourceLab: labA,
    shipment: { id: 'sh-2', kind: 'LAB_TO_LAB' },
  },
  PREPARE_FOR_CENTRAL: {
    action: 'PREPARE_FOR_CENTRAL',
    actor: laA,
    allocation: alloc({ status: 'IN_LAB', responsibleUserId: LA_A, labId: 'lab-a' }),
    quantity: 3,
    sourceLab: labA,
    shipment: { id: 'sh-3', kind: 'LAB_TO_CENTRAL' },
  },
  SHIP_TO_CENTRAL: {
    action: 'SHIP_TO_CENTRAL',
    actor: laA,
    allocation: alloc({
      status: 'RESERVED_FOR_TRANSFER',
      responsibleUserId: LA_A,
      labId: 'lab-a',
      shipmentId: 'sh-3',
    }),
    quantity: 3,
    sourceLab: labA,
    shipment: { id: 'sh-3', kind: 'LAB_TO_CENTRAL' },
  },
  ACCEPT_FROM_LAB: {
    action: 'ACCEPT_FROM_LAB',
    actor: cm,
    allocation: alloc({
      status: 'IN_TRANSIT',
      responsibleUserId: LA_A,
      labId: 'lab-a',
      shipmentId: 'sh-3',
    }),
    quantity: 3,
    sourceLab: labA,
    shipment: { id: 'sh-3', kind: 'LAB_TO_CENTRAL' },
  },
  CANCEL_HANDOVER: {
    action: 'CANCEL_HANDOVER',
    actor: laA,
    allocation: alloc({
      status: 'HANDED_OVER',
      responsibleUserId: LA_A,
      labId: 'lab-a',
      studentId: STU,
      studentRequestId: 'rq-1',
    }),
    quantity: 10,
    evidence: { note: 'Student walked away without accepting' },
    sourceLab: labA,
  },
};

/** Expected responsible person after each transition (PRD §4 / STATE_TRANSITIONS §6). */
const EXPECTED_HOLDER: Record<keyof typeof TRANSITIONS, string> = {
  SHIP_TO_LAB: CM, // sender keeps it
  ACCEPT_SHIPMENT: LA_A,
  ACCEPT_TRANSFER: LA_B,
  ACCEPT_HANDBACK: CM,
  FLAG_ON_RECEIPT: CM, // stays with the sender
  APPROVE_FOR_STUDENT: LA_A,
  START_TRANSFER: LA_A,
  SHIP_HANDBACK: LA_A,
  HAND_OVER: LA_A,
  STUDENT_ACCEPT: STU,
  START_RETURN: STU,
  ACCEPT_RETURN: LA_A,
  SHIP_TRANSFER: LA_A,
  PREPARE_FOR_CENTRAL: LA_A, // D-030: the campus keeps it until the Central Manager accepts
  SHIP_TO_CENTRAL: LA_A,
  ACCEPT_FROM_LAB: CM,
  CANCEL_HANDOVER: LA_A,
};

describe('transition table', () => {
  it('covers exactly T-01 – T-17 and only the nine approved statuses', () => {
    const ids = Object.values(TRANSITIONS)
      .map((r) => r.id)
      .sort();
    expect(ids).toEqual([
      'T-01',
      'T-02',
      'T-03',
      'T-04',
      'T-05',
      'T-06',
      'T-07',
      'T-08',
      'T-09',
      'T-10',
      'T-11',
      'T-12',
      'T-13',
      'T-14',
      'T-15',
      'T-16',
      'T-17',
    ]);
    for (const r of Object.values(TRANSITIONS)) {
      expect(INVENTORY_STATUSES).toContain(r.from);
      expect(INVENTORY_STATUSES).toContain(r.to);
    }
  });

  it('defines no way out of Flagged (Q-02 undefined, never invented)', () => {
    expect(Object.values(TRANSITIONS).some((r) => r.from === 'FLAGGED')).toBe(false);
  });

  it('moves responsibility only on acceptance (T-02, T-03, T-04, T-10, T-12)', () => {
    const toActor = Object.values(TRANSITIONS)
      .filter((r) => r.responsibility === 'TO_ACTOR')
      .map((r) => r.id)
      .sort();
    expect(toActor).toEqual(['T-02', 'T-03', 'T-04', 'T-10', 'T-12', 'T-16']);
  });

  for (const [action, input] of Object.entries(VALID) as [
    keyof typeof TRANSITIONS,
    TransitionInput,
  ][]) {
    it(`${TRANSITIONS[action].id} ${action}: valid input gives the expected status, holder and history`, () => {
      const out = applyTransition(input);
      expect(out.placement.status).toBe(TRANSITIONS[action].to);
      expect(out.placement.responsibleUserId).toBe(EXPECTED_HOLDER[action]);
      expect(out.history.eventType).toBe(TRANSITIONS[action].event);
      expect(out.history.fromStatus).toBe(TRANSITIONS[action].from);
      expect(out.history.toStatus).toBe(TRANSITIONS[action].to);
      expect(out.history.fromResponsibleId).toBe(input.allocation.responsibleUserId);
      expect(out.history.toResponsibleId).toBe(EXPECTED_HOLDER[action]);
      expect(out.history.quantity).toBe(input.quantity);
    });

    it(`${TRANSITIONS[action].id} ${action}: refused from every other status`, () => {
      for (const status of INVENTORY_STATUSES.filter((s) => s !== TRANSITIONS[action].from)) {
        const code =
          action === 'START_TRANSFER' &&
          ['RESERVED_FOR_STUDENT', 'HANDED_OVER', 'WITH_STUDENT', 'RETURNED'].includes(status)
            ? 'ITEM_WITH_STUDENT'
            : 'TRANSITION_NOT_ALLOWED';
        expectError(
          { ...input, allocation: { ...input.allocation, status: status as InventoryStatus } },
          code,
        );
      }
    });

    it(`${TRANSITIONS[action].id} ${action}: refused for every other role`, () => {
      const roles = ['CENTRAL_MANAGER', 'LAB_ASSOCIATE', 'INSTRUCTOR', 'STUDENT'] as const;
      for (const role of roles) {
        if (role === input.actor.role) continue;
        if (action === 'FLAG_ON_RECEIPT' && role === 'CENTRAL_MANAGER') continue; // CM is the receiver of hand-backs
        expectError({ ...input, actor: { ...input.actor, role } }, 'FORBIDDEN');
      }
    });

    it(`${TRANSITIONS[action].id} ${action}: refuses zero, fractional and too-large quantities`, () => {
      for (const q of [0, -1, 1.5, input.allocation.quantity + 1])
        expectError({ ...input, quantity: q }, 'VALIDATION_FAILED');
    });
  }
});

describe('actor, lab, evidence and lifecycle checks', () => {
  it('only the Lab Manager of the destination lab can accept (wrong lab → FORBIDDEN)', () => {
    expectError({ ...VALID.ACCEPT_SHIPMENT, actor: laB }, 'FORBIDDEN');
    // Same person id but not assigned to the lab in their context → refused (scope from the session only).
    expectError({ ...VALID.ACCEPT_SHIPMENT, actor: { ...laA, labIds: [] } }, 'FORBIDDEN');
  });

  it('receipt must match the shipment and its kind', () => {
    expectError(
      { ...VALID.ACCEPT_SHIPMENT, shipment: { id: 'other', kind: 'CENTRAL_TO_LAB' } },
      'TRANSITION_NOT_ALLOWED',
    );
    expectError(
      { ...VALID.ACCEPT_SHIPMENT, shipment: { id: 'sh-1', kind: 'LAB_TO_LAB' } },
      'TRANSITION_NOT_ALLOWED',
    );
    expectError({ ...VALID.ACCEPT_HANDBACK, sourceLab: labA }, 'LAB_NOT_CLOSING');
  });

  it('a flag needs a note; a photo is optional; the sender stays responsible', () => {
    expectError({ ...VALID.FLAG_ON_RECEIPT, evidence: { note: '   ' } }, 'NOTE_REQUIRED');
    const out = applyTransition({
      ...VALID.FLAG_ON_RECEIPT,
      evidence: { note: 'x', photoId: 'ph-9' },
    });
    expect(out.history.photoId).toBe('ph-9');
    expect(out.placement.responsibleUserId).toBe(CM);
  });

  it('hand-back flags are made by the Central Manager and stay with the Lab Manager', () => {
    const input: TransitionInput = {
      ...VALID.ACCEPT_HANDBACK,
      action: 'FLAG_ON_RECEIPT',
      evidence: { note: 'Missing' },
    };
    const out = applyTransition(input);
    expect(out.placement).toMatchObject({
      status: 'FLAGGED',
      responsibleUserId: LA_A,
      labId: 'lab-a',
    });
    expectError({ ...input, actor: laA }, 'FORBIDDEN');
  });

  it('hand-over and return need a photo', () => {
    expectError({ ...VALID.HAND_OVER, evidence: {} }, 'PHOTO_REQUIRED');
    expectError({ ...VALID.ACCEPT_RETURN, evidence: { photoId: null } }, 'PHOTO_REQUIRED');
  });

  it('only the current holder can ship, hand over or start a return', () => {
    expectError(
      {
        ...VALID.SHIP_HANDBACK,
        allocation: { ...VALID.SHIP_HANDBACK.allocation, responsibleUserId: LA_B },
      },
      'FORBIDDEN',
    );
    expectError({ ...VALID.START_RETURN, actor: stu2 }, 'FORBIDDEN');
    expectError({ ...VALID.STUDENT_ACCEPT, actor: stu2 }, 'FORBIDDEN');
  });

  it('shipments and transfers go only to an Active lab with a Lab Manager (Q-27 decision)', () => {
    expectError(
      { ...VALID.SHIP_TO_LAB, targetLab: lab('lab-a', LA_A, { lifecycle: 'CLOSING' }) },
      'LAB_NOT_ACTIVE',
    );
    expectError(
      { ...VALID.SHIP_TO_LAB, targetLab: lab('lab-a', LA_A, { lifecycle: 'DEACTIVATED' }) },
      'LAB_NOT_ACTIVE',
    );
    expectError({ ...VALID.SHIP_TO_LAB, targetLab: lab('lab-a', null) }, 'TRANSITION_NOT_ALLOWED');
    expectError(
      { ...VALID.START_TRANSFER, targetLab: lab('lab-b', null) },
      'TRANSITION_NOT_ALLOWED',
    );
    expectError({ ...VALID.START_TRANSFER, targetLab: labA }, 'TRANSITION_NOT_ALLOWED');
    expectError(
      { ...VALID.START_TRANSFER, sourceLab: lab('lab-a', LA_A, { lifecycle: 'CLOSING' }) },
      'LAB_NOT_ACTIVE',
    );
  });

  it('hand-back shipping needs a Closing lab', () => {
    expectError({ ...VALID.SHIP_HANDBACK, sourceLab: labA }, 'LAB_NOT_CLOSING');
  });

  it('student-held or student-reserved stock can never be transferred (PRD §4 p.4)', () => {
    for (const status of [
      'RESERVED_FOR_STUDENT',
      'HANDED_OVER',
      'WITH_STUDENT',
      'RETURNED',
    ] as const) {
      const err = expectError(
        { ...VALID.START_TRANSFER, allocation: { ...VALID.START_TRANSFER.allocation, status } },
        'ITEM_WITH_STUDENT',
      );
      expect(err.message).toMatch(/can't be moved to another lab/);
    }
  });

  it('Instructor approval needs the lab Instructor and an Active lab', () => {
    expectError(
      { ...VALID.APPROVE_FOR_STUDENT, actor: { ...ins, userId: 'someone-else' } },
      'FORBIDDEN',
    );
    expectError(
      { ...VALID.APPROVE_FOR_STUDENT, sourceLab: lab('lab-a', LA_A, { lifecycle: 'CLOSING' }) },
      'LAB_NOT_ACTIVE',
    );
    expectError(
      {
        ...VALID.APPROVE_FOR_STUDENT,
        studentRequest: { id: 'rq', studentId: STU, labId: 'lab-b' },
      },
      'TRANSITION_NOT_ALLOWED',
    );
  });

  it('a partial quantity is allowed and reported in the history line', () => {
    const out = applyTransition({ ...VALID.SHIP_TO_LAB, quantity: 1 });
    expect(out.history.quantity).toBe(1);
    expect(out.placement).toMatchObject({
      status: 'IN_TRANSIT',
      destinationLabId: 'lab-a',
      labId: null,
      shipmentId: 'sh-1',
    });
  });

  it('is pure: the same input always gives the same output', () => {
    expect(applyTransition(VALID.START_TRANSFER)).toEqual(applyTransition(VALID.START_TRANSFER));
  });
});
