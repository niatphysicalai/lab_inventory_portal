'use client';

import { CheckCircle2, ChevronLeft, ChevronRight, Clock, X, XCircle } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useId, useRef, useState } from 'react';
import { formatCount, formatDateTime, plural, units } from '@/client/format';
import { totalUnits, type RequestGroup } from '@/client/request-flow';
import { runEach, type FailedPart } from '@/client/run-each';
import { usePinned } from '@/client/use-pinned';
import { approveStudentRequest, rejectStudentRequest } from '@/data-access/client-borrowing-is';
import type { InstructorRequestSummary } from '@/data-access/instructor/views';
import { DotBoard } from '@/components/flow/DotBoard';
import { DraggableBoardItem } from '@/components/flow/DraggableBoardItem';
import { PartImage } from '@/components/flow/PartImage';
import { colorIndex, FLOW_COLORS, RequestFlowchart } from '@/components/flow/RequestFlowchart';
import { Badge } from '@/components/ui/Badge';
import { Banner } from '@/components/ui/Banner';
import { Button, IconButton, LinkButton } from '@/components/ui/Button';
import { cn } from '@/components/ui/cn';
import { controlClass, Field, TextInput } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toast';

type Group = RequestGroup<InstructorRequestSummary>;

const PAGE = 4;

function QueueCard({
  group,
  active,
  onSelect,
}: {
  group: Group;
  active: boolean;
  onSelect: (e: React.MouseEvent) => void;
}) {
  const [part] = group.parts;
  if (!part) return null;
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onSelect}
      className={cn(
        'w-full min-w-0 cursor-pointer rounded-[22px] p-4 text-left transition-shadow duration-200',
        active
          ? cn('shadow-rail ring-2 ring-black/85', FLOW_COLORS[colorIndex(group.title)]?.fill)
          : 'bg-surface shadow-card ring-1 ring-line hover:shadow-rail',
      )}
    >
      <span className="flex items-start justify-between gap-2.5">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-bold">{part.student.name}</span>
          <span className="block truncate text-sm font-medium">{group.title}</span>
          <span className="tabular mt-0.5 block truncate text-xs text-ink/75">
            {part.lab.name}, {formatDateTime(group.requestedAt)}
          </span>
        </span>
        <span
          aria-hidden="true"
          className="grid size-8 shrink-0 place-items-center rounded-full bg-surface/90 ring-1 ring-line"
        >
          <Clock size={14} strokeWidth={2.2} />
        </span>
      </span>
      <span className="mt-3 flex items-center justify-between gap-2.5">
        <span className="flex -space-x-2">
          {group.parts.slice(0, 3).map((p) => (
            <PartImage
              key={p.id}
              src={p.item.imageUrl}
              className="size-8 rounded-[10px] border-2 border-white"
            />
          ))}
          {group.parts.length > 3 ? (
            <span className="tabular z-10 grid size-8 place-items-center rounded-[10px] border-2 border-white bg-black text-xs font-semibold text-white">
              +{group.parts.length - 3}
            </span>
          ) : null}
        </span>
        <span className="tabular truncate text-[13px] font-medium">
          {plural(group.parts.length, 'part')}, {units(totalUnits(group))}
        </span>
      </span>
    </button>
  );
}

