/**
 * The inventory state machine (SYSTEM_ARCHITECTURE §5, docs/product/STATE_TRANSITIONS.md §2.1).
 *
 * One declarative table (T-01 – T-13) plus one pure function, `applyTransition`, that every service calls
 * before it writes `allocations.status`. It validates actor role, lab assignment, current status, current
 * responsible person, quantity, evidence and lab lifecycle, and returns the new placement plus the
 * history line to write. It performs no I/O; locking, version checks and writing belong to the services.
 *
 * Deliberately NOT in the table (undefined product rules, never invented):
 * - leaving Flagged (Q-02); cancel or recall of shipments and transfers (Q-35);
 * - a status change after an audit Missing or a bad return (Q-03).
 */
import {
  INVENTORY_STATUS_LABEL,
  NON_TRANSFERABLE_STATUSES,
  type HistoryEventType,
  type InventoryStatus,
  type LabLifecycle,
  type Role,
  type ShipmentKind,
} from '@/contracts/domain/enums';
import { DomainError } from '@/domain/errors';

/** Who is acting, taken only from the authenticated context (never from request input). */
export interface Actor {
  userId: string;
  role: Role;
  /** 'ALL' for the Central Manager; otherwise the labs the person is assigned to. */
  labIds: readonly string[] | 'ALL';
}

export interface AllocationSnapshot {
  id: string;
  itemId: string;
  quantity: number;
  status: InventoryStatus;
  responsibleUserId: string;
  labId: string | null;
  destinationLabId: string | null;
  shipmentId: string | null;
  studentRequestId: string | null;
  studentId: string | null;
}

export interface LabSnapshot {
  id: string;
  name: string;
  lifecycle: LabLifecycle;
  labAssociateId: string | null;
  instructorId: string | null;
}

export type TransitionAction =
  | 'SHIP_TO_LAB'
  | 'ACCEPT_SHIPMENT'
  | 'ACCEPT_TRANSFER'
  | 'ACCEPT_HANDBACK'
  | 'FLAG_ON_RECEIPT'
  | 'APPROVE_FOR_STUDENT'
  | 'START_TRANSFER'
  | 'SHIP_HANDBACK'
  | 'HAND_OVER'
  | 'STUDENT_ACCEPT'
  | 'START_RETURN'
  | 'ACCEPT_RETURN'
  | 'SHIP_TRANSFER'
  | 'PREPARE_FOR_CENTRAL'
  | 'SHIP_TO_CENTRAL'
  | 'ACCEPT_FROM_LAB'
  | 'CANCEL_HANDOVER';

export interface TransitionRule {
  id: string;
  action: TransitionAction;
  /** 'RECEIVER' = the receiving Lab Associate, or the Central Manager for a hand-back (T-05). */
  actor: Role | 'RECEIVER';
  from: InventoryStatus;
  to: InventoryStatus;
  event: HistoryEventType;
  /** KEEP: the current holder stays responsible (sender until acceptance). */
  responsibility: 'KEEP' | 'TO_ACTOR';
  /** The actor must be the current responsible person. */
  actorMustHold: boolean;
  photo: 'REQUIRED' | 'OPTIONAL' | 'NONE';
  note: 'REQUIRED' | 'NONE';
  /** Receipt actions apply only to these shipment kinds. */
  shipmentKinds?: readonly ShipmentKind[];
  prd: string;
}

