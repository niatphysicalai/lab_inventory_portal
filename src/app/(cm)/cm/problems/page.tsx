import { ArrowRight, RotateCcw, TriangleAlert } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { PROBLEM_SOURCES, ProblemListQuery, type ProblemSource } from '@/contracts';
import { getDataSource } from '@/data-access/server';
import { formatCount, formatDateTime } from '@/client/format';
import { parseQuery, type RawSearchParams } from '@/client/search-params';
import { PROBLEM_SOURCE_LABEL } from '@/components/copy/labels';
import { Badge, type Tone } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterSelect, Toolbar } from '@/components/ui/ListToolbar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { Table, Td, Th, Tr } from '@/components/ui/Table';

export const metadata: Metadata = { title: 'Problems' };

/** Semantic visual encoding per problem source: shape marker + tone + PRD text (never color alone). */
const PROBLEM_BADGE: Record<ProblemSource, { tone: Tone; marker: string }> = {
  AUDIT_MISSING: { tone: 'danger', marker: '▲' },
  RETURN_MISSING_OR_DAMAGED: { tone: 'danger', marker: '●' },
  FLAGGED_ON_RECEIPT: { tone: 'warning', marker: '●' },
};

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
    <div className="min-w-0">
      <PageHeader
        title="Problems"
        description="Equipment reported missing, damaged, or flagged on receipt. Open item history to review notes and photographic evidence."
      />
      <Toolbar
        count={`${formatCount(problems.page.total)} ${problems.page.total === 1 ? 'problem' : 'problems'}`}
      >
        <FilterSelect
          label="Source"
          param="source"
          allLabel="All sources"
          options={PROBLEM_SOURCES.map((s) => ({ value: s, label: PROBLEM_SOURCE_LABEL[s] }))}
        />
        <FilterSelect
          label="Campus"
          param="labId"
          allLabel="All campuses"
          options={labs.map((l) => ({ value: l.id, label: l.name }))}
        />
        {filtered ? (
          <Link
            href="/cm/problems"
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-ink-2 transition-colors duration-150 hover:bg-subtle hover:text-brand-navy"
          >
            <RotateCcw aria-hidden size={13} strokeWidth={1.75} />
            Reset filters
          </Link>
        ) : null}
      </Toolbar>
      {problems.data.length ? (
        <Table caption={`Problems${filtered ? ', filtered' : ''}`}>
          <thead>
            <tr>
              <Th>Reported</Th>
              <Th>Problem type</Th>
              <Th>Equipment</Th>
              <Th align="right">Qty</Th>
              <Th>Campus</Th>
              <Th>Reported by</Th>
              <Th>Note</Th>
              <Th align="right">
                <span className="sr-only">History</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {problems.data.map((p) => {
              const badge = PROBLEM_BADGE[p.source];
              return (
                <Tr key={p.id}>
                  <Td className="tabular whitespace-nowrap text-ink-2">
                    {formatDateTime(p.reportedAt)}
                  </Td>
                  <Td className="whitespace-nowrap">
                    <Badge tone={badge.tone} marker={badge.marker}>
                      {PROBLEM_SOURCE_LABEL[p.source]}
                    </Badge>
                  </Td>
                  <Td className="max-w-[200px]">
                    <Link
                      href={p.itemHistoryHref}
                      className="cursor-pointer font-semibold text-brand-navy transition-colors duration-150 hover:text-accent hover:underline"
                    >
                      {p.item.name}
                    </Link>
                  </Td>
                  <Td align="right" className="tabular font-medium text-ink">
                    {formatCount(p.quantity)}
                  </Td>
                  <Td className="whitespace-nowrap text-ink">{p.lab?.name ?? 'Central Store'}</Td>
                  <Td className="whitespace-nowrap text-ink-2">{p.reportedBy.name}</Td>
                  <Td className="max-w-[240px] text-ink-2">
                    {p.note ? (
                      <span className="break-words">{p.note}</span>
                    ) : (
                      <span className="text-ink-3">—</span>
                    )}
                  </Td>
                  <Td align="right" className="whitespace-nowrap">
                    <Link
                      href={p.itemHistoryHref}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-accent transition-colors duration-150 hover:bg-accent-subtle hover:text-accent-hover"
                    >
                      History
                      <ArrowRight aria-hidden size={13} strokeWidth={1.75} />
                    </Link>
                  </Td>
                </Tr>
              );
            })}
          </tbody>
        </Table>
      ) : (
        <EmptyState
          icon={TriangleAlert}
          title={filtered ? 'No problems match these filters' : 'No problems reported'}
          action={
            filtered ? (
              <LinkButton href="/cm/problems" variant="secondary" size="sm" icon={RotateCcw}>
                Reset filters
              </LinkButton>
            ) : undefined
          }
        >
          {filtered
            ? 'Choose another problem source or campus, or reset your filters.'
            : 'Flagged, missing, and damaged equipment will appear here.'}
        </EmptyState>
      )}
      <Pagination page={problems.page} path="/cm/problems" params={sp} />
    </div>
  );
}
