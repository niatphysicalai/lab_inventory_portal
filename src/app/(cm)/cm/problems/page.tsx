import { ArrowRight, RotateCcw, TriangleAlert } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { PROBLEM_SOURCES, ProblemListQuery, type ProblemSource } from '@/contracts';
import { getDataSource, requireCentralManagerContext } from '@/data-access/server';
import { getHttpRuntime } from '@/server/http/runtime';
import {
  listProblemsWithResolution,
  type ResolutionKind,
} from '@/server/services/overview/problem-resolution-service';
import { formatCount, formatDateTime } from '@/client/format';
import { first, parseQuery, type RawSearchParams } from '@/client/search-params';
import { ResolveProblemButton } from '@/app/(cm)/cm/problems/_components/ResolveProblemButton';
import { PROBLEM_SOURCE_LABEL } from '@/components/copy/labels';
import { Badge, type Tone } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterSelect, Toolbar } from '@/components/ui/ListToolbar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { Sub, Table, Td, Th, Tr } from '@/components/ui/Table';
import { Tabs } from '@/components/ui/Tabs';

export const metadata: Metadata = { title: 'Problems' };

const PROBLEM_BADGE: Record<ProblemSource, { tone: Tone; marker: string }> = {
  AUDIT_MISSING: { tone: 'danger', marker: '▲' },
  RETURN_MISSING_OR_DAMAGED: { tone: 'danger', marker: '●' },
  FLAGGED_ON_RECEIPT: { tone: 'warning', marker: '●' },
};

const RESOLUTION_BADGE: Record<ResolutionKind, { label: string; tone: Tone }> = {
  REPAIRED: { label: 'Repaired', tone: 'success' },
  WRITTEN_OFF: { label: 'Written off', tone: 'neutral' },
  DISMISSED: { label: 'Dismissed', tone: 'info' },
};

/** S-09 Problems: Open and Resolved equipment reports with resolution actions. */
export default async function ProblemsPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const sp = await searchParams;
  const tab = first(sp.tab) === 'resolved' ? 'RESOLVED' : 'OPEN';
  const query = parseQuery(ProblemListQuery, sp);
  const data = getDataSource();
  const [{}, runtime, labs] = await Promise.all([
    requireCentralManagerContext(),
    getHttpRuntime(),
    data.listLabOptions(),
  ]);

  const result = await listProblemsWithResolution(runtime.deps.db, {
    tab,
    labId: query.labId,
    source: query.source,
    page: query.page,
    pageSize: query.pageSize,
  });

  const filtered = Boolean(query.labId || query.source);
  const resetHref = tab === 'RESOLVED' ? '/cm/problems?tab=resolved' : '/cm/problems';

  return (
    <div className="min-w-0">
      <PageHeader
        title="Problems"
        description="Equipment reported missing, damaged, or flagged on receipt. Review evidence and resolve items once handled."
      />

      <Tabs
        label="Problem status"
        current={tab}
        tabs={[
          {
            key: 'OPEN',
            href: '/cm/problems',
            label: (
              <>
                <span>Open</span>
                <span className="tabular text-xs text-ink-3">{formatCount(result.openCount)}</span>
              </>
            ),
          },
          {
            key: 'RESOLVED',
            href: '/cm/problems?tab=resolved',
            label: (
              <>
                <span>Resolved</span>
                <span className="tabular text-xs text-ink-3">
                  {formatCount(result.resolvedCount)}
                </span>
              </>
            ),
          },
        ]}
      />

      <Toolbar
        count={`${formatCount(result.total)} ${result.total === 1 ? 'problem' : 'problems'}`}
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
            href={resetHref}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-ink-2 transition-colors duration-150 hover:bg-subtle hover:text-brand-navy"
          >
            <RotateCcw aria-hidden size={13} strokeWidth={1.75} />
            Reset filters
          </Link>
        ) : null}
      </Toolbar>

      {result.rows.length ? (
        <Table caption={`Problems${filtered ? ', filtered' : ''}`}>
          <thead>
            <tr>
              <Th>Reported</Th>
              <Th>Problem type</Th>
              <Th>Equipment</Th>
              <Th align="right">Qty</Th>
              <Th>Campus</Th>
              <Th>{tab === 'RESOLVED' ? 'Resolution' : 'Note'}</Th>
              <Th align="right">Actions</Th>
            </tr>
          </thead>
          <tbody>
            {result.rows.map((p) => {
              const badge = PROBLEM_BADGE[p.source];
              return (
                <Tr key={p.id}>
                  <Td className="tabular whitespace-nowrap text-ink-2">
                    {formatDateTime(p.reportedAt)}
                    <Sub>{p.reportedBy.name}</Sub>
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
                  <Td className="max-w-[260px] text-ink-2">
                    {tab === 'RESOLVED' && p.resolution ? (
                      <div className="space-y-1">
                        <Badge tone={RESOLUTION_BADGE[p.resolution.kind].tone}>
                          {RESOLUTION_BADGE[p.resolution.kind].label}
                        </Badge>
                        <p className="text-xs break-words text-ink-2">{p.resolution.note}</p>
                        <Sub>
                          {p.resolution.resolvedBy.name} · {formatDateTime(p.resolution.resolvedAt)}
                        </Sub>
                      </div>
                    ) : p.note ? (
                      <span className="break-words">{p.note}</span>
                    ) : (
                      <span className="text-ink-3">—</span>
                    )}
                  </Td>
                  <Td align="right" className="whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-2">
                      {tab === 'OPEN' ? (
                        <ResolveProblemButton
                          problem={{ id: p.id, itemName: p.item.name, quantity: p.quantity }}
                        />
                      ) : null}
                      <Link
                        href={p.itemHistoryHref}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-accent transition-colors duration-150 hover:bg-accent-subtle hover:text-accent-hover"
                      >
                        History
                        <ArrowRight aria-hidden size={13} strokeWidth={1.75} />
                      </Link>
                    </div>
                  </Td>
                </Tr>
              );
            })}
          </tbody>
        </Table>
      ) : (
        <EmptyState
          icon={TriangleAlert}
          title={
            filtered
              ? 'No problems match these filters'
              : tab === 'OPEN'
                ? 'No open problems'
                : 'No resolved problems yet'
          }
          action={
            filtered ? (
              <LinkButton href={resetHref} variant="secondary" size="sm" icon={RotateCcw}>
                Reset filters
              </LinkButton>
            ) : undefined
          }
        >
          {filtered
            ? 'Choose another problem source or campus, or reset your filters.'
            : tab === 'OPEN'
              ? 'All reported equipment issues have been handled.'
              : 'Resolved problems will appear here with their resolution notes.'}
        </EmptyState>
      )}
      <Pagination
        page={{
          page: query.page,
          pageSize: query.pageSize,
          total: result.total,
          totalPages: Math.max(1, Math.ceil(result.total / query.pageSize)),
        }}
        path="/cm/problems"
        params={tab === 'RESOLVED' ? { ...sp, tab: 'resolved' } : sp}
      />
    </div>
  );
}
