import {
  Calendar,
  Check,
  ChevronRight,
  ClipboardList,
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
          className="inline-flex h-9 max-w-full items-center gap-0.5 rounded-md border border-line bg-surface p-0.5 shadow-xs"
        >
          {STATUS_LINKS.map((s) => {
            const active = status === s.key;
            return (
              <Link
                key={s.key}
                href={statusHref(s.key)}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'inline-flex h-full cursor-pointer items-center rounded-sm px-2.5 text-sm font-medium whitespace-nowrap transition-colors duration-150',
                  active
                    ? 'bg-accent text-white shadow-xs'
                    : 'text-ink-2 hover:bg-subtle hover:text-brand-navy',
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
        className={cn(
          'mb-3.5 flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg border px-3.5 py-2.5 text-sm',
          isToday ? 'border-line bg-surface shadow-card' : 'border-neutral-line bg-neutral-bg/80',
        )}
      >
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {isToday ? (
            <Calendar aria-hidden size={15} strokeWidth={1.75} className="shrink-0 text-accent" />
          ) : (
            <History
              aria-hidden
              size={15}
              strokeWidth={1.75}
              className="shrink-0 text-neutral-fg"
            />
          )}
          <span className="tabular font-semibold text-brand-navy">{formatDate(day)}</span>
          {isToday ? (
            <Badge tone="info" marker="●">
              Today
            </Badge>
          ) : (
            <>
              <Badge tone="neutral" marker="◆">
                Historical record
              </Badge>
              <Link
                href={todayHref}
                className="cursor-pointer text-xs font-medium text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
              >
                Back to today
              </Link>
            </>
          )}
        </div>
        <div className="tabular flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-2">
          <span>
            <strong className="font-semibold text-success-fg">{formatCount(completed)}</strong>{' '}
            completed
          </span>
          <span aria-hidden className="text-line-strong">
            ·
          </span>
          <span>
            <strong
              className={cn('font-semibold', notCompleted > 0 ? 'text-warning-fg' : 'text-ink')}
            >
              {formatCount(notCompleted)}
            </strong>{' '}
            not completed
          </span>
          <span aria-hidden className="text-line-strong">
            ·
          </span>
          <span>
            <strong className="font-semibold text-ink">{formatCount(activeTotal)}</strong> active{' '}
            {activeTotal === 1 ? 'campus' : 'campuses'}
          </span>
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
                  <Td className="min-w-[160px] py-3 [vertical-align:top]">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <Link
                        href={`/cm/labs/${r.lab.id}`}
                        className="cursor-pointer font-medium text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
                      >
                        {r.lab.name}
                      </Link>
                      {r.lab.lifecycle === 'CLOSING' ? (
                        <LabStatusBadge lifecycle="CLOSING" />
                      ) : null}
                    </div>
                  </Td>
                  <Td className="py-3 whitespace-nowrap [vertical-align:top]">
                    {r.closed ? (
                      <Badge tone="success" marker="●">
                        Completed
                      </Badge>
                    ) : (
                      <Badge tone="warning" marker="●">
                        Not completed
                      </Badge>
                    )}
                  </Td>
                  <Td className="py-3 whitespace-nowrap [vertical-align:top]">
                    {r.record?.closedByName ? (
                      <span className="text-ink">{r.record.closedByName}</span>
                    ) : (
                      <span className="text-ink-3">—</span>
                    )}
                  </Td>
                  <Td className="tabular py-3 whitespace-nowrap [vertical-align:top]">
                    {r.record ? (
                      <span className="text-ink-2">{formatDateTime(r.record.closedAt)}</span>
                    ) : (
                      <span className="text-ink-3">—</span>
                    )}
                  </Td>
                  <Td className="min-w-[220px] py-3 [vertical-align:top]">
                    {r.record ? (
                      <details className="group/details min-w-0">
                        <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 py-1 text-xs font-medium text-accent transition-colors duration-150 select-none hover:border-accent-line hover:bg-accent-subtle hover:text-accent-hover [&::-webkit-details-marker]:hidden">
                          <ChevronRight
                            aria-hidden
                            size={14}
                            strokeWidth={2}
                            className="shrink-0 transition-transform duration-150 group-open/details:rotate-90"
                          />
                          <span>View answers</span>
                          {r.answers.length > 0 ? (
                            <span className="tabular text-ink-3">
                              ({formatCount(tickedCount)}/{formatCount(r.answers.length)})
                            </span>
                          ) : null}
                        </summary>
                        <div className="mt-2.5 min-w-0 rounded-md border border-line bg-brand-surface p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2 text-xs text-ink-3">
                            <span className="tabular">
                              Checklist version from {formatDate(r.record.checklistEffectiveFrom)}
                            </span>
                            <span className="inline-flex items-center gap-1 font-medium text-ink-2">
                              <Lock aria-hidden size={12} strokeWidth={1.75} />
                              Read-only
                            </span>
                          </div>
                          <ul
                            className="mt-2 space-y-1.5"
                            aria-label={`Checklist answers for ${r.lab.name}`}
                          >
                            {r.answers.map((a) => (
                              <li
                                key={a.id}
                                className="flex items-start gap-2 text-xs leading-[18px]"
                              >
                                {a.ticked ? (
                                  <span
                                    aria-hidden
                                    className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-sm border border-success-line bg-success-bg text-success-fg"
                                  >
                                    <Check size={11} strokeWidth={2.5} />
                                  </span>
                                ) : (
                                  <span
                                    aria-hidden
                                    className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-sm border border-danger-line bg-danger-bg text-danger-fg"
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
                      <span className="text-ink-3">—</span>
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

      <p className="mt-3 text-xs text-ink-3">
        The counts cover Active campuses. Whether a closing campus must complete its day is awaiting
        a product decision.
      </p>
    </div>
  );
}
