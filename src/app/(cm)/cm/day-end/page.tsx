import {
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Clock,
  History,
  Lock,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { IsoDate, Uuid } from '@/contracts/api/common';
import { getDataSource } from '@/data-access/server';
import { parseDayEndStatus, summariseDayEnd } from '@/data-access/views-audits';
import { formatCount, formatDate, formatDateTime } from '@/client/format';
import { first, type RawSearchParams } from '@/client/search-params';
import { LabStatusBadge } from '@/components/domain/StatusBadge';
import { Badge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Toolbar } from '@/components/ui/ListToolbar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Table, Td, Th, Tr } from '@/components/ui/Table';
import { cn } from '@/components/ui/cn';
import { CampusFilter, DayPicker } from '@/app/(cm)/cm/audits/AuditFilters';

export const metadata: Metadata = { title: 'Day-End Checklist' };

const STATUS_LINKS = [
  { key: 'all', label: 'All' },
  { key: 'completed', label: 'Completed' },
  { key: 'open', label: 'Not completed' },
] as const;

/** Count tile: the number is first in the DOM (so it reads "3 completed") and drawn under its label. */
const COUNT_TILE =
  'flex min-w-0 flex-col-reverse justify-between gap-2 rounded-lg border border-line p-4 text-sm font-medium text-ink shadow-card xl:p-5';
const COUNT_LABEL = 'block first-letter:uppercase';
const COUNT_NUMBER = 'tabular text-2xl font-semibold tracking-[-0.03em]';

/** Keeps the first line of every cell level when a row's answers are open. */
const CELL_LINE = 'flex min-h-9 items-center';

/**
 * Day-End Checklist (FR-17, D-029): which campuses completed the checklist on a given IST day. A day counts
 * as closed only when the submitted record exists. Past records are read-only and show the checklist version
 * that was in force. Filters live in the URL: date, campus, status.
 */
export default async function DayEndPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const sp = await searchParams;
  const data = getDataSource();
  const today = data.today();
  const dateParam = IsoDate.safeParse(first(sp.date)).data;
  const day = dateParam && dateParam <= today ? dateParam : today;
  const isToday = day === today;
  const campus = Uuid.safeParse(first(sp.campus)).data;
  const status = parseDayEndStatus(first(sp.status));
  const [labs, allRows] = await Promise.all([
    data.listLabOptions(),
    data.listDayEndChecklist({ day }),
  ]);
  const inCampus = campus ? allRows.filter((r) => r.lab.id === campus) : allRows;
  const { completed, notCompleted, activeTotal, visible } = summariseDayEnd(inCampus, status);

  const statusHref = (key: string) => {
    const q = new URLSearchParams();
    if (dateParam) q.set('date', day);
    if (campus) q.set('campus', campus);
    if (key !== 'all') q.set('status', key);
    const qs = q.toString();
    return qs ? `/cm/day-end?${qs}` : '/cm/day-end';
  };

  const todayHref = (() => {
    const q = new URLSearchParams();
    if (campus) q.set('campus', campus);
    if (status !== 'all') q.set('status', status);
    const qs = q.toString();
    return qs ? `/cm/day-end?${qs}` : '/cm/day-end';
  })();

  const hasActiveFilters = Boolean(dateParam || campus || status !== 'all');

  return (
    <div className="min-w-0">
      <PageHeader
        title="Day-End Checklist"
        description="Monitor campus day-end checklist completion. Lab Managers submit these records; times are in IST."
        actions={
          <LinkButton
            href="/cm/settings/checklist"
            variant="secondary"
            size="sm"
            icon={SlidersHorizontal}
          >
            Checklist settings
          </LinkButton>
        }
      />

      <Toolbar>
        <DayPicker max={today} />
        <CampusFilter
          options={labs
            .filter((l) => l.lifecycle !== 'DEACTIVATED')
            .map((l) => ({ value: l.id, label: l.name, hint: l.collegeName }))}
        />
        <nav
          aria-label="Completion status"
          className="ml-auto inline-flex h-10 max-w-full items-center gap-1 rounded-full border border-line bg-neutral-bg p-1"
        >
          {STATUS_LINKS.map((s) => {
            const active = status === s.key;
            return (
              <Link
                key={s.key}
                href={statusHref(s.key)}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'inline-flex h-full cursor-pointer items-center rounded-full px-3.5 text-sm font-medium whitespace-nowrap transition-colors duration-150',
                  active
                    ? 'bg-[#3c3c39] font-semibold text-white'
                    : 'text-ink-2 hover:bg-surface hover:text-ink',
                )}
              >
                {s.label}
              </Link>
            );
          })}
        </nav>
      </Toolbar>

      <div
        aria-live="polite"
        className="dot-board mb-5 grid min-w-0 grid-cols-[minmax(0,1.7fr)_repeat(3,minmax(0,1fr))] gap-3 rounded-[24px] border border-line p-3 xl:gap-4 xl:p-4"
      >
        <div className="flex min-w-0 items-center gap-3.5 rounded-lg border border-line bg-surface p-4 shadow-card xl:p-5">
          <span
            className={cn(
              'grid size-11 shrink-0 place-items-center rounded-2xl text-ink',
              isToday ? 'bg-sky' : 'bg-lilac',
            )}
          >
            {isToday ? (
              <Calendar aria-hidden size={20} strokeWidth={1.75} />
            ) : (
              <History aria-hidden size={20} strokeWidth={1.75} />
            )}
          </span>
          <div className="flex min-w-0 flex-col items-start gap-1.5">
            <span className="tabular text-xl font-semibold tracking-[-0.03em] whitespace-nowrap text-ink">
              {formatDate(day)}
            </span>
            {isToday ? (
              <Badge tone="info" icon={Calendar}>
                Today
              </Badge>
            ) : (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <Badge tone="neutral" icon={History}>
                  Historical record
                </Badge>
                <Link
                  href={todayHref}
                  className="cursor-pointer text-xs font-medium text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
                >
                  Back to today
                </Link>
              </div>
            )}
          </div>
        </div>
        <div className={cn(COUNT_TILE, 'bg-sage')}>
          <strong className={COUNT_NUMBER}>{formatCount(completed)}</strong>{' '}
          <span className={COUNT_LABEL}>completed</span>
        </div>
        <div className={cn(COUNT_TILE, notCompleted > 0 ? 'bg-apricot' : 'bg-surface')}>
          <strong className={COUNT_NUMBER}>{formatCount(notCompleted)}</strong>{' '}
          <span className={COUNT_LABEL}>not completed</span>
        </div>
        <div className={cn(COUNT_TILE, 'bg-surface')}>
          <strong className={COUNT_NUMBER}>{formatCount(activeTotal)}</strong>{' '}
          <span className={COUNT_LABEL}>active {activeTotal === 1 ? 'campus' : 'campuses'}</span>
        </div>
      </div>

      {visible.length ? (
        <Table caption={`Day-end checklist for ${formatDate(day)}`}>
          <thead>
            <tr>
              <Th>Campus</Th>
              <Th>Status</Th>
              <Th>Closed by</Th>
              <Th className="whitespace-nowrap">Completed at (IST)</Th>
              <Th>Submitted checklist</Th>
            </tr>
          </thead>
          <tbody>
            {visible.map((r) => {
              const tickedCount = r.answers.filter((a) => a.ticked).length;
              return (
                <Tr key={r.lab.id}>
                  <Td className="min-w-[190px] py-3 align-top!">
                    <div className="flex min-h-9 min-w-0 items-center gap-3">
                      <span
                        aria-hidden
                        className="grid size-9 shrink-0 place-items-center rounded-2xl bg-sky-soft text-ink"
                      >
                        <Building2 size={16} strokeWidth={1.75} />
                      </span>
                      <span className="flex min-w-0 flex-wrap items-center gap-2">
                        <Link
                          href={`/cm/labs/${r.lab.id}`}
                          className="min-w-0 cursor-pointer font-semibold break-words text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
                        >
                          {r.lab.name}
                        </Link>
                        {r.lab.lifecycle === 'CLOSING' ? (
                          <LabStatusBadge lifecycle="CLOSING" />
                        ) : null}
                      </span>
                    </div>
                  </Td>
                  <Td className="py-3 whitespace-nowrap align-top!">
                    <div className={CELL_LINE}>
                      {r.closed ? (
                        <Badge tone="success" icon={CheckCircle2}>
                          Completed
                        </Badge>
                      ) : (
                        <Badge tone="warning" icon={Clock}>
                          Not completed
                        </Badge>
                      )}
                    </div>
                  </Td>
                  <Td className="py-3 whitespace-nowrap align-top!">
                    <div className={CELL_LINE}>
                      {r.record?.closedByName ? (
                        <span className="text-ink">{r.record.closedByName}</span>
                      ) : (
                        <span className="text-ink-3">—</span>
                      )}
                    </div>
                  </Td>
                  <Td className="tabular py-3 whitespace-nowrap align-top!">
                    <div className={CELL_LINE}>
                      {r.record ? (
                        <span className="text-ink-2">{formatDateTime(r.record.closedAt)}</span>
                      ) : (
                        <span className="text-ink-3">—</span>
                      )}
                    </div>
                  </Td>
                  <Td className="w-[34%] min-w-[240px] py-3 align-top!">
                    {r.record ? (
                      <details className="group/details min-w-0">
                        <summary className="inline-flex cursor-pointer list-none items-center my-0.5 h-8 gap-1.5 rounded-full border border-line bg-surface pr-3.5 pl-2.5 text-xs font-semibold text-ink transition-colors duration-150 select-none group-open/details:bg-sky-soft hover:bg-sky-soft [&::-webkit-details-marker]:hidden">
                          <ChevronRight
                            aria-hidden
                            size={14}
                            strokeWidth={2}
                            className="shrink-0 transition-transform duration-150 group-open/details:rotate-90"
                          />
                          <span>View answers</span>
                          {r.answers.length > 0 ? (
                            <span className="tabular font-medium text-ink-2">
                              ({formatCount(tickedCount)}/{formatCount(r.answers.length)})
                            </span>
                          ) : null}
                        </summary>
                        <div className="mt-2 mb-1 min-w-0 rounded-2xl bg-[#f4f5f1] p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-2">
                            <span className="tabular">
                              Checklist version from {formatDate(r.record.checklistEffectiveFrom)}
                            </span>
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-surface px-2.5 py-1 font-medium text-ink-2">
                              <Lock aria-hidden size={12} strokeWidth={1.75} />
                              Read-only
                            </span>
                          </div>
                          <ul
                            className="mt-3 space-y-2.5"
                            aria-label={`Checklist answers for ${r.lab.name}`}
                          >
                            {r.answers.map((a) => (
                              <li key={a.id} className="flex items-start gap-2.5 text-sm">
                                {a.ticked ? (
                                  <span
                                    aria-hidden
                                    className="grid size-5 shrink-0 place-items-center rounded-full bg-sage text-ink"
                                  >
                                    <Check size={11} strokeWidth={2.5} />
                                  </span>
                                ) : (
                                  <span
                                    aria-hidden
                                    className="grid size-5 shrink-0 place-items-center rounded-full bg-coral text-ink"
                                  >
                                    <X size={11} strokeWidth={2.5} />
                                  </span>
                                )}
                                <span
                                  className={cn(
                                    'min-w-0 flex-1',
                                    a.ticked ? 'text-ink' : 'text-ink-2',
                                  )}
                                >
                                  {a.label}
                                  <span className="sr-only">
                                    {a.ticked ? ' (done)' : ' (not done)'}
                                  </span>
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </details>
                    ) : (
                      <div className={cn(CELL_LINE, 'text-ink-3')}>—</div>
                    )}
                  </Td>
                </Tr>
              );
            })}
          </tbody>
        </Table>
      ) : (
        <EmptyState
          icon={ClipboardList}
          title="No campuses match these filters"
          action={
            hasActiveFilters ? (
              <LinkButton href="/cm/day-end" variant="secondary" size="sm">
                Reset filters
              </LinkButton>
            ) : undefined
          }
        >
          Choose another day or campus, or switch the completion filter to All.
        </EmptyState>
      )}

      <p className="mt-4 px-1 text-xs text-ink-3">
        The counts cover Active campuses. Whether a closing campus must complete its day is awaiting
        a product decision.
      </p>
    </div>
  );
}
