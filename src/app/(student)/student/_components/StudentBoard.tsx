'use client';

import { ArrowRight, Check, CircleAlert, Clock, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, type ReactNode } from 'react';
import { plural, units } from '@/client/format';
import {
  groupLabel,
  groupState,
  isReadyToAccept,
  isWithStudent,
  totalUnits,
  type RequestGroup,
  type StepId,
} from '@/client/request-flow';
import { runEach } from '@/client/run-each';
import { usePinned } from '@/client/use-pinned';
import type { CommandError } from '@/client/use-command';
import { cancelStudentRequest } from '@/data-access/client-borrowing-is';
import type { StudentBorrowingRecord } from '@/data-access/student/views';
import { DotBoard } from '@/components/flow/DotBoard';
import { DraggableBoardItem } from '@/components/flow/DraggableBoardItem';
import { colorIndex, FLOW_COLORS, RequestFlowchart } from '@/components/flow/RequestFlowchart';
import { Button, IconButton, LinkButton } from '@/components/ui/Button';
import { cn } from '@/components/ui/cn';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/Toast';

type Group = RequestGroup<StudentBorrowingRecord>;

const STATE_ICON = { action: CircleAlert, open: Clock, done: Check, rejected: X } as const;

const LIST_CLOUD_PRIMARY =
  'M 54,18 C 190,4 440,6 648,16 C 750,21 790,54 792,118 C 794,180 766,232 668,242 C 504,256 234,254 96,238 C 24,230 6,184 10,118 C 14,58 22,22 54,18 Z';
const LIST_CLOUD_SECONDARY =
  'M 72,12 C 232,2 512,8 696,24 C 774,31 796,74 788,136 C 780,196 742,240 622,248 C 446,258 188,250 74,232 C 16,222 8,170 14,108 C 19,52 34,15 72,12 Z';

function RequestListItem({
  group,
  active,
  onSelect,
}: {
  group: Group;
  active: boolean;
  onSelect: (e: React.MouseEvent) => void;
}) {
  const Icon = STATE_ICON[groupState(group)];
  const swatch = FLOW_COLORS[colorIndex(group.title)]?.fill ?? 'bg-sky';
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onSelect}
      className={cn(
        'flex h-8 w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-[10px] px-2.5 text-left transition-all duration-150',
        active
          ? 'border-[1.5px] border-black/80 bg-surface/95 text-ink shadow-[2px_2px_0_#000]'
          : 'border-[1.5px] border-transparent text-ink-2 hover:bg-surface/55 hover:text-ink',
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'h-3.5 w-1.5 shrink-0 rounded-full border border-black/25',
          swatch,
          !active && 'opacity-70',
        )}
      />
      <span
        className={cn('min-w-0 flex-1 truncate text-xs', active ? 'font-semibold' : 'font-medium')}
      >
        {group.title}
      </span>
      <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-ink-2">
        <Icon aria-hidden="true" size={12} strokeWidth={2} className="shrink-0" />
        <span className="max-w-[130px] truncate">{groupLabel(group)}</span>
      </span>
    </button>
  );
}

