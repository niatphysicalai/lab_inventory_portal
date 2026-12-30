import {
  ArrowRight,
  Flag,
  PackageX,
  RotateCcw,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react';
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

const PROBLEM_BADGE: Record<ProblemSource, { tone: Tone; icon: LucideIcon }> = {
  AUDIT_MISSING: { tone: 'danger', icon: TriangleAlert },
  RETURN_MISSING_OR_DAMAGED: { tone: 'danger', icon: PackageX },
  FLAGGED_ON_RECEIPT: { tone: 'warning', icon: Flag },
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

      <div className="mb-1 flex flex-wrap items-center gap-x-4">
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
                  <span className="tabular rounded-full bg-current/12 px-2 text-xs leading-5">
                    {formatCount(result.openCount)}
                  </span>
                </>
              ),
            },
            {
              key: 'RESOLVED',
              href: '/cm/problems?tab=resolved',
              label: (
                <>
                  <span>Resolved</span>
                  <span className="tabular rounded-full bg-current/12 px-2 text-xs leading-5">
                    {formatCount(result.resolvedCount)}
                  </span>
                </>
              ),
            },
          ]}
        />

        <div className="min-w-[520px] flex-1">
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
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-medium text-ink-2 transition-colors duration-150 hover:bg-subtle hover:text-brand-navy"
              >
                <RotateCcw aria-hidden size={13} strokeWidth={1.75} />
                Reset filters
              </Link>
            ) : null}
          </Toolbar>
        </div>
      </div>

      {result.rows.length ? (
        <Table
          caption={`Problems${filtered ? ', filtered' : ''}`}
          className="[&_td]:px-3 [&_td:first-child]:pl-5 [&_td:last-child]:pr-4 [&_th]:px-3 [&_th:first-child]:pl-5 [&_th:last-child]:pr-5"
        >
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
                  <Td className="tabular py-4! whitespace-nowrap text-ink">
                    {formatDateTime(p.reportedAt)}
                    <Sub>{p.reportedBy.name}</Sub>
                  </Td>
                  <Td>
                    <Badge
                      tone={badge.tone}
                      icon={badge.icon}
                      className="max-[1399px]:h-auto! max-[1399px]:py-1 max-[1399px]:whitespace-normal!"
                    >
                      {PROBLEM_SOURCE_LABEL[p.source]}
                    </Badge>
                  </Td>
                  <Td className="max-w-[260px] min-w-[120px]">
                    <Link
                      href={p.itemHistoryHref}
                      className="cursor-pointer font-semibold break-words text-brand-navy transition-colors duration-150 hover:text-accent hover:underline"
                    >
                      {p.item.name}
                    </Link>
                  </Td>
                  <Td
                    align="right"
                    className="tabular text-base font-semibold tracking-[-0.02em] text-ink"
                  >
                    {formatCount(p.quantity)}
                  </Td>
                  <Td>
                    <span className="inline-block max-w-[180px] truncate rounded-full bg-sky-soft px-3 py-1 align-middle text-xs font-semibold text-ink">
                      {p.lab?.name ?? 'Central Store'}
                    </span>
                  </Td>
                  <Td className="max-w-[320px] text-ink-2 min-[1400px]:min-w-[190px]">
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
                  <Td align="right" className="text-left!">
                    <div className="flex items-center justify-end gap-1 max-[1399px]:flex-col max-[1399px]:items-end">
                      {tab === 'OPEN' ? (
                        <ResolveProblemButton
                          problem={{ id: p.id, itemName: p.item.name, quantity: p.quantity }}
                        />
                      ) : null}
                      <Link
                        href={p.itemHistoryHref}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-medium whitespace-nowrap text-accent transition-colors duration-150 hover:bg-accent-subtle hover:text-accent-hover"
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