export const TRANSITIONS: Readonly<Record<TransitionAction, TransitionRule>> = {
  SHIP_TO_LAB: {
    id: 'T-01',
    action: 'SHIP_TO_LAB',
    actor: 'CENTRAL_MANAGER',
    from: 'WITH_CENTRAL_MANAGER',
    to: 'IN_TRANSIT',
    event: 'SHIPMENT_SENT',
    responsibility: 'KEEP',
    actorMustHold: true,
    photo: 'NONE',
    note: 'NONE',
    prd: 'FR-08, W2.2',
  },
  ACCEPT_SHIPMENT: {
    id: 'T-02',
    action: 'ACCEPT_SHIPMENT',
    actor: 'LAB_ASSOCIATE',
    from: 'IN_TRANSIT',
    to: 'IN_LAB',
    event: 'ACCEPTED',
    responsibility: 'TO_ACTOR',
    actorMustHold: false,
    photo: 'NONE',
    note: 'NONE',
    shipmentKinds: ['CENTRAL_TO_LAB'],
    prd: 'FR-09, W2.3–4',
  },
  ACCEPT_TRANSFER: {
    id: 'T-03',
    action: 'ACCEPT_TRANSFER',
    actor: 'LAB_ASSOCIATE',
    from: 'IN_TRANSIT',
    to: 'IN_LAB',
    event: 'ACCEPTED',
    responsibility: 'TO_ACTOR',
    actorMustHold: false,
    photo: 'NONE',
    note: 'NONE',
    shipmentKinds: ['LAB_TO_LAB'],
    prd: 'FR-11, W5.4–5',
  },
  ACCEPT_HANDBACK: {
    id: 'T-04',
    action: 'ACCEPT_HANDBACK',
    actor: 'CENTRAL_MANAGER',
    from: 'IN_TRANSIT',
    to: 'WITH_CENTRAL_MANAGER',
    event: 'ACCEPTED',
    responsibility: 'TO_ACTOR',
    actorMustHold: false,
    photo: 'NONE',
    note: 'NONE',
    shipmentKinds: ['LAB_HANDBACK'],
    prd: 'FR-03, FR-09, W8.4',
  },
  FLAG_ON_RECEIPT: {
    id: 'T-05',
    action: 'FLAG_ON_RECEIPT',
    actor: 'RECEIVER',
    from: 'IN_TRANSIT',
    to: 'FLAGGED',
    event: 'FLAGGED',
    responsibility: 'KEEP',
    actorMustHold: false,
    photo: 'OPTIONAL',
    note: 'REQUIRED',
    shipmentKinds: ['CENTRAL_TO_LAB', 'LAB_TO_LAB', 'LAB_HANDBACK', 'LAB_TO_CENTRAL'],
    prd: 'FR-09, §10 p.16, W8.4',
  },
  APPROVE_FOR_STUDENT: {
    id: 'T-06',
    action: 'APPROVE_FOR_STUDENT',
    actor: 'INSTRUCTOR',
    from: 'IN_LAB',
    to: 'RESERVED_FOR_STUDENT',
    event: 'REQUEST_APPROVED_RESERVED',
    responsibility: 'KEEP',
    actorMustHold: false,
    photo: 'NONE',
    note: 'NONE',
    prd: 'FR-13, §4 p.4',
  },
  START_TRANSFER: {
    id: 'T-07',
    action: 'START_TRANSFER',
    actor: 'CENTRAL_MANAGER',
    from: 'IN_LAB',
    to: 'RESERVED_FOR_TRANSFER',
    event: 'TRANSFER_STARTED',
    responsibility: 'KEEP',
    actorMustHold: false,
    photo: 'NONE',
    note: 'NONE',
    prd: 'FR-11, W5.2, §4 p.4',
  },
  SHIP_HANDBACK: {
    id: 'T-08',
    action: 'SHIP_HANDBACK',
    actor: 'LAB_ASSOCIATE',
    from: 'IN_LAB',
    to: 'IN_TRANSIT',
    event: 'HANDBACK_SHIPPED',
    responsibility: 'KEEP',
    actorMustHold: true,
    photo: 'NONE',
    note: 'NONE',
    prd: 'FR-03, W8.3',
  },
  HAND_OVER: {
    id: 'T-09',
    action: 'HAND_OVER',
    actor: 'LAB_ASSOCIATE',
    from: 'RESERVED_FOR_STUDENT',
    to: 'HANDED_OVER',
    event: 'HANDED_OVER',
    responsibility: 'KEEP',
    actorMustHold: true,
    photo: 'REQUIRED',
    note: 'NONE',
    prd: 'FR-14, W3.3',
  },
  CANCEL_HANDOVER: {
    id: 'T-17',
    action: 'CANCEL_HANDOVER',
    actor: 'LAB_ASSOCIATE',
    from: 'HANDED_OVER',
    to: 'IN_LAB',
    event: 'RETURN_ACCEPTED',
    responsibility: 'KEEP',
    actorMustHold: true,
    photo: 'NONE',
    note: 'REQUIRED',
    prd: 'FR-14 handover cancel',
  },
  STUDENT_ACCEPT: {
    id: 'T-10',
    action: 'STUDENT_ACCEPT',
    actor: 'STUDENT',
    from: 'HANDED_OVER',
    to: 'WITH_STUDENT',
    event: 'STUDENT_ACCEPTED',
    responsibility: 'TO_ACTOR',
    actorMustHold: false,
    photo: 'NONE',
    note: 'NONE',
    prd: 'FR-14, W3.4',
  },
  START_RETURN: {
    id: 'T-11',
    action: 'START_RETURN',
    actor: 'STUDENT',
    from: 'WITH_STUDENT',
    to: 'RETURNED',
    event: 'RETURN_STARTED',
    responsibility: 'KEEP',
    actorMustHold: true,
    photo: 'NONE',
    note: 'NONE',
    prd: 'FR-15, W4.1',
  },
  ACCEPT_RETURN: {
    id: 'T-12',
    action: 'ACCEPT_RETURN',
    actor: 'LAB_ASSOCIATE',
    from: 'RETURNED',
    to: 'IN_LAB',
    event: 'RETURN_ACCEPTED',
    responsibility: 'TO_ACTOR',
    actorMustHold: false,
    photo: 'REQUIRED',
    note: 'NONE',
    prd: 'FR-15, W4.2–3',
  },
  SHIP_TRANSFER: {
    id: 'T-13',
    action: 'SHIP_TRANSFER',
    actor: 'LAB_ASSOCIATE',
    from: 'RESERVED_FOR_TRANSFER',
    to: 'IN_TRANSIT',
    event: 'TRANSFER_SHIPPED',
    responsibility: 'KEEP',
    actorMustHold: true,
    photo: 'NONE',
    note: 'NONE',
    prd: 'FR-11, W5.3',
  },
  // D-030: the Central Manager asks a campus for items; the campus Lab Manager prepares and ships them.
  PREPARE_FOR_CENTRAL: {
    id: 'T-14',
    action: 'PREPARE_FOR_CENTRAL',
    actor: 'LAB_ASSOCIATE',
    from: 'IN_LAB',
    to: 'RESERVED_FOR_TRANSFER',
    event: 'PREPARED_FOR_CENTRAL',
    responsibility: 'KEEP',
    actorMustHold: true,
    photo: 'NONE',
    note: 'NONE',
    prd: 'D-030 (extension: Central Manager request)',
  },
  SHIP_TO_CENTRAL: {
    id: 'T-15',
    action: 'SHIP_TO_CENTRAL',
    actor: 'LAB_ASSOCIATE',
    from: 'RESERVED_FOR_TRANSFER',
    to: 'IN_TRANSIT',
    event: 'SHIPPED_TO_CENTRAL',
    responsibility: 'KEEP',
    actorMustHold: true,
    photo: 'NONE',
    note: 'NONE',
    shipmentKinds: ['LAB_TO_CENTRAL'],
    prd: 'D-030 (extension: Central Manager request)',
  },
  ACCEPT_FROM_LAB: {
    id: 'T-16',
    action: 'ACCEPT_FROM_LAB',
    actor: 'CENTRAL_MANAGER',
    from: 'IN_TRANSIT',
    to: 'WITH_CENTRAL_MANAGER',
    event: 'ACCEPTED',
    responsibility: 'TO_ACTOR',
    actorMustHold: false,
    photo: 'NONE',
    note: 'NONE',
    shipmentKinds: ['LAB_TO_CENTRAL'],
    prd: 'D-030 (extension: Central Manager request); receipt rules as FR-09',
  },
};

