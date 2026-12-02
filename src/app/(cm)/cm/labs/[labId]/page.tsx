import { ArrowLeftRight, Boxes, Check, ClipboardCheck, History } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  INVENTORY_STATUSES,
  INVENTORY_STATUS_LABEL,
  ListQuery,
  type InventoryStatus,
} from '@/contracts';
import { getDataSource } from '@/data-access/server';
import { addDays, formatCount, formatDate, formatDateTime } from '@/client/format';
import { first, parseQuery, type RawSearchParams } from '@/client/search-params';
import { AssignStaffDrawer } from '@/app/(cm)/cm/labs/_components/AssignStaffDrawer';
import { LabFormDrawer } from '@/app/(cm)/cm/labs/_components/LabFormDrawer';
import { LabLifecycleButton } from '@/app/(cm)/cm/labs/_components/LabLifecycleButton';
import { staffOptions } from '@/app/(cm)/cm/labs/_components/staff-options';
import { DeactivationBlockers } from '@/components/domain/DeactivationBlockers';
import { HistoryTimeline } from '@/components/domain/HistoryTimeline';
import { Responsible } from '@/components/domain/Responsible';
import { LabStatusBadge, StatusBadge } from '@/components/domain/StatusBadge';
import { Banner } from '@/components/ui/Banner';
import { LinkButton } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterSelect, Toolbar } from '@/components/ui/ListToolbar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { Sub, Table, Td, Th, Tr } from '@/components/ui/Table';
import { Tabs } from '@/components/ui/Tabs';

export const metadata: Metadata = { title: 'Lab' };

const TABS = ['items', 'staff', 'audits', 'day-end', 'history'] as const;
type Tab = (typeof TABS)[number];

