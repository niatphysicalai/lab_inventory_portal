import { ClipboardCheck } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { IsoDate, Uuid } from '@/contracts/api/common';
import { getDataSource } from '@/data-access/server';
import { formatCount, formatDate, formatDateTime } from '@/client/format';
import { first, withParams, type RawSearchParams } from '@/client/search-params';
import { EmptyState } from '@/components/ui/EmptyState';
import { CheckboxFilter, DateFilter, Toolbar } from '@/components/ui/ListToolbar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { Table, Td, Th, Tr } from '@/components/ui/Table';
import { CampusFilter } from '@/app/(cm)/cm/audits/AuditFilters';

export const metadata: Metadata = { title: 'Audits' };

const pageNumber = (v: string | undefined) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 ? n : 1;
};

/**
 * Audits (FR-16, D-029): audit results submitted by Lab Associates, read-only for the Central Manager.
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
    <>
      <PageHeader
        title="Audits"
        description="Audit results submitted by Lab Associates. You review them here; you do not run audits. Times are in IST."
      />
      <Toolbar
        count={`${formatCount(audits.page.total)} ${audits.page.total === 1 ? 'audit' : 'audits'}`}
      >
        <CampusFilter
          options={labs.map((l) => ({ value: l.id, label: l.name, hint: l.collegeName }))}
        />
        <DateFilter label="From date" param="from" />
        <span className="text-sm text-ink-2">to</span>
        <DateFilter label="To date" param="to" />
        <CheckboxFilter label="Only audits with missing items" param="missing" />
      </Toolbar>
      {rows.length ? (
        <Table caption="Submitted audits">
          <thead>
            <tr>
              <Th className="whitespace-nowrap">Audit date</Th>
              <Th>Campus</Th>
              <Th>Submitted by</Th>
              <Th className="whitespace-nowrap">Submitted at (IST)</Th>
              <Th align="right">Items checked</Th>
              <Th align="right">Missing items</Th>
              <Th>
                <span className="sr-only">Actions</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => (
              <Tr key={a.id}>
                <Td className="whitespace-nowrap">{formatDate(a.auditDate)}</Td>
                <Td>{a.lab.name}</Td>
                <Td>{a.submittedBy?.name}</Td>
                <Td className="whitespace-nowrap">
                  {a.submittedAt ? formatDateTime(a.submittedAt) : ''}
                </Td>
                <Td align="right">{formatCount(a.lineCount)}</Td>
                <Td align="right" className="whitespace-nowrap">
                  {a.missingCount ? (
                    <Link
                      href={`/cm/problems?labId=${a.lab.id}&source=AUDIT_MISSING`}
                      className="font-medium text-danger-fg hover:underline"
                    >
                      ▲ {formatCount(a.missingCount)} missing
                    </Link>
                  ) : (
                    <span className="text-ink-3">None</span>
                  )}
                </Td>
                <Td align="right">
                  <Link href={`/cm/audits/${a.id}`} className="text-accent hover:underline">
                    View
                  </Link>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <EmptyState icon={ClipboardCheck} title="No audits match these filters">
          Choose another campus or date range, or clear the missing-items filter.
        </EmptyState>
      )}
      <Pagination page={audits.page} path="/cm/audits" params={sp} />
    </>
  );
}