export interface TransitionInput {
  action: TransitionAction;
  actor: Actor;
  allocation: AllocationSnapshot;
  /** Units this action applies to (1 … allocation.quantity). A smaller number splits the allocation. */
  quantity: number;
  evidence?: { photoId?: string | null; note?: string | null };
  /** The lab the allocation is in now (allocation.labId), when it has one. */
  sourceLab?: LabSnapshot | null;
  /** Destination for SHIP_TO_LAB / START_TRANSFER; the receiving lab for lab acceptances and flags. */
  targetLab?: LabSnapshot | null;
  /** The shipment record this action belongs to (shipping, receipt, transfers). */
  shipment?: { id: string; kind: ShipmentKind } | null;
  /** The approved borrowing request (T-06). */
  studentRequest?: { id: string; studentId: string; labId: string } | null;
}

export interface Placement {
  status: InventoryStatus;
  responsibleUserId: string;
  labId: string | null;
  destinationLabId: string | null;
  shipmentId: string | null;
  studentRequestId: string | null;
  studentId: string | null;
}

export interface TransitionHistory {
  eventType: HistoryEventType;
  quantity: number;
  fromStatus: InventoryStatus;
  toStatus: InventoryStatus;
  fromResponsibleId: string;
  toResponsibleId: string;
  fromLabId: string | null;
  toLabId: string | null;
  note: string | null;
  photoId: string | null;
  shipmentId: string | null;
  studentRequestId: string | null;
}

