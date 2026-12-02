import { Check, ClipboardCheck } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { AuditListQuery } from '@/contracts';
import { getDataSource } from '@/data-access/server';
import { formatCount, formatDate, formatDateTime } from '@/client/format';
import { first, parseQuery, type RawSearchParams } from '@/client/search-params';
import { LabStatusBadge } from '@/components/domain/StatusBadge';
import { EmptyState } from '@/components/ui/EmptyState';
import { CheckboxFilter, DateFilter, FilterSelect, Toolbar } from '@/components/ui/ListToolbar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { Table, Td, Th, Tr } from '@/components/ui/Table';
import { Tabs } from '@/components/ui/Tabs';

export const metadata: Metadata = { title: 'Audits and day-end' };

/** S-10 Audits and day-end (FR-16, FR-17): results submitted by Lab Associates. Read-only for the CM. */
export default async function AuditsPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const sp = await searchParams;
  const tab = first(sp.tab) === 'day-end' ? 'day-end' : 'audits';
  const data = getDataSource();
  const labs = await data.listLabOptions();
  const header = (
    <>
      <PageHeader
        title="Audits and day-end"
        description="Results submitted by Lab Associates. Times in IST."
      />
      <Tabs
        current={tab}
        tabs={[
          { key: 'audits', label: 'Audits', href: '/cm/audits' },
          { key: 'day-end', label: 'Day-end', href: '/cm/audits?tab=day-end' },
        ]}
      />
    </>
  );

  if (tab === 'day-end') {
    const dayParam = first(sp.day);
    const day = dayParam && /^\d{4}-\d{2}-\d{2}$/.test(dayParam) ? dayParam : data.today();
    const status = first(sp.status);
    const rows = (await data.listDayEnd({ day })).filter((r) =>
      status === 'closed' ? r.closed : status === 'not-closed' ? !r.closed : true,
    );
    const notClosed = rows.filter((r) => !r.closed).length;
    return (
      <>
        {header}
        <Toolbar count={`${formatCount(rows.length)} labs · ${formatCount(notClosed)} not closed`}>
          <DateFilter label="Day" param="day" />
          <FilterSelect
            label="Day-end"
            param="status"
            options={[
              { value: 'closed', label: 'Closed' },
              { value: 'not-closed', label: 'Not closed' },
            ]}
          />
          <span className="text-sm text-ink-2">Showing {formatDate(day)}</span>
        </Toolbar>
        <Table caption={`Day-end for ${formatDate(day)}`}>
          <thead>
            <tr>
              <Th>Lab</Th>
              <Th>Day-end</Th>
              <Th>Closed by</Th>
              <Th>Closed at</Th>
              <Th>Checklist used</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <Tr key={r.lab.id}>
                <Td>
                  <Link
                    href={`/cm/labs/${r.lab.id}?tab=day-end`}
                    className="text-accent hover:underline"
                  >
                    {r.lab.name}
                  </Link>{' '}
                  {r.lab.lifecycle === 'CLOSING' ? <LabStatusBadge lifecycle="CLOSING" /> : null}
                </Td>
                <Td>
                  {r.closed ? (
                    <span className="flex items-center gap-1 text-success-fg">
                      <Check aria-hidden size={14} strokeWidth={1.5} />
                      Closed
                    </span>
                  ) : (
                    <span className="text-ink-2">– Not closed</span>
                  )}
                </Td>
                <Td>{r.record?.closedByName ?? ''}</Td>
                <Td>{r.record ? formatDateTime(r.record.closedAt) : ''}</Td>
                <Td>
                  {r.record ? `Version from ${formatDate(r.record.checklistEffectiveFrom)}` : ''}
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
        <p className="mt-2 text-sm text-ink-3">
          Whether closing labs must close their day, and the cut-off time, are awaiting a product
          decision.
        </p>
      </>
    );
  }

  const query = parseQuery(AuditListQuery, sp);
  const audits = await data.listAudits(query);
  const missingOnly = first(sp.missing) === '1';
  const rows = missingOnly ? audits.data.filter((a) => a.missingCount > 0) : audits.data;
  return (
    <>
      {header}
      <Toolbar count={`${formatCount(missingOnly ? rows.length : audits.page.total)} audits`}>
        <FilterSelect
          label="Lab"
          param="labId"
          options={labs.map((l) => ({ value: l.id, label: l.name }))}
        />
        <DateFilter label="From date" param="from" />
        <span className="text-sm text-ink-2">to</span>
        <DateFilter label="To date" param="to" />
        <CheckboxFilter label="Has missing items" param="missing" />
      </Toolbar>
      {rows.length ? (
        <Table caption="Submitted audits">
          <thead>
            <tr>
              <Th>Audit date</Th>
              <Th>Lab</Th>
              <Th>Submitted by</Th>
              <Th>Submitted at</Th>
              <Th align="right">Items checked</Th>
              <Th>Missing</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => (
              <Tr key={a.id}>
                <Td>
                  <Link href={`/cm/audits/${a.id}`} className="text-accent hover:underline">
                    {formatDate(a.auditDate)}
                  </Link>
                </Td>
                <Td>{a.lab.name}</Td>
                <Td>{a.submittedBy?.name}</Td>
                <Td>{a.submittedAt ? formatDateTime(a.submittedAt) : ''}</Td>
                <Td align="right">{formatCount(a.lineCount)}</Td>
                <Td>
                  {a.missingCount ? (
                    <span className="font-medium text-danger-fg">
                      ▲ {formatCount(a.missingCount)} missing
                    </span>
                  ) : (
                    <span className="text-ink-3">None</span>
                  )}
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <EmptyState icon={ClipboardCheck} title="No audits match these filters">
          Choose another lab or date range.
        </EmptyState>
      )}
      {!missingOnly ? <Pagination page={audits.page} path="/cm/audits" params={sp} /> : null}
    </>
  );
}
