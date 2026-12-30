import type { InventoryStatus, RequestStatus, UUID } from '@/contracts';
import { formatDate, plural } from '@/client/format';

/** The fields the request board needs; both the Student and the Instructor records satisfy it. */
export interface FlowPart {
  id: UUID;
  version: number;
  status: RequestStatus;
  item: { id: UUID; name: string; serialOrTag: string | null; imageUrl?: string | null };
  quantity: number;
  reason: string;
  decisionNote: string | null;
  requestedAt: string;
  units: Partial<Record<InventoryStatus, number>>;
  dueAt?: string | null;
  isOverdue?: boolean;
  problemRecorded?: boolean;
}

/** Parts a student asked for together, shown as one request. */
export interface RequestGroup<T extends FlowPart = FlowPart> {
  id: UUID;
  title: string;
  requestedAt: string;
  parts: T[];
}

export type StepState = 'completed' | 'pending' | 'upcoming' | 'rejected';
export type StepId = 'raised' | 'instructor' | 'handover' | 'accept' | 'return';

export interface FlowStep {
  id: StepId;
  title: string;
  description: string;
  state: StepState;
}

/** Parts are sent one after another, so one submission is a run of requests close together. */
const SAME_SUBMISSION_MS = 2 * 60_000;

/**
 * The database keeps one request per part. Parts with the same owner and reason, sent close
 * together and without repeating an item, are the ones the student submitted together.
 * Newest group first; parts stay in the order they were sent.
 */
export function groupRequests<T extends FlowPart>(
  records: readonly T[],
  ownerOf: (record: T) => string = () => '',
): RequestGroup<T>[] {
  const groups: RequestGroup<T>[] = [];
  const latest = new Map<string, RequestGroup<T>>();
  const oldestFirst = [...records].sort((a, b) => a.requestedAt.localeCompare(b.requestedAt));
  for (const record of oldestFirst) {
    const key = JSON.stringify([ownerOf(record), record.reason]);
    const open = latest.get(key);
    const last = open?.parts.at(-1);
    if (
      open &&
      last &&
      Date.parse(record.requestedAt) - Date.parse(last.requestedAt) <= SAME_SUBMISSION_MS &&
      !open.parts.some((p) => p.item.id === record.item.id)
    ) {
      open.parts.push(record);
      continue;
    }
    const group = {
      id: record.id,
      title: record.reason,
      requestedAt: record.requestedAt,
      parts: [record],
    };
    groups.push(group);
    latest.set(key, group);
  }
  return groups.reverse();
}

const STEP_COUNT = 5;

/** Index of the step a part is waiting on; STEP_COUNT when finished, null when it was refused. */
function stepOf(part: FlowPart): number | null {
  if (part.status === 'REJECTED' || part.status === 'CANCELLED') return null;
  if (part.status === 'WAITING') return 1;
  if (part.status === 'APPROVED') return 2;
  if ((part.units.HANDED_OVER ?? 0) > 0) return 3;
  if (part.status === 'CLOSED') return STEP_COUNT;
  return 4;
}

export const isReadyToAccept = (part: FlowPart) => stepOf(part) === 3;
export const isWithStudent = (part: FlowPart) => (part.units.WITH_STUDENT ?? 0) > 0;
export const totalUnits = (group: RequestGroup) =>
  group.parts.reduce((sum, p) => sum + p.quantity, 0);

export type GroupState = 'action' | 'open' | 'done' | 'rejected';

export function groupState(group: RequestGroup): GroupState {
  if (group.parts.some((p) => isReadyToAccept(p) || p.isOverdue)) return 'action';
  const live = group.parts.map(stepOf).filter((s) => s !== null);
  if (live.length === 0) return 'rejected';
  return live.every((s) => s === STEP_COUNT) ? 'done' : 'open';
}

