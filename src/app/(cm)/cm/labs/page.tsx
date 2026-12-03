import { Building2, RotateCcw } from 'lucide-react';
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
import { Table, Td, Th, Tr } from '@/components/ui/Table';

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
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-accent transition-colors duration-150 hover:bg-accent-subtle hover:text-accent-hover"
          >
            <RotateCcw aria-hidden size={13} strokeWidth={1.75} />
            Reset filters
          </Link>
        ) : null}
      </Toolbar>
      {labs.data.length ? (
        <Table
          caption={`Labs${filtered ? ', filtered' : ''}`}
          fixed
          className="[&>table]:min-w-[920px]"
        >
          <thead>
            <tr>
              <Th className="w-[30%]">Lab</Th>
              <Th className="w-[128px]">Status</Th>
              <Th className="w-[15%]">{labManagerLabel}</Th>
              <Th className="w-[15%]">Instructor</Th>
              <Th align="right" className="w-[76px]">
                Items
              </Th>
              <Th className="w-[118px]">Latest audit</Th>
              <Th className="w-[124px]">Day-end today</Th>
            </tr>
          </thead>
          <tbody>
            {labs.data.map((l) => (
              <Tr key={l.id}>
                <Td truncate>
                  <Link
                    href={`/cm/labs/${l.id}`}
                    title={l.name}
                    className="block cursor-pointer truncate font-medium text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
                  >
                    {l.name}
                  </Link>
                  <span
                    title={`${l.collegeName} · ${l.location}`}
                    className="mt-0.5 block truncate text-xs text-ink-3"
                  >
                    {l.collegeName} · {l.location}
                  </span>
                </Td>
                <Td className="whitespace-nowrap">
                  <LabStatusBadge lifecycle={l.lifecycle} />
                </Td>
                <Td truncate>
                  {l.labAssociate ? (
                    <span title={l.labAssociate.name}>{l.labAssociate.name}</span>
                  ) : (
                    <span className="text-warning-fg">Not assigned</span>
                  )}
                </Td>
                <Td truncate>
                  {l.instructor ? (
                    <span title={l.instructor.name}>{l.instructor.name}</span>
                  ) : (
                    <span className="text-warning-fg">Not assigned</span>
                  )}
                </Td>
                <Td align="right" className="font-medium">
                  {formatCount(l.itemCount)}
                </Td>
                <Td className="tabular whitespace-nowrap">
                  {l.latestAuditDate ? (
                    formatDate(l.latestAuditDate)
                  ) : (
                    <span className="text-ink-3">No audit yet</span>
                  )}
                </Td>
                <Td className="whitespace-nowrap">
                  {l.lifecycle !== 'ACTIVE' ? (
                    <span className="text-ink-3">—</span>
                  ) : l.dayClosedToday ? (
                    <Badge tone="success" marker="●">
                      Closed
                    </Badge>
                  ) : (
                    <Badge tone="warning" marker="●">
                      Not closed
                    </Badge>
                  )}
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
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