export interface TransitionOutcome {
  rule: TransitionRule;
  placement: Placement;
  history: TransitionHistory;
}

const ROLE_NAME: Record<Role, string> = {
  CENTRAL_MANAGER: 'Central Manager',
  LAB_ASSOCIATE: 'Lab Manager',
  INSTRUCTOR: 'Instructor',
  STUDENT: 'student',
};

export const inLabScope = (actor: Actor, labId: string | null | undefined): boolean =>
  !!labId && (actor.labIds === 'ALL' || actor.labIds.includes(labId));

const refuse = (message: string, action?: string): never => {
  throw new DomainError('TRANSITION_NOT_ALLOWED', message, action);
};
const forbid = (message: string): never => {
  throw new DomainError('FORBIDDEN', message);
};

function requireLab(lab: LabSnapshot | null | undefined, id: string | null, what: string) {
  if (!lab || !id || lab.id !== id) throw new DomainError('NOT_FOUND', `We couldn't find ${what}.`);
  return lab;
}

/** The receiving Lab Associate: assigned to the lab in their own context AND named on the lab. */
function requireLabAssociateOf(actor: Actor, lab: LabSnapshot) {
  if (
    actor.role !== 'LAB_ASSOCIATE' ||
    !inLabScope(actor, lab.id) ||
    lab.labAssociateId !== actor.userId
  )
    forbid(`Only the Lab Manager of ${lab.name} can do this.`);
}

function requireReceivable(target: LabSnapshot) {
  if (target.lifecycle !== 'ACTIVE')
    throw new DomainError(
      'LAB_NOT_ACTIVE',
      `${target.name} is not active, so it can't receive items.`,
      'Choose an active lab.',
    );
  // Q-27 (decided 2026-12-02): a lab can receive only when it has a Lab Associate to accept.
  if (!target.labAssociateId)
    refuse(
      `${target.name} has no Lab Manager to accept items.`,
      'Assign a Lab Manager to the lab first.',
    );
}

/**
 * Validates one transition and computes its result. Throws DomainError on any violation;
 * returns nothing partial. Pure and deterministic.
 */
