import { Building2, Check } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { LAB_LIFECYCLES, LAB_LIFECYCLE_LABEL, LabListQuery } from '@/contracts';
import { getDataSource } from '@/data-access/server';
import { formatCount, formatDate } from '@/client/format';
import { parseQuery, type RawSearchParams } from '@/client/search-params';
import { LabFormDrawer } from '@/app/(cm)/cm/labs/_components/LabFormDrawer';
import { staffOptions } from '@/app/(cm)/cm/labs/_components/staff-options';
import { LabStatusBadge } from '@/components/domain/StatusBadge';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterSelect, SearchField, Toolbar } from '@/components/ui/ListToolbar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { Sub, Table, Td, Th, Tr } from '@/components/ui/Table';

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
          options={LAB_LIFECYCLES.map((l) => ({ value: l, label: LAB_LIFECYCLE_LABEL[l] }))}
        />
        <FilterSelect
          label="Sort"
          param="sort"
          allLabel="Lab name"
          options={[
            { value: '-items', label: 'Most items' },
            { value: 'audit', label: 'Oldest audit first' },
          ]}
        />
      </Toolbar>
      {labs.data.length ? (
        <Table caption={`Labs${filtered ? ', filtered' : ''}`}>
          <thead>
            <tr>
              <Th>Lab</Th>
              <Th>Status</Th>
              <Th>Lab Associate</Th>
              <Th>Instructor</Th>
              <Th align="right">Items</Th>
              <Th>Latest audit</Th>
              <Th>Today</Th>
            </tr>
          </thead>
          <tbody>
            {labs.data.map((l) => (
              <Tr key={l.id}>
                <Td>
                  <Link href={`/cm/labs/${l.id}`} className="text-accent hover:underline">
                    {l.name}
                  </Link>
                  <Sub>
                    {l.collegeName} · {l.location}
                  </Sub>
                </Td>
                <Td className="whitespace-nowrap">
                  <LabStatusBadge lifecycle={l.lifecycle} />
                </Td>
                <Td className="whitespace-nowrap">
                  {l.labAssociate?.name ?? <span className="text-warning-fg">Not assigned</span>}
                </Td>
                <Td className="whitespace-nowrap">
                  {l.instructor?.name ?? <span className="text-warning-fg">Not assigned</span>}
                </Td>
                <Td align="right">{formatCount(l.itemCount)}</Td>
                <Td className="whitespace-nowrap">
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
                    <span className="flex items-center gap-1 text-success-fg">
                      <Check aria-hidden size={14} strokeWidth={1.5} />
                      Day closed
                    </span>
                  ) : (
                    <span className="text-ink-2">Not closed</span>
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
