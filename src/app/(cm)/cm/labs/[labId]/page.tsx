import {
  ArrowLeftRight,
  Boxes,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  GraduationCap,
  History,
  MapPin,
  RotateCcw,
  TriangleAlert,
  UserCog,
} from 'lucide-react';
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
import { displayRole } from '@/components/copy/labels';
import { DeactivationBlockers } from '@/components/domain/DeactivationBlockers';
import { HistoryTimeline } from '@/components/domain/HistoryTimeline';
import { Responsible } from '@/components/domain/Responsible';
import { LabStatusBadge, StatusBadge } from '@/components/domain/StatusBadge';
import { Badge } from '@/components/ui/Badge';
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
  const [lab, staff] = await Promise.all([data.getLab(labId), staffOptions(data)]);
  if (!lab) notFound();

  const labManagerLabel = displayRole('LAB_ASSOCIATE');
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
            allLabel="All statuses"
            options={INVENTORY_STATUSES.map((s) => ({
              value: s,
              label: INVENTORY_STATUS_LABEL[s],
            }))}
          />
          {status ? (
            <Link
              href={`/cm/labs/${lab.id}`}
              className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full px-4 text-xs font-medium text-accent transition-colors duration-150 hover:bg-accent-subtle hover:text-accent-hover"
            >
              <RotateCcw aria-hidden size={13} strokeWidth={1.75} />
              Reset filter
            </Link>
          ) : null}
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
          <Table caption={`Items in ${lab.name}`} className="[&>table]:min-w-[600px]">
            <thead>
              <tr>
                <Th>Item</Th>
                <Th align="right" className="w-[84px]">
                  Qty
                </Th>
                <Th className="w-[180px]">Status</Th>
                <Th>Responsible</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <Tr key={r.allocationId}>
                  <Td>
                    <Link
                      href={`/cm/items/${r.itemId}`}
                      className="cursor-pointer font-medium text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
                    >
                      {r.name}
                    </Link>
                    {r.serialOrTag ? <Sub mono>{r.serialOrTag}</Sub> : null}
                  </Td>
                  <Td align="right" className="font-medium">
                    {formatCount(r.quantity)}
                  </Td>
                  <Td className="whitespace-nowrap">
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
    body = (
      <section className="max-w-[880px] rounded-lg border border-line bg-surface p-6 shadow-card">
        <div className="mb-5 flex items-start justify-between gap-5">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-ink">Assigned staff</h2>
            <p className="mt-1 max-w-[520px] text-sm text-ink-2">
              Staff currently managing daily stock, audits, and student requests for {lab.name}.
            </p>
          </div>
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
        <dl className="grid grid-cols-2 gap-4">
          <div className="flex min-w-0 items-center gap-3.5 rounded-2xl bg-[#f4f5f1] p-4">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-lilac text-ink">
              <UserCog aria-hidden size={20} strokeWidth={1.75} />
            </span>
            <div className="min-w-0">
              <dt className="text-xs text-ink-2">{labManagerLabel}</dt>
              <dd className="mt-0.5 truncate text-base">
                {lab.labAssociate ? (
                  <Link
                    className="cursor-pointer font-medium text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
                    href={`/cm/people/${lab.labAssociate.id}`}
                  >
                    {lab.labAssociate.name}
                  </Link>
                ) : (
                  <span className="text-warning-fg">Not assigned</span>
                )}
              </dd>
            </div>
          </div>
          <div className="flex min-w-0 items-center gap-3.5 rounded-2xl bg-[#f4f5f1] p-4">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-apricot text-ink">
              <GraduationCap aria-hidden size={20} strokeWidth={1.75} />
            </span>
            <div className="min-w-0">
              <dt className="text-xs text-ink-2">Instructor</dt>
              <dd className="mt-0.5 truncate text-base">
                {lab.instructor ? (
                  <Link
                    className="cursor-pointer font-medium text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
                    href={`/cm/people/${lab.instructor.id}`}
                  >
                    {lab.instructor.name}
                  </Link>
                ) : (
                  <span className="text-warning-fg">Not assigned</span>
                )}
              </dd>
            </div>
          </div>
        </dl>
      </section>
    );
  } else if (tab === 'audits') {
    const audits = await data.listAudits({ labId: lab.id, page: 1, pageSize: 25 });
    body = audits.data.length ? (
      <Table caption={`Audits for ${lab.name}`} className="[&>table]:min-w-[600px]">
        <thead>
          <tr>
            <Th className="w-[140px]">Audit date</Th>
            <Th>Submitted by</Th>
            <Th className="w-[180px]">Submitted at</Th>
            <Th align="right" className="w-[120px]">
              Items checked
            </Th>
            <Th className="w-[130px]">Missing</Th>
          </tr>
        </thead>
        <tbody>
          {audits.data.map((a) => (
            <Tr key={a.id}>
              <Td className="tabular whitespace-nowrap">
                <Link
                  href={`/cm/audits/${a.id}`}
                  className="cursor-pointer font-medium text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
                >
                  {formatDate(a.auditDate)}
                </Link>
              </Td>
              <Td>{a.submittedBy?.name ?? <span className="text-ink-3">—</span>}</Td>
              <Td className="tabular whitespace-nowrap text-ink-2">
                {a.submittedAt ? formatDateTime(a.submittedAt) : '—'}
              </Td>
              <Td align="right" className="font-medium">
                {formatCount(a.lineCount)}
              </Td>
              <Td className="whitespace-nowrap">
                {a.missingCount ? (
                  <Badge tone="danger" icon={TriangleAlert}>
                    {formatCount(a.missingCount)} missing
                  </Badge>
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
        Audits appear here after the {labManagerLabel} submits them.
      </EmptyState>
    );
  } else if (tab === 'day-end') {
    const days = Array.from({ length: 14 }, (_, i) => addDays(data.today(), -i));
    const rows = await Promise.all(
      days.map(async (day) => ({ day, row: (await data.listDayEnd({ day, labId: lab.id }))[0] })),
    );
    body = (
      <Table caption={`Day-end for ${lab.name}, last 14 days`} className="[&>table]:min-w-[560px]">
        <thead>
          <tr>
            <Th className="w-[140px]">Day</Th>
            <Th className="w-[140px]">Day-end</Th>
            <Th>Closed by</Th>
            <Th className="w-[180px]">Closed at</Th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ day, row }) => (
            <Tr key={day}>
              <Td className="tabular whitespace-nowrap font-medium">{formatDate(day)}</Td>
              <Td className="whitespace-nowrap">
                {row?.closed ? (
                  <Badge tone="success" icon={CheckCircle2}>
                    Closed
                  </Badge>
                ) : (
                  <Badge tone="warning" icon={Clock}>
                    Not closed
                  </Badge>
                )}
              </Td>
              <Td>{row?.record?.closedByName ?? <span className="text-ink-3">—</span>}</Td>
              <Td className="tabular whitespace-nowrap text-ink-2">
                {row?.record ? formatDateTime(row.record.closedAt) : '—'}
              </Td>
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
        <p className="mb-3 text-sm text-ink-2">
          History can&apos;t be edited or deleted. Times shown in IST.
        </p>
        <div className="overflow-hidden rounded-lg border border-line bg-surface px-2 pb-2 shadow-card [&>ol>li:last-child>div]:border-b-0">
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

  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Labs', href: '/cm/labs' }, { label: lab.name }]}
        title={lab.name}
        badge={<LabStatusBadge lifecycle={lab.lifecycle} />}
        description={
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <span className="inline-flex items-center gap-1.5 text-ink-2">
              <Building2 aria-hidden size={14} strokeWidth={1.75} className="shrink-0 text-ink-3" />
              {lab.collegeName}
            </span>
            <span aria-hidden className="text-line-strong">
              ·
            </span>
            <span className="inline-flex items-center gap-1.5 text-ink-2">
              <MapPin aria-hidden size={14} strokeWidth={1.75} className="shrink-0 text-ink-3" />
              {lab.location}
            </span>
            {lab.collegeKey ? null : <Badge tone="neutral">SSO college mapping pending</Badge>}
          </div>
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
        <Banner tone="info" title="This lab is deactivated." className="mb-5">
          It holds no stock. Its history stays available. Students of this college see a message
          that the lab is not active.
        </Banner>
      ) : null}

      <div className="mb-6 rounded-lg border border-line bg-surface p-5 shadow-card">
        <dl className="grid min-w-0 grid-cols-6 gap-3 min-[1360px]:grid-cols-10">
          <div className="col-span-3 min-[1360px]:col-span-2 flex min-w-0 flex-col rounded-2xl bg-[#f4f5f1] px-4 py-3.5">
            <dt className="text-xs text-ink-2">{labManagerLabel}</dt>
            <dd className="mt-1 truncate text-base leading-9 font-semibold text-ink">
              {lab.labAssociate ? (
                <Link
                  href={`/cm/people/${lab.labAssociate.id}`}
                  title={lab.labAssociate.name}
                  className="cursor-pointer text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
                >
                  {lab.labAssociate.name}
                </Link>
              ) : (
                <span className="text-warning-fg">Not assigned</span>
              )}
            </dd>
          </div>

          <div className="col-span-3 min-[1360px]:col-span-2 flex min-w-0 flex-col rounded-2xl bg-[#f4f5f1] px-4 py-3.5">
            <dt className="text-xs text-ink-2">Instructor</dt>
            <dd className="mt-1 truncate text-base leading-9 font-semibold text-ink">
              {lab.instructor ? (
                <Link
                  href={`/cm/people/${lab.instructor.id}`}
                  title={lab.instructor.name}
                  className="cursor-pointer text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
                >
                  {lab.instructor.name}
                </Link>
              ) : (
                <span className="text-warning-fg">Not assigned</span>
              )}
            </dd>
          </div>

          <div className="col-span-2 flex min-w-0 flex-col rounded-2xl bg-sky-soft px-4 py-3.5">
            <dt className="text-xs text-ink-2">Items in lab</dt>
            <dd className="tabular mt-1 flex flex-wrap items-baseline gap-x-2 text-2xl font-semibold tracking-[-0.03em] text-ink">
              <span>{formatCount(lab.itemCount)}</span>
              {unitsWithStudents > 0 ? (
                <span className="text-xs font-medium tracking-normal text-ink-2">
                  {formatCount(unitsWithStudents)} with students
                </span>
              ) : null}
            </dd>
          </div>

          <div className="col-span-2 flex min-w-0 flex-col rounded-2xl bg-[#f4f5f1] px-4 py-3.5">
            <dt className="text-xs text-ink-2">Latest audit</dt>
            <dd className="tabular mt-1 truncate text-base leading-9 font-semibold text-ink">
              {lab.latestAuditDate ? (
                formatDate(lab.latestAuditDate)
              ) : (
                <span className="font-normal text-ink-3">No audit yet</span>
              )}
            </dd>
          </div>

          <div className="col-span-2 flex min-w-0 flex-col rounded-2xl bg-[#f4f5f1] px-4 py-3.5">
            <dt className="text-xs text-ink-2">Today&apos;s day-end</dt>
            <dd className="mt-1 flex min-h-9 items-center text-sm">
              {lab.lifecycle !== 'ACTIVE' ? (
                <span className="text-ink-3">—</span>
              ) : lab.dayClosedToday ? (
                <Badge tone="success" icon={CheckCircle2}>
                  Closed
                </Badge>
              ) : (
                <Badge tone="warning" icon={Clock}>
                  Not closed
                </Badge>
              )}
            </dd>
          </div>
        </dl>
      </div>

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
