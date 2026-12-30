import type { Metadata } from 'next';
import { groupRequests, groupState, type GroupState } from '@/client/request-flow';
import { first, type RawSearchParams } from '@/client/search-params';
import { getStudentHome } from '@/data-access/student/queries';
import { StudentBoard } from '@/app/(student)/student/_components/StudentBoard';

export const metadata: Metadata = { title: 'Home' };

const FINISHED_ON_BOARD = 5;
const ORDER: Record<GroupState, number> = { action: 0, open: 1, rejected: 2, done: 2 };

/** Student Home: the request board. Requests that need the student come first, then the newest. */
export default async function StudentHomePage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const focus = first((await searchParams).request);
  const { lab, labActive, requests } = await getStudentHome();

  const all = groupRequests(requests);
  const live = all.filter((g) => ORDER[groupState(g)] < 2);
  const finished = all.filter((g) => ORDER[groupState(g)] === 2);
  const groups = [
    ...live.sort((a, b) => ORDER[groupState(a)] - ORDER[groupState(b)]),
    ...finished.slice(0, FINISHED_ON_BOARD),
  ];
  const focused = groups.find((g) => g.parts.some((p) => p.id === focus));

  const closedNote = !lab
    ? 'No campus lab is linked to your college yet, so new requests are not available.'
    : lab.lifecycle === 'CLOSING'
      ? `${lab.name} is closing, so new requests are paused. You can still accept and return parts.`
      : `${lab.name} is not active right now, so new requests are not available.`;

  return (
    <div className="min-w-0">
      <h1 className="sr-only">Home</h1>
      <StudentBoard
        key={focused?.id ?? 'board'}
        groups={groups}
        canRequest={Boolean(lab && labActive)}
        closedNote={labActive ? null : closedNote}
        focusId={focused?.id ?? null}
      />
    </div>
  );
}