/** Approve or reject the ticked parts of one request, without leaving the board. */
function DecisionCard({
  group,
  minDue,
  defaultDue,
}: {
  group: Group;
  minDue: string;
  defaultDue: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const id = useId();
  const [unticked, setUnticked] = useState<ReadonlySet<string>>(new Set());
  const [due, setDue] = useState(defaultDue);
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState<string>();
  const [pending, setPending] = useState<'approve' | 'reject' | null>(null);
  const [failed, setFailed] = useState<FailedPart<InstructorRequestSummary>[]>([]);
  const keys = useRef(new Map<string, string>());

  const ticked = group.parts.filter((p) => !unticked.has(p.id));
  const student = group.parts[0]?.student;
  if (!student) return null;
  const some = group.parts.length > 1;

  async function decide(kind: 'approve' | 'reject') {
    const why = note.trim();
    if (kind === 'reject' && !why) {
      setNoteError('Say why, so the student knows what to change.');
      document.getElementById(`${id}-note`)?.focus();
      return;
    }
    setPending(kind);
    setFailed([]);
    const result = await runEach(
      ticked,
      (p) => `${kind}:${p.id}`,
      keys.current,
      (p, key) =>
        kind === 'approve'
          ? approveStudentRequest(p.id, p.version, due || undefined, key)
          : rejectStudentRequest(p.id, p.version, why, key),
    );
    setPending(null);
    setFailed(result.failed);
    if (result.done.length > 0) {
      const what = plural(result.done.length, 'part');
      toast(
        kind === 'approve'
          ? `Approved ${what} for ${student?.name}. Reserved for handover.`
          : `Rejected ${what} for ${student?.name}.`,
      );
    }
    router.refresh();
  }

  return (
    <section
      data-board-card
      aria-label={`Decide on ${student.name}'s request`}
      className="cursor-default space-y-4 rounded-[26px] border border-line bg-surface p-5 shadow-rail xl:p-6"
    >
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-bold">
            {student.name}{' '}
            {student.studentNumber ? (
              <span className="tabular text-sm font-medium text-ink-2">
                {student.studentNumber}
              </span>
            ) : null}
          </h2>
          <p className="mt-0.5 text-base break-words">{group.title}</p>
        </div>
        <Badge tone="warning" icon={Clock}>
          Waiting for approval
        </Badge>
      </div>

      <ul className="space-y-2">
        {group.parts.map((p) => {
          const short = p.availableInLab < p.quantity;
          return (
            <li key={p.id}>
              <label
                className={cn(
                  'flex min-w-0 items-center gap-3 rounded-2xl bg-[#f4f5f1] px-3.5 py-2.5',
                  some && 'cursor-pointer',
                )}
              >
                {some ? (
                  <input
                    type="checkbox"
                    checked={!unticked.has(p.id)}
                    disabled={pending !== null}
                    onChange={(e) => {
                      const next = new Set(unticked);
                      if (e.target.checked) next.delete(p.id);
                      else next.add(p.id);
                      setUnticked(next);
                    }}
                    className="size-4 shrink-0 accent-black"
                  />
                ) : null}
                <PartImage src={p.item.imageUrl} className="size-10 rounded-md bg-white!" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{p.item.name}</span>
                  {p.item.serialOrTag ? (
                    <span className="block font-mono text-xs text-ink-3">{p.item.serialOrTag}</span>
                  ) : null}
                </span>
                <span className="tabular shrink-0 text-right text-sm">
                  <span className="block font-semibold">{units(p.quantity)}</span>
                  <span
                    className={cn(
                      'block text-xs',
                      short ? 'font-semibold text-danger-fg' : 'text-ink-2',
                    )}
                  >
                    {short ? 'Only ' : ''}
                    {formatCount(p.availableInLab)} In lab
                  </span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>

      {failed.length > 0 ? (
        <Banner tone="danger" title={`${plural(failed.length, 'part')} not changed`}>
          <ul className="space-y-1">
            {failed.map((f) => (
              <li key={f.part.id}>
                <span className="font-medium text-ink">{f.part.item.name}:</span> {f.error.message}{' '}
                {f.error.action}
              </li>
            ))}
          </ul>
        </Banner>
      ) : null}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <label htmlFor={`${id}-due`} className="mb-1.5 block text-sm font-medium">
            Return due date
          </label>
          <input
            id={`${id}-due`}
            type="date"
            value={due}
            min={minDue}
            disabled={pending !== null}
            onChange={(e) => setDue(e.target.value)}
            className={cn(controlClass, 'tabular cursor-pointer')}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="danger-text"
            icon={XCircle}
            aria-expanded={rejecting}
            disabled={pending !== null || ticked.length === 0}
            onClick={() => setRejecting((v) => !v)}
          >
            Reject
          </Button>
          <Button
            variant="primary"
            icon={CheckCircle2}
            pending={pending === 'approve'}
            pendingLabel="Approving…"
            disabled={pending !== null || ticked.length === 0}
            onClick={() => decide('approve')}
          >
            {some && ticked.length < group.parts.length
              ? `Approve ${plural(ticked.length, 'part')}`
              : 'Accept and approve'}
          </Button>
        </div>
      </div>

      {rejecting ? (
        <div className="rounded-[18px] bg-danger-bg p-4 motion-safe:animate-[backdrop-rise_240ms_ease-out_both]">
          <Field
            id={`${id}-note`}
            label={`Why are you rejecting ${
              ticked.length < group.parts.length ? plural(ticked.length, 'part') : 'this request'
            }?`}
            error={noteError}
            className="mb-3!"
          >
            <TextInput
              id={`${id}-note`}
              value={note}
              maxLength={500}
              autoFocus
              aria-invalid={noteError ? true : undefined}
              aria-describedby={noteError ? `${id}-note-error` : undefined}
              placeholder="For example: One unit per lab group, please ask again"
              onChange={(e) => {
                setNote(e.target.value);
                setNoteError(undefined);
              }}
            />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="danger"
              pending={pending === 'reject'}
              pendingLabel="Rejecting…"
              disabled={pending !== null || ticked.length === 0}
              onClick={() => decide('reject')}
            >
              Confirm reject
            </Button>
            <Button
              variant="ghost"
              disabled={pending !== null}
              onClick={() => {
                setRejecting(false);
                setNoteError(undefined);
              }}
            >
              Keep request
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

/** Instructor Home: the queue on the left, the decision and its flowchart on the right. */
export function InstructorBoard({
  groups,
  queueHref,
  minDue,
  defaultDue,
}: {
  groups: Group[];
  queueHref: string;
  minDue: string;
  defaultDue: string;
}) {
  const { pinned, isPinned, select, unpin } = usePinned(groups);
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(groups.length / PAGE));
  const at = Math.min(page, pages - 1);
  const from = at * PAGE;

  return (
    <DotBoard>
      <div className="grid min-w-0 flex-1 grid-cols-1 items-start gap-6 p-5 lg:grid-cols-12 xl:p-6">
        <section aria-label="Requests waiting" className="min-w-0 space-y-3 lg:col-span-4">
          <div className="flex min-h-10 flex-wrap items-center justify-between gap-2">
            <h2 className="rounded-full bg-black px-4 py-2 text-sm font-medium text-white">
              Pending approval{' '}
              <span className="tabular text-sky">{formatCount(groups.length)}</span>
            </h2>
            <LinkButton href={queueHref} variant="ghost" size="sm">
              Open full queue
            </LinkButton>
          </div>
          <div data-board-card className="cursor-default space-y-3">
            {groups.slice(from, from + PAGE).map((g) => (
              <QueueCard
                key={g.id}
                group={g}
                active={isPinned(g.id)}
                onSelect={(e) => select(g.id, e)}
              />
            ))}
          </div>
          {pages > 1 ? (
            <div className="flex items-center justify-between rounded-full border border-line bg-surface px-1.5 py-1">
              <IconButton
                icon={ChevronLeft}
                label="Previous requests"
                disabled={at === 0}
                onClick={() => setPage(at - 1)}
              />
              <span className="tabular text-[13px] font-medium text-ink-2">
                {from + 1}–{Math.min(from + PAGE, groups.length)} of {groups.length}
              </span>
              <IconButton
                icon={ChevronRight}
                label="Next requests"
                disabled={at === pages - 1}
                onClick={() => setPage(at + 1)}
              />
            </div>
          ) : null}
          {groups.length > 1 ? (
            <p className="px-1 text-[13px] text-ink-2">
              Ctrl + click to compare · Ctrl + drag any card to move
            </p>
          ) : (
            <p className="px-1 text-[13px] text-ink-2">
              Ctrl + drag any card to move it on the board
            </p>
          )}
        </section>

        <div className="min-w-0 space-y-8 lg:col-span-8">
          {pinned.map((g) => (
            <DraggableBoardItem key={g.id} id={`instructor-flow-${g.id}`} label={g.title}>
              <div className="space-y-4">
                <DecisionCard group={g} minDue={minDue} defaultDue={defaultDue} />
                {pinned.length > 1 ? (
                  <IconButton
                    icon={X}
                    label={`Unpin ${g.title}`}
                    onClick={() => unpin(g.id)}
                    className="absolute -top-3 -right-3 z-20 m-0! bg-surface! shadow-rail"
                  />
                ) : null}
                <div className="mx-auto max-w-[680px]">
                  <RequestFlowchart group={g} heading={g.parts[0]?.student.name} />
                </div>
              </div>
            </DraggableBoardItem>
          ))}
        </div>
      </div>
    </DotBoard>
  );
}
