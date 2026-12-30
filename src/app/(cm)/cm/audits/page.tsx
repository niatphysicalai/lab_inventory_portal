import { ChevronRight, ClipboardCheck, TriangleAlert } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { IsoDate, Uuid } from '@/contracts/api/common';
import { getDataSource } from '@/data-access/server';
import { formatCount, formatDate, formatDateTime } from '@/client/format';
import { first, withParams, type RawSearchParams } from '@/client/search-params';
import { Badge } from '@/components/ui/Badge';
import { buttonClass } from '@/components/ui/Button';
import { cn } from '@/components/ui/cn';
import { EmptyState } from '@/components/ui/EmptyState';
import { Toolbar } from '@/components/ui/ListToolbar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { Table, Td, Th, Tr } from '@/components/ui/Table';
import {
  AuditDateRange,
  AuditMissingFilter,
  AuditResetFilters,
  CampusFilter,
} from '@/app/(cm)/cm/audits/AuditFilters';

export const metadata: Metadata = { title: 'Audits' };

const pageNumber = (v: string | undefined) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 ? n : 1;
};

/**
 * Audits (FR-16, D-029): audit results submitted by Lab Managers, read-only for the Central Manager.
 * Filters live in the URL: campus, from and to (inclusive, IST audit date), missing=1.
 */
export default async function AuditsPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const sp = await searchParams;
  // Old combined-page links: the day-end tab moved to its own page.
  if (first(sp.tab) === 'day-end') {
    redirect(
      withParams(
        '/cm/day-end',
        {},
        {
          date: first(sp.day) ?? null,
          status: first(sp.status) === 'not-closed' ? 'open' : (first(sp.status) ?? null),
        },
      ),
    );
  }
  const data = getDataSource();
  const labs = await data.listLabOptions();
  const campus = Uuid.safeParse(first(sp.campus) ?? first(sp.labId)).data;
  const from = IsoDate.safeParse(first(sp.from)).data;
  const to = IsoDate.safeParse(first(sp.to)).data;
  const missing = first(sp.missing) === '1';
  const hasFilters = Boolean(campus || from || to || missing);
  const audits = await data.listAuditsFiltered({
    labId: campus,
    from,
    to,
    missing: missing ? '1' : undefined,
    page: pageNumber(first(sp.page)),
    pageSize: 25,
  });
  const rows = audits.data;

  return (
    <div className="min-w-0">
      <PageHeader
        title="Audits"
        description="Audit results submitted by Lab Managers. You review submitted records here; times are in IST."
      />
      <Toolbar
        count={`${formatCount(audits.page.total)} ${audits.page.total === 1 ? 'audit' : 'audits'}`}
      >
        <CampusFilter
          options={labs.map((l) => ({ value: l.id, label: l.name, hint: l.collegeName }))}
        />
        <AuditDateRange />
        <AuditMissingFilter />
        <AuditResetFilters />
      </Toolbar>
      {rows.length ? (
        <Table caption="Submitted audits" className="max-xl:[&_:is(td,th)]:px-2.5!">
          <thead>
            <tr>
              <Th className="whitespace-nowrap">Audit date</Th>
              <Th>Campus</Th>
              <Th>Submitted by</Th>
              <Th className="whitespace-nowrap">Submitted at (IST)</Th>
              <Th align="right" className="whitespace-nowrap">
                Items checked
              </Th>
              <Th align="right" className="whitespace-nowrap">
                Missing items
              </Th>
              <Th align="right">
                <span className="sr-only">Actions</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => (
              <Tr key={a.id}>
                <Td className="tabular font-medium whitespace-nowrap text-ink">
                  <span className="flex items-center gap-3">
                    <span
                      aria-hidden
                      className={cn(
                        'hidden size-10 shrink-0 place-items-center rounded-2xl text-ink xl:grid',
                        a.missingCount > 0 ? 'bg-coral' : 'bg-sage',
                      )}
                    >
                      <ClipboardCheck size={18} strokeWidth={1.75} />
                    </span>
                    {formatDate(a.auditDate)}
                  </span>
                </Td>
                <Td className="min-w-[140px] font-semibold text-ink">{a.lab.name}</Td>
                <Td className="text-ink-2">
                  {a.submittedBy?.name ?? <span className="text-ink-3">—</span>}
                </Td>
                <Td className="tabular text-ink-2">
                  {a.submittedAt ? (
                    formatDateTime(a.submittedAt)
                  ) : (
                    <span className="text-ink-3">—</span>
                  )}
                </Td>
                <Td align="right" className="tabular text-base font-semibold whitespace-nowrap">
                  {formatCount(a.lineCount)}
                </Td>
                <Td align="right" className="whitespace-nowrap">
                  {a.missingCount > 0 ? (
                    <Link
                      href={`/cm/problems?labId=${a.lab.id}&source=AUDIT_MISSING`}
                      title="View missing items in Problems"
                      className="group/missing inline-flex cursor-pointer items-center rounded-full transition-colors duration-150"
                    >
                      <Badge
                        tone="danger"
                        icon={TriangleAlert}
                        className="tabular transition-colors duration-150 group-hover/missing:border-ink/50"
                      >
                        {formatCount(a.missingCount)} missing
                      </Badge>
                    </Link>
                  ) : (
                    <span className="text-xs text-ink-3">None</span>
                  )}
                </Td>
                <Td align="right" className="whitespace-nowrap">
                  <Link href={`/cm/audits/${a.id}`} className={buttonClass('secondary', 'sm')}>
                    Review
                    <ChevronRight aria-hidden size={14} strokeWidth={1.75} />
                  </Link>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <EmptyState
          icon={ClipboardCheck}
          title={hasFilters ? 'No audits match these filters' : 'No audits submitted yet'}
          action={
            hasFilters ? (
              <Link href="/cm/audits" className={buttonClass('secondary')}>
                Reset filters
              </Link>
            ) : undefined
          }
        >
          {hasFilters
            ? 'Choose another campus or date range, or clear the missing-items filter.'
            : 'Audit results submitted by Lab Managers will appear here for review.'}
        </EmptyState>
      )}
      <Pagination page={audits.page} path="/cm/audits" params={sp} />
    </div>
  );
}