/** Student Home: raise a request on the left, follow each one as a flowchart on the right. */
export function StudentBoard({
  groups,
  canRequest,
  closedNote,
  focusId,
}: {
  groups: Group[];
  canRequest: boolean;
  /** Why new requests are not possible, when they are not. */
  closedNote: string | null;
  focusId: string | null;
}) {
  const router = useRouter();
  const toast = useToast();
  const { pinned, isPinned, select, unpin } = usePinned(groups, focusId, { allowEmpty: true });
  const [cancelling, setCancelling] = useState<Group | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<CommandError | null>(null);
  const keys = useRef(new Map<string, string>());

  const waitingParts = (g: Group) => g.parts.filter((p) => p.status === 'WAITING');

  async function confirmCancel() {
    if (!cancelling) return;
    setPending(true);
    setError(null);
    const { done, failed } = await runEach(
      waitingParts(cancelling),
      (p) => p.id,
      keys.current,
      (p, key) => cancelStudentRequest(p.id, p.version, key),
    );
    setPending(false);
    if (done.length > 0) {
      toast(`Cancelled ${plural(done.length, 'part')} of “${cancelling.title}”.`);
    }
    if (failed[0]) setError(failed[0].error);
    else setCancelling(null);
    router.refresh();
  }

  function slotsFor(group: Group): Partial<Record<StepId, ReactNode>> {
    const waiting = waitingParts(group);
    const rejected = group.parts.filter((p) => p.status === 'REJECTED');
    const toAccept = group.parts.filter(isReadyToAccept);
    const held = group.parts.filter(isWithStudent);
    const links = (parts: StudentBorrowingRecord[], label: string, primary: boolean) => (
      <ul className="mt-3 space-y-2">
        {parts.map((p) => (
          <li key={p.id} className="flex min-w-0 items-center justify-between gap-3">
            <span className="min-w-0 truncate text-sm font-medium">{p.item.name}</span>
            <LinkButton
              size="sm"
              variant={primary ? 'primary' : 'secondary'}
              href={`/student/my-items/${p.id}`}
              className="shrink-0"
            >
              {label}
              <ArrowRight aria-hidden size={14} strokeWidth={1.75} />
            </LinkButton>
          </li>
        ))}
      </ul>
    );
    return {
      instructor: (
        <>
          {rejected.map((p) => (
            <p
              key={p.id}
              className="mt-3 rounded-xl bg-danger-bg px-3 py-2 text-sm break-words text-ink"
            >
              <span className="font-semibold">{p.item.name}:</span>{' '}
              {p.decisionNote ?? 'Not approved.'}
            </p>
          ))}
          {waiting.length > 0 ? (
            <Button
              size="sm"
              variant="danger-text"
              className="mt-3"
              onClick={() => {
                setError(null);
                setCancelling(group);
              }}
            >
              Cancel request
            </Button>
          ) : null}
        </>
      ),
      accept: toAccept.length > 0 ? links(toAccept, 'Review and accept', true) : null,
      return: held.length > 0 ? links(held, 'View and return', false) : null,
    };
  }

  const prompt = (
    <DraggableBoardItem
      id="student-raise-prompt"
      label="Raise a request card"
      className="w-full max-w-md"
    >
      <section
        aria-labelledby="raise-heading"
        className="w-full cursor-default rounded-[24px] border border-line-strong bg-surface p-8 shadow-overlay xl:p-10"
      >
        <h2
          id="raise-heading"
          className="text-[32px] leading-[1.1] font-medium tracking-[-0.03em] text-balance"
        >
          Need lab components for your build?
        </h2>
        <p className="mt-3 text-base text-ink-2">
          Pick the parts and quantities you need from your campus lab. Your Instructor approves the
          request, and you can follow every step here.
        </p>
        {canRequest ? (
          <LinkButton
            href="/student/request"
            variant="primary"
            className="mt-7 h-[54px]! px-8! text-base!"
          >
            {groups.length > 0 ? 'Raise another request' : 'Raise a request'}
          </LinkButton>
        ) : (
          <p className="mt-6 rounded-2xl bg-accent-subtle px-4 py-3 text-sm">{closedNote}</p>
        )}
      </section>
    </DraggableBoardItem>
  );

  const requestsList = (
    <DraggableBoardItem
      id="student-requests-list"
      label="Your requests list"
      className="w-full max-w-[580px]"
    >
      <div className="relative w-full cursor-default px-7 py-5">
        <svg
          aria-hidden="true"
          viewBox="0 0 800 260"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 size-full"
        >
          <path d={LIST_CLOUD_SECONDARY} className="fill-sage/20" />
          <path d={LIST_CLOUD_PRIMARY} className="fill-sky-soft/45" />
        </svg>

        <div className="relative">
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 px-2 pb-2">
            <div className="flex items-center gap-2">
              <h2 id="flow-heading" className="text-[13px] font-semibold text-ink">
                Your requests
              </h2>
              <span className="tabular rounded-full bg-surface/80 px-2 py-0.5 text-[11px] font-semibold text-ink-2">
                {groups.length}
              </span>
            </div>
            <Link
              href="/student/request?view=requests"
              className="text-xs font-medium text-ink-2 underline decoration-black/25 underline-offset-4 hover:text-ink"
            >
              View all requests
            </Link>
          </div>

          <div className="max-h-[168px] space-y-1 overflow-y-auto px-0.5 py-0.5">
            {groups.map((g) => (
              <RequestListItem
                key={g.id}
                group={g}
                active={isPinned(g.id)}
                onSelect={(e) => select(g.id, e)}
              />
            ))}
          </div>

          <p className="px-2 pt-2 text-[11px] text-ink-2/75">
            {groups.length > 1
              ? 'Ctrl + click to compare · Ctrl + drag any card to move'
              : 'Ctrl + drag any card to move it on the board'}
          </p>
        </div>
      </div>
    </DraggableBoardItem>
  );

  if (groups.length === 0) {
    return (
      <DotBoard>
        <div className="flex flex-1 items-center justify-center p-8">{prompt}</div>
      </DotBoard>
    );
  }

  const hasOpenFlowcharts = pinned.length > 0;

  return (
    <DotBoard>
      {hasOpenFlowcharts ? (
        <div className="flex min-w-0 flex-1 flex-col px-6 pt-6 pb-8 xl:px-10 xl:pt-8">
          {/* Top-center Your requests cloud when one or more flowcharts are open */}
          <section aria-labelledby="flow-heading" className="mb-4 flex min-w-0 justify-center">
            {requestsList}
          </section>

          {/* Below: Raise card centered on the left, active flowchart(s) on the right */}
          <div className="grid min-w-0 flex-1 grid-cols-1 items-center gap-6 lg:grid-cols-2 xl:gap-8">
            <div className="flex items-center justify-center p-2 xl:p-6">{prompt}</div>

            <div className="min-w-0 space-y-6">
              {pinned.map((g) => (
                <DraggableBoardItem key={g.id} id={`student-flow-${g.id}`} label={g.title}>
                  <RequestFlowchart group={g} slots={slotsFor(g)} />
                  <IconButton
                    icon={X}
                    label={pinned.length > 1 ? `Unpin ${g.title}` : `Close ${g.title}`}
                    onClick={() => unpin(g.id)}
                    className="absolute top-4 right-4 z-20 bg-surface! shadow-rail"
                  />
                </DraggableBoardItem>
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* No flowchart open: Raise card on the left, Your requests cloud on the right */
        <div className="grid min-w-0 flex-1 grid-cols-1 items-center gap-6 p-6 lg:grid-cols-2 xl:p-10">
          <div className="flex items-center justify-center">{prompt}</div>
          <section aria-labelledby="flow-heading" className="flex min-w-0 justify-center">
            {requestsList}
          </section>
        </div>
      )}

      <ConfirmDialog
        open={cancelling !== null}
        onClose={() => setCancelling(null)}
        title="Cancel this request?"
        confirmLabel="Yes, cancel request"
        pendingLabel="Cancelling…"
        onConfirm={confirmCancel}
        pending={pending}
        error={error}
        confirmDisabled={error?.code === 'ITEM_CHANGED'}
        danger
      >
        {cancelling ? (
          <p className="text-sm text-ink-2">
            “{cancelling.title}”:{' '}
            {units(totalUnits({ ...cancelling, parts: waitingParts(cancelling) }))} still waiting
            for approval will be cancelled. Parts that are already approved stay reserved for you.
          </p>
        ) : null}
      </ConfirmDialog>
    </DotBoard>
  );
}
