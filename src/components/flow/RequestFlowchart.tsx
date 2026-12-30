'use client';

import { Check, ChevronDown, Clock, X } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { formatDateTime } from '@/client/format';
import { flowSteps, type FlowStep, type RequestGroup, type StepId } from '@/client/request-flow';
import { PartImage } from '@/components/flow/PartImage';
import { cn } from '@/components/ui/cn';

/** One colour set per request, so several requests stay easy to tell apart. */
export const FLOW_COLORS = [
  { fill: 'bg-apricot', cloud: 'fill-sky-soft/45', shade: 'fill-sky/15' },
  { fill: 'bg-sky-soft', cloud: 'fill-sky/25', shade: 'fill-sage/25' },
  { fill: 'bg-sage', cloud: 'fill-apricot/35', shade: 'fill-coral/20' },
  { fill: 'bg-sky', cloud: 'fill-sage/35', shade: 'fill-sky/20' },
  { fill: 'bg-lilac', cloud: 'fill-coral/25', shade: 'fill-apricot/25' },
  { fill: 'bg-coral', cloud: 'fill-lilac/45', shade: 'fill-sky-soft/25' },
] as const;

const CLOUDS = [
  'M 76,34 C 210,4 440,8 620,22 C 742,32 786,88 790,192 C 794,296 776,410 784,486 C 792,554 720,584 592,590 C 440,598 228,594 106,574 C 24,560 8,494 14,394 C 20,294 6,216 14,126 C 20,66 36,44 76,34 Z',
  'M 96,24 C 246,6 520,12 680,34 C 768,46 792,118 784,228 C 776,338 796,430 774,512 C 756,576 676,588 538,592 C 378,596 176,590 78,564 C 14,548 10,468 18,358 C 24,252 6,162 22,94 C 34,44 54,30 96,24 Z',
  'M 68,42 C 194,10 476,4 654,28 C 754,42 794,104 788,212 C 782,320 792,422 778,504 C 766,572 694,592 558,592 C 402,592 192,594 84,570 C 18,556 8,480 12,374 C 16,268 12,186 20,108 C 26,56 38,50 68,42 Z',
] as const;

/** Colour from the request's name, so it stays the same as parts are decided or the board changes. */
export const colorIndex = (title: string) =>
  [...title].reduce((sum, c) => (sum * 31 + (c.codePointAt(0) ?? 0)) % 9973, 0) %
  FLOW_COLORS.length;

/**
 * Exact horizontal centers inside the 580-unit desktop stage so every expressive arrow starts
 * cleanly at the previous node and lands squarely on the next step tab:
 *   header : centered (50%)          → 290
 *   step 0 : left  53.45% (310/580)  → 155  (with dashed Parts card branching right)
 *   step 1 : right 63.79% (370/580)  → 395
 *   step 2 : left  63.79% (370/580)  → 185
 *   step 3 : right 63.79% (370/580)  → 395
 *   step 4 : left  63.79% (370/580)  → 185
 */
function stepCenterX(index: number): number {
  if (index === 0) return 155;
  return index % 2 === 1 ? 395 : 185;
}

/**
 * Expressive hand-drawn connectors for the 580-unit desktop stage:
 * - Step 0 (Header → Request raised): playful left-sweeping arc with a filled brush dart
 * - Step 1 (Request raised → Instructor approval): signature curly loop-de-loop doodle arrow
 * - Steps 2+: alternating graceful dashed/solid sweeping arcs with matching arrowheads
 */
