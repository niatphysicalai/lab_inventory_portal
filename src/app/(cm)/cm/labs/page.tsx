import { Building2, CheckCircle2, Clock, RotateCcw } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { LAB_LIFECYCLES, LAB_LIFECYCLE_LABEL, LabListQuery } from '@/contracts';
import { getDataSource } from '@/data-access/server';
import { formatCount, formatDate } from '@/client/format';
import { parseQuery, type RawSearchParams } from '@/client/search-params';
import { LabFormDrawer } from '@/app/(cm)/cm/labs/_components/LabFormDrawer';
import { staffOptions } from '@/app/(cm)/cm/labs/_components/staff-options';
import { displayRole } from '@/components/copy/labels';
import { LabStatusBadge } from '@/components/domain/StatusBadge';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterSelect, SearchField, Toolbar } from '@/components/ui/ListToolbar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';

export const metadata: Metadata = { title: 'Labs' };

/** S-02 Labs: every lab, Active, Closing or Deactivated (FR-19, FR-03). */
export default async function LabsPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const sp = await searchParams;
  const query = parseQuery(LabListQuery, sp);
  const data = getDataSource();
  const [labs, staff] = await Promise.all([data.listLabs(query), staffOptions(data)]);
  const filtered = Boolean(query.q || query.lifecycle);
  const labManagerLabel = displayRole('LAB_ASSOCIATE');

  return (
    <>
      <PageHeader
        title="Labs"
        description="All campus labs, their staff and stock."
        actions={<LabFormDrawer mode="create" {...staff} />}
      />
      <Toolbar count={`${formatCount(labs.page.total)} ${labs.page.total === 1 ? 'lab' : 'labs'}`}>
        <SearchField label="Search labs" placeholder="Search lab, college or place" />
        <FilterSelect
          label="Status"
          param="lifecycle"
          allLabel="All statuses"
          options={LAB_LIFECYCLES.map((l) => ({ value: l, label: LAB_LIFECYCLE_LABEL[l] }))}
        />
        <FilterSelect
          label="Sort"
          param="sort"
          allLabel="Lab name"
          prefix
          options={[
            { value: '-items', label: 'Most items' },
            { value: 'audit', label: 'Oldest audit first' },
          ]}
        />
        {filtered ? (
          <Link
            href="/cm/labs"
            className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full px-4 text-xs font-medium text-accent transition-colors duration-150 hover:bg-accent-subtle hover:text-accent-hover"
          >
            <RotateCcw aria-hidden size={13} strokeWidth={1.75} />
            Reset filters
          </Link>
        ) : null}
      </Toolbar>
      {labs.data.length ? (
        <ul
          aria-label={`Labs${filtered ? ', filtered' : ''}`}
          className="grid grid-cols-2 gap-5 min-[1280px]:grid-cols-3 min-[1760px]:grid-cols-4"
        >
          {labs.data.map((l) => (
            <li
              key={l.id}
              className="flex min-w-0 flex-col rounded-lg border border-line bg-surface p-5 shadow-card transition-colors duration-150 hover:border-line-strong"
            >
              <div className="flex items-start gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-sky text-ink">
                  <Building2 aria-hidden size={20} strokeWidth={1.75} />
                </span>
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/cm/labs/${l.id}`}
                    title={l.name}
                    className="block cursor-pointer truncate text-lg font-semibold tracking-[-0.02em] text-ink transition-colors duration-150 hover:text-accent hover:underline"
                  >
                    {l.name}
                  </Link>
                  <span
                    title={`${l.collegeName} · ${l.location}`}
                    className="mt-0.5 line-clamp-2 min-[1280px]:min-h-8 text-xs text-ink-2"
                  >
                    {l.collegeName} · {l.location}
                  </span>
                </div>
              </div>
              <dl className="mt-4 flex flex-1 flex-col text-sm">
                <div className="flex items-center justify-between gap-3 py-1.5">
                  <dt className="shrink-0 text-ink-2">Status</dt>
                  <dd>
                    <LabStatusBadge lifecycle={l.lifecycle} />
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-1.5">
                  <dt className="shrink-0 text-ink-2">{labManagerLabel}</dt>
                  <dd className="min-w-0 truncate font-medium text-ink">
                    {l.labAssociate ? (
                      <span title={l.labAssociate.name}>{l.labAssociate.name}</span>
                    ) : (
                      <span className="text-warning-fg">Not assigned</span>
                    )}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-1.5">
                  <dt className="shrink-0 text-ink-2">Instructor</dt>
                  <dd className="min-w-0 truncate font-medium text-ink">
                    {l.instructor ? (
                      <span title={l.instructor.name}>{l.instructor.name}</span>
                    ) : (
                      <span className="text-warning-fg">Not assigned</span>
                    )}
                  </dd>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <div className="min-w-0 rounded-2xl bg-[#f4f5f1] px-4 py-3">
                    <dt className="text-xs text-ink-2">Items</dt>
                    <dd className="tabular mt-1 text-2xl font-semibold tracking-[-0.03em] text-ink">
                      {formatCount(l.itemCount)}
                    </dd>
                  </div>
                  <div className="flex min-w-0 flex-col rounded-2xl bg-[#f4f5f1] px-4 py-3">
                    <dt className="text-xs text-ink-2">Latest audit</dt>
                    <dd className="tabular mt-1 flex flex-1 items-center text-base font-semibold text-ink">
                      {l.latestAuditDate ? (
                        formatDate(l.latestAuditDate)
                      ) : (
                        <span className="text-sm font-normal text-ink-2">No audit yet</span>
                      )}
                    </dd>
                  </div>
                </div>
                <div className="mt-4 flex min-h-6 items-center justify-between gap-3">
                  <dt className="text-ink-2">Day-end today</dt>
                  <dd>
                    {l.lifecycle !== 'ACTIVE' ? (
                      <span className="text-ink-3">—</span>
                    ) : l.dayClosedToday ? (
                      <Badge tone="success" icon={CheckCircle2}>
                        Closed
                      </Badge>
                    ) : (
                      <Badge tone="warning" icon={Clock}>
                        Not closed
                      </Badge>
                    )}
                  </dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={Building2}
          title={filtered ? 'No labs match these filters' : 'No labs yet'}
        >
          {filtered
            ? 'Clear the search or choose another status.'
            : 'Create the first campus lab to start.'}
        </EmptyState>
      )}
      <Pagination page={labs.page} path="/cm/labs" params={sp} />
    </>
  );
}
