import { TriangleAlert } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { PROBLEM_SOURCES, ProblemListQuery } from '@/contracts';
import { getDataSource } from '@/data-access/server';
import { formatCount, formatDateTime } from '@/client/format';
import { parseQuery, type RawSearchParams } from '@/client/search-params';
import { PROBLEM_SOURCE_LABEL } from '@/components/copy/labels';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterSelect, Toolbar } from '@/components/ui/ListToolbar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { Table, Td, Th, Tr } from '@/components/ui/Table';

export const metadata: Metadata = { title: 'Problems' };

/**
 * S-09 Problems (FR-22): a read-only list. The portal shows the problem and the Central Manager decides what
 * to do; there is deliberately no resolve, assign or close action (Q-02, Q-31).
 */
export default async function ProblemsPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const sp = await searchParams;
  const query = parseQuery(ProblemListQuery, sp);
  const data = getDataSource();
  const [problems, labs] = await Promise.all([data.listProblems(query), data.listLabOptions()]);
  const filtered = Boolean(query.labId || query.source);
  return (
    <>
      <PageHeader
        title="Problems"
        description="Items reported missing or damaged. Each line opens the item's history."
      />
      <Toolbar
        count={`${formatCount(problems.page.total)} ${problems.page.total === 1 ? 'problem' : 'problems'}`}
      >
        <FilterSelect
          label="Source"
          param="source"
          options={PROBLEM_SOURCES.map((s) => ({ value: s, label: PROBLEM_SOURCE_LABEL[s] }))}
        />
        <FilterSelect
          label="Lab"
          param="labId"
          options={labs.map((l) => ({ value: l.id, label: l.name }))}
        />
      </Toolbar>
      {problems.data.length ? (
        <Table caption={`Problems${filtered ? ', filtered' : ''}`}>
          <thead>
            <tr>
              <Th>Reported</Th>
              <Th>Source</Th>
              <Th>Item</Th>
              <Th align="right">Qty</Th>
              <Th>Lab</Th>
              <Th>Reported by</Th>
              <Th>Note</Th>
            </tr>
          </thead>
          <tbody>
            {problems.data.map((p) => (
              <Tr key={p.id}>
                <Td className="whitespace-nowrap">{formatDateTime(p.reportedAt)}</Td>
                <Td className="whitespace-nowrap">
                  <Badge>{PROBLEM_SOURCE_LABEL[p.source]}</Badge>
                </Td>
                <Td className="whitespace-nowrap">
                  <Link href={p.itemHistoryHref} className="text-accent hover:underline">
                    {p.item.name}
                  </Link>
                </Td>
                <Td align="right">{formatCount(p.quantity)}</Td>
                <Td className="whitespace-nowrap">{p.lab?.name ?? 'Central store'}</Td>
                <Td className="whitespace-nowrap">{p.reportedBy.name}</Td>
                <Td className="max-w-[280px] text-ink-2">{p.note ?? ''}</Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <EmptyState
          icon={TriangleAlert}
          title={filtered ? 'No problems match these filters' : 'No problems reported'}
        >
          {filtered
            ? 'Choose another source or lab.'
            : 'Flagged, missing and damaged items appear here.'}
        </EmptyState>
      )}
      <Pagination page={problems.page} path="/cm/problems" params={sp} />
    </>
  );
}