function DoodleConnector({
  stepIndex,
  fromX,
  toX,
  dashed,
  extraRoom = false,
}: {
  stepIndex: number;
  fromX: number;
  toX: number;
  dashed: boolean;
  extraRoom?: boolean;
}) {
  // 0: Header (290) → Request raised (155) — crisp swooping arc with filled organic dart
  if (stepIndex === 0) {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 580 62"
        fill="none"
        className="pointer-events-none relative z-10 -my-1 hidden h-auto w-full select-none @[560px]:block"
      >
        <path
          d="M 288 2 C 272 28, 178 10, 157 50"
          stroke="#141413"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path
          d="M 148.5 44.5 Q 156 48 164 46.5 L 154.5 58.5 Z"
          fill="#141413"
          stroke="#141413"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  // 1: Request raised (155) → Instructor approval (395) — playful center loop-de-loop swirl!
  if (stepIndex === 1) {
    const height = extraRoom ? 118 : 96;
    const tipY = height - 5;
    const loopMidY = extraRoom ? 54 : 44;
    return (
      <svg
        aria-hidden="true"
        viewBox={`0 0 580 ${height}`}
        fill="none"
        className="pointer-events-none relative z-10 -my-1 hidden h-auto w-full select-none @[560px]:block"
      >
        <path
          d={`M 155 2 C 156 ${loopMidY + 8}, 224 ${loopMidY + 20}, 270 ${loopMidY + 2} C 288 ${loopMidY - 5}, 286 ${loopMidY - 26}, 268 ${loopMidY - 24} C 250 ${loopMidY - 22}, 254 ${loopMidY + 4}, 282 ${loopMidY + 8} C 336 ${loopMidY + 14}, 392 ${loopMidY + 10}, 395 ${tipY - 10}`}
          stroke="#141413"
          strokeOpacity={dashed ? 0.5 : 0.95}
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeDasharray={dashed ? '7 6' : undefined}
        />
        <path
          d={`M 387 ${tipY - 13} Q 395 ${tipY - 9} 403 ${tipY - 13} L 395 ${tipY + 1} Z`}
          fill={dashed ? '#ffffff' : '#141413'}
          stroke="#141413"
          strokeOpacity={dashed ? 0.65 : 1}
          strokeWidth={dashed ? 1.8 : 1.2}
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  // 2+: Alternating graceful curly/sweeping arcs for remaining steps (left ↔ right)
  const height = 78;
  const tipY = height - 5;
  const goingRight = toX > fromX;
  const bulgeX = goingRight ? fromX - 24 : fromX + 24;
  const midX = (fromX + toX) / 2;
  const loopDir = goingRight ? 1 : -1;

  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 580 ${height}`}
      fill="none"
      className="pointer-events-none relative z-10 -my-1 hidden h-auto w-full select-none @[560px]:block"
    >
      <path
        d={`M ${fromX} 2 C ${bulgeX} 34, ${midX - loopDir * 24} 38, ${midX} 38 C ${midX + loopDir * 26} 38, ${toX + loopDir * 16} 36, ${toX} ${tipY - 10}`}
        stroke="#141413"
        strokeOpacity={dashed ? 0.5 : 0.95}
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeDasharray={dashed ? '6 5' : undefined}
      />
      <path
        d={`M ${toX - 7.5} ${tipY - 12.5} Q ${toX} ${tipY - 8.5} ${toX + 7.5} ${tipY - 12.5} L ${toX} ${tipY + 1} Z`}
        fill={dashed ? '#ffffff' : '#141413'}
        stroke="#141413"
        strokeOpacity={dashed ? 0.65 : 1}
        strokeWidth={dashed ? 1.8 : 1.2}
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Playful mini loop-de-loop branch arrow curling from Request raised into the dashed Parts note. */
function LoopBranchConnector() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 78 46"
      fill="none"
      className="pointer-events-none relative z-20 hidden h-auto w-full shrink self-center select-none @[560px]:block"
    >
      <path
        d="M 2 30 C 18 32, 38 24, 37 13 C 36 5, 24 6, 25 15 C 26 25, 46 26, 64 19"
        stroke="#141413"
        strokeOpacity="0.82"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeDasharray="5 4"
      />
      <path
        d="M 59 13 Q 63.5 18.5 61 25 L 74 16.5 Z"
        fill="#141413"
        stroke="#141413"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Hand-drawn curved wiggle arrow for narrow (< 560px) single-column viewports. */
function MobileCurlyConnector({ index, dashed }: { index: number; dashed: boolean }) {
  const dir = index % 2 === 0 ? -1 : 1;
  return (
    <svg
      aria-hidden="true"
      width="56"
      height="46"
      viewBox="0 0 56 46"
      fill="none"
      className="pointer-events-none relative z-10 -my-0.5 block shrink-0 select-none @[560px]:hidden"
    >
      <path
        d={`M 28 2 C ${28 + dir * 16} 14, ${28 - dir * 14} 24, 28 36`}
        stroke="#141413"
        strokeOpacity={dashed ? 0.5 : 0.95}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeDasharray={dashed ? '5 4' : undefined}
      />
      <path
        d="M 21.5 32 Q 28 35.5 34.5 32 L 28 43.5 Z"
        fill={dashed ? '#ffffff' : '#141413'}
        stroke="#141413"
        strokeOpacity={dashed ? 0.65 : 1}
        strokeWidth={dashed ? 1.7 : 1.1}
        strokeLinejoin="round"
      />
    </svg>
  );
}

const TAB: Record<FlowStep['state'], string> = {
  pending: 'border-black bg-[#fff9e6] shadow-[2px_2px_0_#000]',
  completed: 'border-black bg-[#f0f0f0] shadow-[2px_2px_0_#000]',
  rejected: 'border-black bg-danger-bg shadow-[2px_2px_0_#000]',
  upcoming: 'border-dashed border-black/40 bg-surface text-ink-2',
};
const BOX: Record<FlowStep['state'], string> = {
  pending: 'border-black bg-[#fffdf7] shadow-[4px_4px_0_#000] ring-4 ring-black/[0.06]',
  completed: 'border-black bg-surface shadow-[3px_3px_0_#000]',
  rejected: 'border-black bg-[#fff5f3] shadow-[3px_3px_0_#000]',
  upcoming: 'border-dashed border-black/35 bg-surface/80 text-ink-2',
};

function StepMark({ state, fill }: { state: FlowStep['state']; fill: string }) {
  if (state === 'upcoming') return null;
  if (state === 'pending')
    return (
      <span
        className={cn(
          'inline-flex shrink-0 items-center gap-1.5 rounded-full border-2 border-black px-3 py-1 text-[13px] font-semibold shadow-[2px_2px_0_#000]',
          fill,
        )}
      >
        <Clock aria-hidden size={15} strokeWidth={2.2} />
        Pending
      </span>
    );
  const Icon = state === 'completed' ? Check : X;
  return (
    <span
      className={cn(
        'grid size-9 shrink-0 place-items-center rounded-full border-2 border-black',
        state === 'completed' ? 'bg-sky' : 'bg-coral',
      )}
    >
      <Icon aria-hidden size={16} strokeWidth={2.5} />
      <span className="sr-only">{state === 'completed' ? 'Done' : 'Not approved'}</span>
    </span>
  );
}

/**
 * One request as an expressive hand-drawn flowchart: alternating left–right–left cards linked by
 * custom loop-de-loop and swooping brush arrows, with a taped dashed Parts sketch card.
 */
export function RequestFlowchart({
  group,
  heading,
  slots = {},
}: {
  group: RequestGroup;
  /** Shown above the request name, e.g. the student for an Instructor. */
  heading?: string;
  slots?: Partial<Record<StepId, ReactNode>>;
}) {
  const [open, setOpen] = useState(false);
  const laterId = useId();
  const index = colorIndex(group.title);
  const color = FLOW_COLORS[index] ?? FLOW_COLORS[0];
  const steps = flowSteps(group);
  const lastActive = steps.findLastIndex((s) => s.state !== 'upcoming');
  const now = steps.slice(0, lastActive + 1);
  const later = steps.slice(lastActive + 1);
  const totalUnits = group.parts.reduce((sum, p) => sum + p.quantity, 0);

  const renderStep = (step: FlowStep, globalIndex: number) => {
    const isRaised = step.id === 'raised';
    const isRight = globalIndex % 2 === 1;
    const fromX = globalIndex === 0 ? 290 : stepCenterX(globalIndex - 1);
    const toX = stepCenterX(globalIndex);
    const dashed = step.state === 'upcoming';
    const stepNum = String(globalIndex + 1).padStart(2, '0');

    return (
      <li key={step.id} className="flex w-full flex-col items-center">
        <DoodleConnector
          stepIndex={globalIndex}
          fromX={fromX}
          toX={toX}
          dashed={dashed}
          extraRoom={group.parts.length >= 3}
        />
        <MobileCurlyConnector index={globalIndex} dashed={dashed} />

        {isRaised ? (
          <div className="relative w-full max-w-[440px] @[560px]:mr-auto @[560px]:w-[53.45%] @[560px]:max-w-none">
            <div className="w-full transition-transform duration-200 @[560px]:-rotate-[0.6deg] @[560px]:hover:rotate-0">
              <div className="relative z-10 -mb-[13px] flex justify-center px-3">
                <h4
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-[10px] border-2 px-3 py-1 text-sm font-semibold',
                    TAB[step.state],
                  )}
                >
                  <span className="font-mono text-[11px] opacity-55">{stepNum}</span>
                  <span>{step.title}</span>
                </h4>
              </div>
              <div className={cn('rounded-[14px] border-2 px-4 pt-6 pb-4', BOX[step.state])}>
                <div className="flex items-center justify-between gap-4">
                  <p className="min-w-0 text-base break-words">{step.description}</p>
                  <StepMark state={step.state} fill={color.fill} />
                </div>
                <div className="mt-3 rounded-[12px] border-2 border-dashed border-black/45 bg-[#fffef9] p-2.5 @[560px]:hidden">
                  <p className="mb-2 text-xs font-semibold text-ink">
                    Parts ({totalUnits} {totalUnits === 1 ? 'unit' : 'units'})
                  </p>
                  <ul className="space-y-2">
                    {group.parts.map((p) => (
                      <li key={p.id} className="flex min-w-0 items-center gap-2.5">
                        <PartImage
                          src={p.item.imageUrl}
                          className="h-9 w-11 shrink-0 rounded-[8px] border border-black/15"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13px] font-medium text-ink">{p.item.name}</p>
                          <p className="tabular text-xs text-ink-2">
                            Qty {p.quantity}
                            {p.item.serialOrTag ? ` · ${p.item.serialOrTag}` : ''}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
                {slots[step.id]}
              </div>
            </div>

            {/* Taped dashed Parts sketch card off to the right, connected via curly loop-de-loop */}
            <div className="absolute -top-6 left-[calc(100%+2px)] z-20 hidden w-[87.1%] items-start @[560px]:flex">
              <div className="mt-10 w-[27.8%] shrink-0">
                <LoopBranchConnector />
              </div>
              <div className="relative flex w-[72.2%] shrink-0 rotate-[1.2deg] flex-col justify-center rounded-[14px] border-2 border-dashed border-black/55 bg-[#fffef9] p-3 shadow-[3px_3px_0_rgb(0_0_0/0.09)] transition-transform duration-200 hover:rotate-0">
                {/* Subtle translucent tape strip at top center */}
                <span
                  aria-hidden="true"
                  className={cn(
                    'pointer-events-none absolute -top-2.5 left-1/2 h-4 w-12 -translate-x-1/2 -rotate-2 rounded-[3px] border border-black/15 opacity-80',
                    color.fill,
                  )}
                />
                <p className="mb-2 text-[13px] font-semibold text-ink">
                  Parts ({totalUnits} {totalUnits === 1 ? 'unit' : 'units'})
                </p>
                <ul className="space-y-2">
                  {group.parts.slice(0, 3).map((p) => (
                    <li key={p.id} className="flex min-w-0 items-center gap-2">
                      <PartImage
                        src={p.item.imageUrl}
                        className="h-9 w-11 shrink-0 rounded-[8px] border border-black/15 bg-white"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-medium text-ink">{p.item.name}</p>
                        <p className="tabular text-xs text-ink-2">Qty {p.quantity}</p>
                      </div>
                    </li>
                  ))}
                  {group.parts.length > 3 ? (
                    <li className="text-xs font-medium text-ink-2">
                      +{group.parts.length - 3} more{' '}
                      {group.parts.length - 3 === 1 ? 'part' : 'parts'}
                    </li>
                  ) : null}
                </ul>
              </div>
            </div>
          </div>
        ) : (
          <div
            className={cn(
              'w-full max-w-[440px] transition-transform duration-200 @[560px]:w-[63.79%] @[560px]:max-w-none @[560px]:hover:rotate-0',
              isRight
                ? '@[560px]:ml-auto @[560px]:rotate-[0.55deg]'
                : '@[560px]:mr-auto @[560px]:-rotate-[0.55deg]',
            )}
          >
            <div className="relative z-10 -mb-[13px] flex justify-center px-3">
              <h4
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-[10px] border-2 px-3 py-1 text-sm font-semibold',
                  TAB[step.state],
                )}
              >
                <span className="font-mono text-[11px] opacity-55">{stepNum}</span>
                <span>{step.title}</span>
              </h4>
            </div>
            <div className={cn('rounded-[14px] border-2 px-4 pt-6 pb-4', BOX[step.state])}>
              <div className="flex items-center justify-between gap-4">
                <p className="min-w-0 text-base break-words">{step.description}</p>
                <StepMark state={step.state} fill={color.fill} />
              </div>
              {slots[step.id]}
            </div>
          </div>
        )}
      </li>
    );
  };

  return (
    <article
      data-board-card
      aria-label={`Request: ${group.title}`}
      className="@container relative w-full min-w-0 cursor-default px-6 py-10 motion-safe:animate-[backdrop-rise_420ms_cubic-bezier(0.22,1,0.36,1)_both] xl:px-10"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 800 600"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 size-full"
      >
        <path d={CLOUDS[(index + 1) % 3]} className={color.shade} />
        <path d={CLOUDS[index % 3]} className={color.cloud} />
      </svg>

      <div className="relative mx-auto flex w-full max-w-[580px] min-w-0 flex-col items-center">
        <header
          className={cn(
            'max-w-full min-w-0 rounded-[14px] border-2 border-black px-5 py-2.5 text-center shadow-[3px_3px_0_#000] transition-transform duration-200 @[560px]:-rotate-[0.8deg] @[560px]:hover:rotate-0',
            color.fill,
          )}
        >
          {heading ? <p className="truncate text-base font-bold">{heading}</p> : null}
          <h3 className="line-clamp-2 max-w-[360px] text-base font-semibold break-words">
            {group.title}
          </h3>
          <p className="tabular text-[13px] text-ink/75">{formatDateTime(group.requestedAt)}</p>
        </header>

        <ol className="w-full">{now.map((step, i) => renderStep(step, i))}</ol>

        {later.length > 0 ? (
          <>
            <div
              id={laterId}
              inert={!open}
              className={cn(
                'grid w-full transition-[grid-template-rows,opacity] duration-300',
                open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
              )}
            >
              <ol className="min-h-0 overflow-hidden px-1 pb-2" start={now.length + 1}>
                {later.map((step, i) => renderStep(step, now.length + i))}
              </ol>
            </div>
            <button
              type="button"
              aria-expanded={open}
              aria-controls={laterId}
              onClick={() => setOpen((v) => !v)}
              className="mt-3 inline-flex h-10 cursor-pointer items-center gap-1.5 px-3 text-sm font-medium text-ink-2 underline decoration-black/25 underline-offset-4 hover:text-ink hover:decoration-black"
            >
              {open ? 'Hide upcoming steps' : `Show all ${steps.length} steps`}
              <ChevronDown
                aria-hidden
                size={15}
                strokeWidth={1.75}
                className={cn('transition-transform duration-300', open && 'rotate-180')}
              />
            </button>
          </>
        ) : null}
      </div>
    </article>
  );
}