/** S-02b Lab detail: each item's holder and status (FR-19), staff, audits, day-end and history. */
export default async function LabPage({
  params,
  searchParams,
}: {
  params: Promise<{ labId: string }>;
  searchParams: Promise<RawSearchParams>;
}) {
  const { labId } = await params;
  const sp = await searchParams;
  const data = getDataSource();
  const lab = await data.getLab(labId);
  if (!lab) notFound();
  const tabParam = first(sp.tab);
  const tab: Tab = (TABS as readonly string[]).includes(tabParam ?? '')
    ? (tabParam as Tab)
    : 'items';
  const statusParam = first(sp.status);
  const status = (INVENTORY_STATUSES as readonly string[]).includes(statusParam ?? '')
    ? (statusParam as InventoryStatus)
    : undefined;
  const unitsWithStudents = lab.allocations
    .filter((a) => a.lab?.id === lab.id && a.status === 'WITH_STUDENT')
    .reduce((s, a) => s + a.quantity, 0);
  const tabHref = (t: Tab) => `/cm/labs/${lab.id}${t === 'items' ? '' : `?tab=${t}`}`;

  let body: React.ReactNode;
  if (tab === 'items') {
    const rows = lab.allocations.filter((a) => !status || a.status === status);
    body = (
      <>
        <Toolbar count={`${formatCount(rows.length)} ${rows.length === 1 ? 'row' : 'rows'}`}>
          <FilterSelect
            label="Status"
            param="status"
            options={INVENTORY_STATUSES.map((s) => ({
              value: s,
              label: INVENTORY_STATUS_LABEL[s],
            }))}
          />
          {lab.lifecycle === 'ACTIVE' && lab.labAssociate ? (
            <LinkButton
              size="sm"
              icon={ArrowLeftRight}
              href={`/cm/send?type=transfer&from=${lab.id}`}
            >
              Move items to another lab
            </LinkButton>
          ) : null}
        </Toolbar>
        {rows.length ? (
          <Table caption={`Items in ${lab.name}`}>
            <thead>
              <tr>
                <Th>Item</Th>
                <Th align="right">Qty</Th>
                <Th>Status</Th>
                <Th>Responsible</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <Tr key={r.allocationId}>
                  <Td>
                    <Link href={`/cm/items/${r.itemId}`} className="text-accent hover:underline">
                      {r.name}
                    </Link>
                    {r.serialOrTag ? <Sub mono>{r.serialOrTag}</Sub> : null}
                  </Td>
                  <Td align="right">{formatCount(r.quantity)}</Td>
                  <Td>
                    <StatusBadge status={r.status} />
                    {r.lab?.id !== lab.id ? <Sub>On the way to this lab</Sub> : null}
                  </Td>
                  <Td>
                    <Responsible person={r.responsible} status={r.status} />
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <EmptyState
            icon={Boxes}
            title={status ? 'No items with this status' : 'No items in this lab'}
          >
            {lab.lifecycle === 'DEACTIVATED'
              ? 'Reactivate the lab, then send stock to it.'
              : status
                ? 'Choose another status.'
                : 'Send stock from the central store.'}
          </EmptyState>
        )}
      </>
    );
  } else if (tab === 'staff') {
    const staff = await staffOptions(data);
    body = (
      <div className="max-w-[640px] rounded-md border border-line bg-surface p-4">
        <dl className="grid grid-cols-[160px_1fr] gap-x-4 gap-y-2 text-sm">
          <dt className="text-ink-2">Lab Associate</dt>
          <dd>
            {lab.labAssociate ? (
              <Link
                className="text-accent hover:underline"
                href={`/cm/people/${lab.labAssociate.id}`}
              >
                {lab.labAssociate.name}
              </Link>
            ) : (
              'Not assigned'
            )}
          </dd>
          <dt className="text-ink-2">Instructor</dt>
          <dd>
            {lab.instructor ? (
              <Link
                className="text-accent hover:underline"
                href={`/cm/people/${lab.instructor.id}`}
              >
                {lab.instructor.name}
              </Link>
            ) : (
              'Not assigned'
            )}
          </dd>
        </dl>
        <div className="mt-4">
          <AssignStaffDrawer
            lab={{
              id: lab.id,
              name: lab.name,
              version: lab.version,
              labAssociate: lab.labAssociate,
              instructor: lab.instructor,
            }}
            {...staff}
          />
        </div>
      </div>
    );
  } else if (tab === 'audits') {
    const audits = await data.listAudits({ labId: lab.id, page: 1, pageSize: 25 });
    body = audits.data.length ? (
      <Table caption={`Audits for ${lab.name}`}>
        <thead>
          <tr>
            <Th>Audit date</Th>
            <Th>Submitted by</Th>
            <Th>Submitted at</Th>
            <Th align="right">Items checked</Th>
            <Th>Missing</Th>
          </tr>
        </thead>
        <tbody>
          {audits.data.map((a) => (
            <Tr key={a.id}>
              <Td>
                <Link href={`/cm/audits/${a.id}`} className="text-accent hover:underline">
                  {formatDate(a.auditDate)}
                </Link>
              </Td>
              <Td>{a.submittedBy?.name}</Td>
              <Td>{a.submittedAt ? formatDateTime(a.submittedAt) : ''}</Td>
              <Td align="right">{formatCount(a.lineCount)}</Td>
              <Td>
                {a.missingCount ? (
                  <span className="font-medium text-danger-fg">
                    {formatCount(a.missingCount)} missing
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
      <EmptyState icon={ClipboardCheck} title="No audits yet">
        Audits appear here after the Lab Associate submits them.
      </EmptyState>
    );
  } else if (tab === 'day-end') {
    const days = Array.from({ length: 14 }, (_, i) => addDays(data.today(), -i));
    const rows = await Promise.all(
      days.map(async (day) => ({ day, row: (await data.listDayEnd({ day, labId: lab.id }))[0] })),
    );
    body = (
      <Table caption={`Day-end for ${lab.name}, last 14 days`}>
        <thead>
          <tr>
            <Th>Day</Th>
            <Th>Day-end</Th>
            <Th>Closed by</Th>
            <Th>Closed at</Th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ day, row }) => (
            <Tr key={day}>
              <Td>{formatDate(day)}</Td>
              <Td>
                {row?.closed ? (
                  <span className="flex items-center gap-1 text-success-fg">
                    <Check aria-hidden size={14} strokeWidth={1.5} />
                    Closed
                  </span>
                ) : (
                  <span className="text-ink-2">– Not closed</span>
                )}
              </Td>
              <Td>{row?.record?.closedByName ?? ''}</Td>
              <Td>{row?.record ? formatDateTime(row.record.closedAt) : ''}</Td>
            </Tr>
          ))}
        </tbody>
      </Table>
    );
  } else {
    const query = parseQuery(ListQuery, sp);
    const [history, labOptions] = await Promise.all([
      data.listLabHistory(lab.id, query),
      data.listLabOptions(),
    ]);
    body = history.data.length ? (
      <>
        <p className="mb-2 text-sm text-ink-2">
          History can&apos;t be edited or deleted. Times in IST.
        </p>
        <div className="rounded-md border border-line bg-surface">
          <HistoryTimeline
            lines={history.data}
            labNames={Object.fromEntries(labOptions.map((l) => [l.id, l.name]))}
          />
        </div>
        <Pagination page={history.page} path={`/cm/labs/${lab.id}`} params={sp} />
      </>
    ) : (
      <EmptyState icon={History} title="No history yet" />
    );
  }

  const staff = await staffOptions(data);
  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Labs', href: '/cm/labs' }, { label: lab.name }]}
        title={lab.name}
        badge={<LabStatusBadge lifecycle={lab.lifecycle} />}
        description={
          <>
            {lab.collegeName} · {lab.location}
            {lab.collegeKey ? null : (
              <span className="ml-2 text-ink-3">SSO college mapping: pending</span>
            )}
          </>
        }
        actions={
          <>
            <LabFormDrawer
              mode="edit"
              lab={{
                id: lab.id,
                version: lab.version,
                name: lab.name,
                collegeName: lab.collegeName,
                location: lab.location,
              }}
              {...staff}
            />
            <LabLifecycleButton
              lab={{
                id: lab.id,
                name: lab.name,
                version: lab.version,
                lifecycle: lab.lifecycle,
                labAssociateName: lab.labAssociate?.name ?? null,
                collegeName: lab.collegeName,
              }}
              unitsWithStudents={unitsWithStudents}
            />
          </>
        }
      />
      {lab.lifecycle === 'CLOSING' ? (
        <DeactivationBlockers labId={lab.id} labName={lab.name} rows={lab.allocations} />
      ) : null}
      {lab.lifecycle === 'DEACTIVATED' ? (
        <Banner tone="info" title="This lab is deactivated." className="mb-4">
          It holds no stock. Its history stays available. Students of this college see a message
          that the lab is not active.
        </Banner>
      ) : null}
      <dl className="mb-4 grid grid-cols-5 rounded-md border border-line bg-surface text-sm">
        {[
          ['Lab Associate', lab.labAssociate?.name ?? 'Not assigned'],
          ['Instructor', lab.instructor?.name ?? 'Not assigned'],
          ['Items', formatCount(lab.itemCount)],
          ['Latest audit', lab.latestAuditDate ? formatDate(lab.latestAuditDate) : 'No audit yet'],
          [
            "Today's day-end",
            lab.lifecycle !== 'ACTIVE' ? '—' : lab.dayClosedToday ? 'Closed' : 'Not closed',
          ],
        ].map(([k, v]) => (
          <div key={k} className="min-w-0 border-r border-line px-4 py-3 last:border-r-0">
            <dt className="text-xs text-ink-2">{k}</dt>
            <dd className="mt-0.5 truncate font-medium" title={v}>
              {v}
            </dd>
          </div>
        ))}
      </dl>
      <Tabs
        current={tab}
        tabs={[
          { key: 'items', label: 'Items', href: tabHref('items') },
          { key: 'staff', label: 'Staff', href: tabHref('staff') },
          { key: 'audits', label: 'Audits', href: tabHref('audits') },
          { key: 'day-end', label: 'Day-end', href: tabHref('day-end') },
          { key: 'history', label: 'History', href: tabHref('history') },
        ]}
      />
      {body}
    </>
  );
}
