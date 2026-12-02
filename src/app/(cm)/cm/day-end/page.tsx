import { Check, ClipboardList } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { IsoDate, Uuid } from '@/contracts/api/common';
import { getDataSource } from '@/data-access/server';
import { parseDayEndStatus, summariseDayEnd } from '@/data-access/views-audits';
import { formatCount, formatDate, formatDateTime } from '@/client/format';
import { first, type RawSearchParams } from '@/client/search-params';
import { LabStatusBadge } from '@/components/domain/StatusBadge';
import { EmptyState } from '@/components/ui/EmptyState';
import { Toolbar } from '@/components/ui/ListToolbar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Table, Td, Th, Tr } from '@/components/ui/Table';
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

  return (
    <>
      <PageHeader
        title="Day-End Checklist"
        description="Which campuses completed their end-of-day checklist. You review submitted checklists here; Lab Associates complete them. Times are in IST."
        actions={
          <Link href="/cm/settings/checklist" className="text-sm text-accent hover:underline">
            Checklist settings
          </Link>
        }
      />
      <Toolbar>
        <DayPicker max={today} />
        <CampusFilter
          options={labs
            .filter((l) => l.lifecycle !== 'DEACTIVATED')
            .map((l) => ({ value: l.id, label: l.name, hint: l.collegeName }))}
        />
        <nav aria-label="Completion" className="flex gap-1">
          {STATUS_LINKS.map((s) => (
            <Link
              key={s.key}
              href={statusHref(s.key)}
              aria-current={status === s.key ? 'page' : undefined}
              className={
                status === s.key
                  ? 'rounded-sm border border-accent bg-accent-bg px-2.5 py-1 text-sm font-medium text-accent'
                  : 'rounded-sm border border-line-strong px-2.5 py-1 text-sm text-ink-2 hover:bg-subtle'
              }
            >
              {s.label}
            </Link>
          ))}
        </nav>
      </Toolbar>
      <p className="mb-3 text-sm text-ink-2" aria-live="polite">
        <span className="font-medium text-ink">{formatDate(day)}</span>
        {day === today ? ' (today)' : ''} · {formatCount(completed)} completed ·{' '}
        {formatCount(notCompleted)} not completed · {formatCount(activeTotal)} active{' '}
        {activeTotal === 1 ? 'campus' : 'campuses'}
      </p>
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
            {visible.map((r) => (
              <Tr key={r.lab.id} className="align-top">
                <Td>
                  <Link href={`/cm/labs/${r.lab.id}`} className="text-accent hover:underline">
                    {r.lab.name}
                  </Link>{' '}
                  {r.lab.lifecycle === 'CLOSING' ? <LabStatusBadge lifecycle="CLOSING" /> : null}
                </Td>
                <Td className="whitespace-nowrap">
                  {r.closed ? (
                    <span className="flex items-center gap-1 text-success-fg">
                      <Check aria-hidden size={14} strokeWidth={1.5} />
                      Completed
                    </span>
                  ) : (
                    <span className="text-ink-2">– Not completed</span>
                  )}
                </Td>
                <Td>{r.record?.closedByName ?? ''}</Td>
                <Td className="whitespace-nowrap">
                  {r.record ? formatDateTime(r.record.closedAt) : ''}
                </Td>
                <Td>
                  {r.record ? (
                    <details>
                      <summary className="cursor-pointer text-accent hover:underline">
                        View answers
                      </summary>
                      <p className="mt-2 text-xs text-ink-3">
                        Checklist version from {formatDate(r.record.checklistEffectiveFrom)}. This
                        record cannot be changed.
                      </p>
                      <ul className="mt-1 space-y-1">
                        {r.answers.map((a) => (
                          <li key={a.id} className="flex items-start gap-1.5">
                            <span
                              aria-hidden
                              className={a.ticked ? 'text-success-fg' : 'text-danger-fg'}
                            >
                              {a.ticked ? '✓' : '✗'}
                            </span>
                            <span>
                              {a.label}
                              <span className="sr-only">
                                {a.ticked ? ' (done)' : ' (not done)'}
                              </span>
                            </span>
                          </li>
                        ))}
                      </ul>
                    </details>
                  ) : (
                    <span className="text-ink-3">—</span>
                  )}
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <EmptyState icon={ClipboardList} title="No campuses match these filters">
          Choose another day or campus, or show all.
        </EmptyState>
      )}
      <p className="mt-2 text-sm text-ink-3">
        The counts cover Active campuses. Whether a closing campus must complete its day is awaiting
        a product decision.
      </p>
    </>
  );
}