export function applyTransition(input: TransitionInput): TransitionOutcome {
  const rule = TRANSITIONS[input.action];
  const { actor, allocation: a, quantity } = input;

  // 1. Role.
  if (rule.actor !== 'RECEIVER' && actor.role !== rule.actor)
    forbid(`Only the ${ROLE_NAME[rule.actor]} can do this.`);

  // 2. Current status. Items with or reserved for a student never move to another lab (PRD §4 p.4).
  if (a.status !== rule.from) {
    if (input.action === 'START_TRANSFER' && NON_TRANSFERABLE_STATUSES.includes(a.status))
      throw new DomainError(
        'ITEM_WITH_STUDENT',
        `This item is ${INVENTORY_STATUS_LABEL[a.status]}, so it can't be moved to another lab.`,
        'Choose items that are In lab.',
      );
    refuse(
      `This item is ${INVENTORY_STATUS_LABEL[a.status]} now, so this step isn't possible.`,
      'Refresh the page to see its current status.',
    );
  }

  // 3. Quantity.
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > a.quantity)
    throw new DomainError(
      'VALIDATION_FAILED',
      a.quantity === 1
        ? 'The quantity must be 1.'
        : `The quantity must be a whole number from 1 to ${a.quantity}.`,
    );

  // 4. Evidence.
  const photoId = input.evidence?.photoId ?? null;
  const note = input.evidence?.note?.trim() || null;
  if (rule.photo === 'REQUIRED' && !photoId)
    throw new DomainError(
      'PHOTO_REQUIRED',
      'A photo is needed to finish this step.',
      'Take a photo with the camera or choose an image file.',
    );
  if (rule.note === 'REQUIRED' && !note)
    throw new DomainError(
      'NOTE_REQUIRED',
      'Write a note saying what is missing or damaged.',
      'Add a short note, then try again.',
    );

  // 5. Current responsible person.
  if (rule.actorMustHold && a.responsibleUserId !== actor.userId)
    forbid('Only the person currently responsible for this item can do this.');

  // 6. Shipment kind for receipt actions.
  if (rule.shipmentKinds) {
    if (!input.shipment || a.shipmentId !== input.shipment.id)
      refuse('This item is not part of this shipment.');
    if (!rule.shipmentKinds.includes(input.shipment!.kind))
      refuse('This step does not apply to this kind of shipment.');
  }

  const keep = a.responsibleUserId;
  const base = {
    studentRequestId: null as string | null,
    studentId: null as string | null,
  };
  let placement: Placement;
  let fromLabId: string | null = a.labId;
  let toLabId: string | null;

  switch (input.action) {
    case 'SHIP_TO_LAB': {
      const target = requireLab(input.targetLab, input.targetLab?.id ?? null, 'the receiving lab');
      requireReceivable(target);
      if (!input.shipment) refuse('A shipment is needed to send items.');
      placement = {
        status: 'IN_TRANSIT',
        responsibleUserId: keep,
        labId: null,
        destinationLabId: target.id,
        shipmentId: input.shipment!.id,
        ...base,
      };
      fromLabId = null;
      toLabId = target.id;
      break;
    }
    case 'ACCEPT_SHIPMENT':
    case 'ACCEPT_TRANSFER': {
      const target = requireLab(input.targetLab, a.destinationLabId, 'the receiving lab');
      requireLabAssociateOf(actor, target);
      placement = {
        status: 'IN_LAB',
        responsibleUserId: actor.userId,
        labId: target.id,
        destinationLabId: null,
        shipmentId: null,
        ...base,
      };
      toLabId = target.id;
      break;
    }
    case 'ACCEPT_HANDBACK': {
      const source = requireLab(input.sourceLab, a.labId, 'the lab sending these items back');
      if (source.lifecycle !== 'CLOSING')
        throw new DomainError('LAB_NOT_CLOSING', `${source.name} is not closing.`);
      placement = {
        status: 'WITH_CENTRAL_MANAGER',
        responsibleUserId: actor.userId,
        labId: null,
        destinationLabId: null,
        shipmentId: null,
        ...base,
      };
      toLabId = null;
      break;
    }
    case 'FLAG_ON_RECEIPT': {
      // The receiver flags; the sender stays responsible (T-05).
      if (input.shipment!.kind === 'LAB_HANDBACK' || input.shipment!.kind === 'LAB_TO_CENTRAL') {
        if (actor.role !== 'CENTRAL_MANAGER')
          forbid('Only the Central Manager can receive items sent to the Central Store.');
      } else {
        const target = requireLab(input.targetLab, a.destinationLabId, 'the receiving lab');
        requireLabAssociateOf(actor, target);
      }
      placement = {
        status: 'FLAGGED',
        responsibleUserId: keep,
        labId: a.labId,
        destinationLabId: a.destinationLabId,
        shipmentId: a.shipmentId,
        ...base,
      };
      toLabId = a.destinationLabId;
      break;
    }
    case 'APPROVE_FOR_STUDENT': {
      const lab = requireLab(input.sourceLab, a.labId, 'the lab');
      if (!inLabScope(actor, lab.id) || lab.instructorId !== actor.userId)
        forbid(`Only the Instructor of ${lab.name} can approve this request.`);
      // Reservation needs an Active lab: students only see Active labs (FR-03, W9). Closure handling is Q-06.
      if (lab.lifecycle !== 'ACTIVE')
        throw new DomainError('LAB_NOT_ACTIVE', `${lab.name} is not active.`);
      const req = input.studentRequest;
      if (!req || req.labId !== lab.id) refuse('This request is not for this lab.');
      placement = {
        status: 'RESERVED_FOR_STUDENT',
        responsibleUserId: keep,
        labId: lab.id,
        destinationLabId: null,
        shipmentId: null,
        studentRequestId: req!.id,
        studentId: req!.studentId,
      };
      toLabId = lab.id;
      break;
    }
    case 'START_TRANSFER': {
      const source = requireLab(input.sourceLab, a.labId, 'the supplying lab');
      const target = requireLab(input.targetLab, input.targetLab?.id ?? null, 'the receiving lab');
      if (source.id === target.id)
        refuse('The receiving lab must be different from the supplying lab.');
      // Moving stock out of a Closing lab is not defined (Q-06): only Active labs supply transfers.
      if (source.lifecycle !== 'ACTIVE')
        throw new DomainError(
          'LAB_NOT_ACTIVE',
          `${source.name} is not active, so it can't supply a transfer.`,
        );
      requireReceivable(target);
      if (!input.shipment) refuse('A transfer record is needed.');
      placement = {
        status: 'RESERVED_FOR_TRANSFER',
        responsibleUserId: keep,
        labId: source.id,
        destinationLabId: target.id,
        shipmentId: input.shipment!.id,
        ...base,
      };
      toLabId = target.id;
      break;
    }
    case 'SHIP_HANDBACK': {
      const lab = requireLab(input.sourceLab, a.labId, 'the lab');
      requireLabAssociateOf(actor, lab);
      if (lab.lifecycle !== 'CLOSING')
        throw new DomainError(
          'LAB_NOT_CLOSING',
          `${lab.name} is not closing, so items can't be sent back.`,
        );
      if (!input.shipment) refuse('A shipment is needed to send items back.');
      placement = {
        status: 'IN_TRANSIT',
        responsibleUserId: keep,
        labId: lab.id,
        destinationLabId: null,
        shipmentId: input.shipment!.id,
        ...base,
      };
      toLabId = null;
      break;
    }
    case 'HAND_OVER': {
      const lab = requireLab(input.sourceLab, a.labId, 'the lab');
      requireLabAssociateOf(actor, lab);
      placement = {
        status: 'HANDED_OVER',
        responsibleUserId: keep,
        labId: lab.id,
        destinationLabId: null,
        shipmentId: null,
        studentRequestId: a.studentRequestId,
        studentId: a.studentId,
      };
      toLabId = lab.id;
      break;
    }
    case 'CANCEL_HANDOVER': {
      const lab = requireLab(input.sourceLab, a.labId, 'the lab');
      requireLabAssociateOf(actor, lab);
      placement = {
        status: 'IN_LAB',
        responsibleUserId: keep,
        labId: lab.id,
        destinationLabId: null,
        shipmentId: null,
        studentRequestId: null,
        studentId: null,
      };
      toLabId = lab.id;
      break;
    }
    case 'STUDENT_ACCEPT': {
      if (a.studentId !== actor.userId)
        forbid('Only the student this item was handed to can accept it.');
      placement = {
        status: 'WITH_STUDENT',
        responsibleUserId: actor.userId,
        labId: a.labId,
        destinationLabId: null,
        shipmentId: null,
        studentRequestId: a.studentRequestId,
        studentId: a.studentId,
      };
      toLabId = a.labId;
      break;
    }
    case 'START_RETURN': {
      placement = {
        status: 'RETURNED',
        responsibleUserId: keep,
        labId: a.labId,
        destinationLabId: null,
        shipmentId: null,
        studentRequestId: a.studentRequestId,
        studentId: a.studentId,
      };
      toLabId = a.labId;
      break;
    }
    case 'ACCEPT_RETURN': {
      const lab = requireLab(input.sourceLab, a.labId, 'the lab');
      requireLabAssociateOf(actor, lab);
      placement = {
        status: 'IN_LAB',
        responsibleUserId: actor.userId,
        labId: lab.id,
        destinationLabId: null,
        shipmentId: null,
        ...base,
      };
      toLabId = lab.id;
      break;
    }
    case 'SHIP_TRANSFER': {
      const source = requireLab(input.sourceLab, a.labId, 'the supplying lab');
      requireLabAssociateOf(actor, source);
      if (
        !input.shipment ||
        a.shipmentId !== input.shipment.id ||
        input.shipment.kind !== 'LAB_TO_LAB'
      )
        refuse('This item is not part of this transfer.');
      placement = {
        status: 'IN_TRANSIT',
        responsibleUserId: keep,
        labId: source.id,
        destinationLabId: a.destinationLabId,
        shipmentId: a.shipmentId,
        ...base,
      };
      toLabId = a.destinationLabId;
      break;
    }
    case 'PREPARE_FOR_CENTRAL': {
      const source = requireLab(input.sourceLab, a.labId, 'the lab');
      requireLabAssociateOf(actor, source);
      // Ordinary Central Manager requests come from Active labs; a Closing lab uses the hand-back (FR-03).
      if (source.lifecycle !== 'ACTIVE')
        throw new DomainError(
          'LAB_NOT_ACTIVE',
          `${source.name} is not active. Use the closing hand-back instead.`,
        );
      if (!input.shipment || input.shipment.kind !== 'LAB_TO_CENTRAL')
        refuse('A shipment to the Central Store is needed.');
      placement = {
        status: 'RESERVED_FOR_TRANSFER',
        responsibleUserId: keep,
        labId: source.id,
        destinationLabId: null,
        shipmentId: input.shipment!.id,
        ...base,
      };
      toLabId = null;
      break;
    }
    case 'SHIP_TO_CENTRAL': {
      const source = requireLab(input.sourceLab, a.labId, 'the lab');
      requireLabAssociateOf(actor, source);
      placement = {
        status: 'IN_TRANSIT',
        responsibleUserId: keep,
        labId: source.id,
        destinationLabId: null,
        shipmentId: a.shipmentId,
        ...base,
      };
      toLabId = null;
      break;
    }
    case 'ACCEPT_FROM_LAB': {
      placement = {
        status: 'WITH_CENTRAL_MANAGER',
        responsibleUserId: actor.userId,
        labId: null,
        destinationLabId: null,
        shipmentId: null,
        ...base,
      };
      toLabId = null;
      break;
    }
  }

  return {
    rule,
    placement,
    history: {
      eventType: rule.event,
      quantity,
      fromStatus: a.status,
      toStatus: placement.status,
      fromResponsibleId: a.responsibleUserId,
      toResponsibleId: placement.responsibleUserId,
      fromLabId,
      toLabId,
      note,
      photoId,
      shipmentId: placement.shipmentId ?? a.shipmentId,
      studentRequestId: placement.studentRequestId ?? a.studentRequestId,
    },
  };
}