/** Five steps from raising a request to its return, for a group whose parts may be at different steps. */
export function flowSteps(group: RequestGroup): FlowStep[] {
  const live = group.parts.filter((p) => stepOf(p) !== null);
  const at = live.map((p) => stepOf(p) as number);
  const least = Math.min(...at);
  const most = Math.max(...at);
  const rejected = group.parts.filter((p) => p.status === 'REJECTED').length;
  const waiting = at.filter((s) => s === 1).length;

  const stateOf = (index: number): StepState => {
    if (live.length === 0) return index === 1 ? 'rejected' : 'upcoming';
    if (index < least) return 'completed';
    return index <= most ? 'pending' : 'upcoming';
  };
  /** "2 of 3 parts · " while the parts are at different steps. */
  const progress = (index: number) => {
    const past = at.filter((s) => s > index).length;
    return past > 0 && past < live.length ? `${past} of ${plural(live.length, 'part')} done. ` : '';
  };

  const due = live
    .map((p) => p.dueAt)
    .filter((d) => typeof d === 'string')
    .sort()[0];
  const overdue = live.some((p) => p.isOverdue);
  const problem = live.some((p) => p.problemRecorded && stepOf(p) === 4);
  const returning = live.some((p) => (p.units.RETURNED ?? 0) > 0);
  const refused =
    rejected > 0 && live.length > 0 ? ` ${plural(rejected, 'part')} not approved.` : '';

  const instructor = stateOf(1);
  const handover = stateOf(2);
  const accept = stateOf(3);
  const back = stateOf(4);

  return [
    {
      id: 'raised',
      title: 'Request raised',
      state: 'completed',
      description: `${plural(group.parts.length, 'part')}, ${plural(totalUnits(group), 'unit')}`,
    },
    {
      id: 'instructor',
      title: 'Instructor approval',
      state: instructor,
      description:
        instructor === 'rejected'
          ? 'The Instructor did not approve this request.'
          : instructor === 'completed'
            ? `Approved and reserved.${refused}`
            : `${progress(1)}Waiting for the Instructor to approve${
                waiting < live.length ? ' the rest' : ''
              }.${refused}`,
    },
    {
      id: 'handover',
      title: 'Lab Manager handover',
      state: handover,
      description:
        handover === 'completed'
          ? 'Handed over with four photos of each part.'
          : handover === 'pending'
            ? `${progress(2)}Collect the parts from the Lab Manager at the campus lab.`
            : 'The Lab Manager takes four photos and hands over the parts.',
    },
    {
      id: 'accept',
      title: 'Student accepts',
      state: accept,
      description:
        accept === 'completed'
          ? 'Checked and accepted by the student.'
          : accept === 'pending'
            ? `${progress(3)}Check the photos and accept the parts.`
            : 'Check the parts against the photos, then accept them.',
    },
    {
      id: 'return',
      title: 'Return',
      state: back,
      description:
        back === 'completed'
          ? 'Returned and accepted by the Lab Manager.'
          : back === 'pending'
            ? problem
              ? 'The Lab Manager recorded a problem with this return.'
              : returning
                ? `${progress(4)}Take the parts to the Lab Manager, who checks and accepts them.`
                : `${progress(4)}${due ? `${overdue ? 'Overdue: return was due' : 'Return by'} ${formatDate(due)}.` : 'Return the parts when the work is finished.'}`
            : due
              ? `Return by ${formatDate(due)}.`
              : 'Return the parts to the Lab Manager.',
    },
  ];
}

/** Short status for the request cards. */
export function groupLabel(group: RequestGroup): string {
  const state = groupState(group);
  if (state === 'rejected') return 'Not approved';
  if (state === 'done') return 'Returned';
  if (group.parts.some(isReadyToAccept)) return 'Ready for you to accept';
  if (state === 'action') return 'Return overdue';
  const current = flowSteps(group).find((s) => s.state === 'pending');
  switch (current?.id) {
    case 'instructor':
      return 'Waiting for approval';
    case 'handover':
      return 'Approved, ready to collect';
    default:
      return group.parts.some((p) => (p.units.RETURNED ?? 0) > 0)
        ? 'Return in progress'
        : 'With you';
  }
}
