import {
  ArrowLeftRight,
  Ban,
  Building2,
  CheckCircle2,
  Clock,
  Info,
  Plus,
  Send,
  Truck,
} from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getDataSource } from '@/data-access/server';
import type { MovementView } from '@/data-access/views-movement';
import { classifyRequest, lineFulfilment } from '@/domain/movement/fulfilment';
import { formatCount, formatDate } from '@/client/format';
import { first, type RawSearchParams } from '@/client/search-params';
import {
  CampusRequestProgress,
  requestItemsText,
} from '@/app/(cm)/cm/requests/campus/campus-parts';
import {
  KindFilterBar,
  MovementProgress,
  MovementResponsible,
  MovementRoute,
  MovementTypeBadge,
  kindOf,
  type KindFilter,
} from '@/app/(cm)/cm/requests/movement-parts';
import { displayRole } from '@/components/copy/labels';
import { Badge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { Sub, Table, Td, Th, Tr } from '@/components/ui/Table';
import { Tabs } from '@/components/ui/Tabs';

export const metadata: Metadata = { title: 'Requests' };

const TABS = ['waiting', 'decided', 'movements', 'campus'] as const;
type Tab = (typeof TABS)[number];

const href = (tab: Tab, kind: KindFilter) => {
  const p = new URLSearchParams();
  if (tab !== 'waiting') p.set('tab', tab);
  if (kind !== 'all') p.set('kind', kind);
  const s = p.toString();
  return s ? `/cm/requests?${s}` : '/cm/requests';
};

/**
 * Requests (FR-10, FR-11, D-029, D-030): waiting requests from Lab Managers, decided requests,
 * active movements in progress, and Central Manager requests to campuses.
 */
export default async function RequestsPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const sp = await searchParams;
  const t = first(sp.tab) === 'progress' ? 'movements' : first(sp.tab);
  const tab: Tab = (TABS as readonly string[]).includes(t ?? '') ? (t as Tab) : 'waiting';
  const k = first(sp.kind);
  const kind: KindFilter = k === 'central' || k === 'transfer' ? k : 'all';
  const data = getDataSource();
  const labManagerRole = displayRole('LAB_ASSOCIATE');

  const [waiting, open, campusRequests] = await Promise.all([
    data.listTransferRequests({ state: 'WAITING', page: 1, pageSize: 100 }),
    data.listMovements({ open: true }),
    data.listCentralRequests({}),
  ]);
  const campusOpen = campusRequests.filter((r) => r.stage !== 'RECEIVED').length;

  let body: React.ReactNode;
  if (tab === 'waiting') {
    const itemIds = [
      ...new Set(waiting.data.flatMap((r) => r.lines.map((l) => l.itemId).filter(Boolean))),
    ] as string[];
    const central = new Map(Object.entries(await data.getCentralAvailability(itemIds)));
    const rows = waiting.data.map((r) => ({
      r,
      option: classifyRequest(r.lines, central),
      lines: r.lines.map((l) => ({ ...lineFulfilment(l, central), description: l.description })),
    }));
    const counts = {
      all: rows.length,
      central: rows.filter((x) => x.option === 'CENTRAL_STORE').length,
      transfer: rows.filter((x) => x.option === 'NEEDS_SOURCE').length,
    };
    const shown = rows.filter(
      (x) =>
        kind === 'all' ||
        (kind === 'central' ? x.option === 'CENTRAL_STORE' : x.option !== 'CENTRAL_STORE'),
    );
    body = (
      <div className="min-w-0">
        <KindFilterBar current={kind} hrefFor={(f) => href('waiting', f)} counts={counts} />
        {shown.length ? (
          <>
            <Table caption="Requests waiting for a decision">
              <thead>
                <tr>
                  <Th>Campus</Th>
                  <Th>Items &amp; Central Store stock</Th>
                  <Th>Reason</Th>
                  <Th>Fulfilment</Th>
                  <Th align="right">
                    <span className="sr-only">Actions</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {shown.map(({ r, option, lines }) => (
                  <Tr key={r.id}>
                    <Td className="py-4! align-top">
                      <div className="flex min-w-0 items-start gap-3">
                        <span
                          aria-hidden
                          className="hidden size-10 shrink-0 place-items-center xl:grid rounded-2xl bg-apricot text-ink"
                        >
                          <Building2 size={18} strokeWidth={1.75} />
                        </span>
                        <div className="min-w-0">
                          <Link
                            href={`/cm/requests/${r.id}`}
                            className="cursor-pointer text-base font-semibold tracking-[-0.01em] text-ink transition-colors duration-150 hover:text-accent hover:underline"
                          >
                            {r.lab.name}
                          </Link>
                          <Sub>
                            {r.requestedBy.name} · {labManagerRole}
                          </Sub>
                          <Sub>
                            <span className="tabular">{formatDate(r.createdAt)}</span> (IST)
                          </Sub>
                        </div>
                      </div>
                    </Td>
                    <Td className="max-w-[320px] py-4! align-top">
                      <ul className="space-y-2">
                        {lines.map((l, i) => (
                          <li key={i} className="rounded-2xl bg-[#f4f5f1] px-3.5 py-2 leading-snug">
                            <span className="font-medium text-ink">{l.description}</span>{' '}
                            <span className="tabular font-medium text-ink-2">
                              × {formatCount(l.quantity)}
                            </span>
                            <span
                              className={
                                l.coveredByCentral
                                  ? 'tabular mt-0.5 block text-xs text-success-fg'
                                  : l.itemId && l.centralAvailable > 0
                                    ? 'tabular mt-0.5 block text-xs text-warning-fg'
                                    : 'tabular mt-0.5 block text-xs text-ink-3'
                              }
                            >
                              {l.itemId
                                ? `Central Store has ${formatCount(l.centralAvailable)}`
                                : 'Not linked to a stock item'}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </Td>
                    <Td className="max-w-[230px] py-4! align-top break-words text-ink-2">
                      {r.reason}
                    </Td>
                    <Td className="py-4! align-top">
                      {option === 'CENTRAL_STORE' ? (
                        <Badge tone="success" icon={CheckCircle2}>
                          Central Store can fulfil
                        </Badge>
                      ) : (
                        <Badge tone="warning" icon={ArrowLeftRight}>
                          Needs a supplying campus
                        </Badge>
                      )}
                      <Sub>Awaiting decision</Sub>
                    </Td>
                    <Td align="right" className="py-4! align-top whitespace-nowrap">
                      <LinkButton size="sm" variant="primary" href={`/cm/requests/${r.id}`}>
                        Review
                      </LinkButton>
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            <p className="mt-4 flex w-fit max-w-full items-start gap-2.5 rounded-2xl bg-subtle px-4 py-3 text-xs text-ink-2">
              <Info
                aria-hidden
                size={15}
                strokeWidth={1.75}
                className="mt-0.5 shrink-0 text-accent"
              />
              <span>
                Fulfilment reflects current Central Store availability. You choose the source when
                reviewing a request; nothing is reserved until you confirm a movement.
              </span>
            </p>
          </>
        ) : kind !== 'all' && rows.length > 0 ? (
          <EmptyState
            icon={ArrowLeftRight}
            title="No waiting requests match this fulfilment filter"
            action={
              <LinkButton size="sm" href={href('waiting', 'all')}>
                Show all waiting requests
              </LinkButton>
            }
          >
            Switch back to All to see every request awaiting a decision.
          </EmptyState>
        ) : (
          <EmptyState icon={ArrowLeftRight} title="No requests are waiting">
            New requests from {labManagerRole}s appear here.
          </EmptyState>
        )}
      </div>
    );
  } else if (tab === 'decided') {
    const [declined, actioned] = await Promise.all([
      data.listTransferRequests({ state: 'DECLINED', page: 1, pageSize: 100 }),
      data.listTransferRequests({ state: 'ACTIONED', page: 1, pageSize: 100 }),
    ]);
    const resultIds = actioned.data
      .map((r) => r.resultingShipmentId)
      .filter((x): x is string => !!x);
    const results = new Map(
      (resultIds.length ? await data.listMovements({ ids: resultIds }) : []).map((m) => [m.id, m]),
    );
    const decided = [...declined.data, ...actioned.data]
      .map((r) => ({
        r,
        movement: r.resultingShipmentId ? (results.get(r.resultingShipmentId) ?? null) : null,
      }))
      .sort((a, b) => (b.r.decidedAt ?? '').localeCompare(a.r.decidedAt ?? ''));
    const matches = (m: MovementView | null) => kind === 'all' || (!!m && kindOf(m) === kind);
    const shown = decided.filter((x) => matches(x.movement));
    body = (
      <div className="min-w-0">
        <KindFilterBar current={kind} hrefFor={(f) => href('decided', f)} />
        {shown.length ? (
          <>
            <Table caption="Decided requests">
              <thead>
                <tr>
                  <Th>Campus</Th>
                  <Th>Requested items</Th>
                  <Th>Decision &amp; route</Th>
                  <Th>Decided</Th>
                </tr>
              </thead>
              <tbody>
                {shown.map(({ r, movement }) => (
                  <Tr key={r.id}>
                    <Td className="py-4! align-top">
                      <div className="flex min-w-0 items-start gap-3">
                        <span
                          aria-hidden
                          className="hidden size-10 shrink-0 place-items-center xl:grid rounded-2xl bg-sage text-ink"
                        >
                          <Building2 size={18} strokeWidth={1.75} />
                        </span>
                        <div className="min-w-0">
                          <Link
                            href={`/cm/requests/${r.id}`}
                            className="cursor-pointer text-base font-semibold tracking-[-0.01em] text-ink transition-colors duration-150 hover:text-accent hover:underline"
                          >
                            {r.lab.name}
                          </Link>
                          <Sub>
                            {r.requestedBy.name} · {labManagerRole}
                          </Sub>
                          <Sub>
                            Asked <span className="tabular">{formatDate(r.createdAt)}</span>
                          </Sub>
                        </div>
                      </div>
                    </Td>
                    <Td className="max-w-[270px] py-4! align-top">
                      <ul className="space-y-1">
                        {r.lines.map((l, i) => (
                          <li key={i} className="rounded-2xl bg-[#f4f5f1] px-3.5 py-2 leading-snug">
                            <span className="font-medium text-ink">{l.description}</span>{' '}
                            <span className="tabular text-ink-2">× {formatCount(l.quantity)}</span>
                          </li>
                        ))}
                      </ul>
                    </Td>
                    <Td className="max-w-[340px] py-4! align-top">
                      {r.state === 'DECLINED' ? (
                        <div className="min-w-0 space-y-1">
                          <Badge tone="neutral" icon={Ban}>
                            Declined
                          </Badge>
                          {r.decisionNote ? (
                            <p className="pt-0.5 text-sm break-words text-ink-2">
                              “{r.decisionNote}”
                            </p>
                          ) : null}
                        </div>
                      ) : movement ? (
                        <div className="min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <MovementTypeBadge kind={movement.kind} />
                            {movement.state === 'COMPLETED' ? (
                              <Badge tone="success" icon={CheckCircle2}>
                                Received
                              </Badge>
                            ) : (
                              <Badge tone="warning" icon={Clock}>
                                In progress
                              </Badge>
                            )}
                          </div>
                          <div className="text-xs">
                            <MovementRoute m={movement} />
                          </div>
                        </div>
                      ) : (
                        <Badge tone="success" icon={CheckCircle2}>
                          Went ahead
                        </Badge>
                      )}
                    </Td>
                    <Td className="py-4! align-top whitespace-nowrap">
                      <span className="tabular font-medium text-ink">
                        {r.decidedAt ? formatDate(r.decidedAt) : '—'}
                      </span>
                      {r.decidedBy ? <Sub>{r.decidedBy.name}</Sub> : null}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            {kind !== 'all' ? (
              <p className="mt-4 flex w-fit max-w-full items-start gap-2.5 rounded-2xl bg-subtle px-4 py-3 text-xs text-ink-2">
                <Info
                  aria-hidden
                  size={15}
                  strokeWidth={1.75}
                  className="mt-0.5 shrink-0 text-accent"
                />
                <span>Declined requests have no movement, so they appear only under All.</span>
              </p>
            ) : null}
          </>
        ) : kind !== 'all' && decided.length > 0 ? (
          <EmptyState
            icon={ArrowLeftRight}
            title="No decided requests match this fulfilment filter"
            action={
              <LinkButton size="sm" href={href('decided', 'all')}>
                Show all decided requests
              </LinkButton>
            }
          >
            Declined requests have no movement and appear only under All.
          </EmptyState>
        ) : (
          <EmptyState icon={ArrowLeftRight} title="No decided requests here yet">
            Completed approvals and declined requests will be listed here for audit traceability.
          </EmptyState>
        )}
      </div>
    );
  } else if (tab === 'campus') {
    body = (
      <div className="min-w-0">
        {campusRequests.length ? (
          <>
            <Table caption="Your requests to campuses">
              <thead>
                <tr>
                  <Th>Campus</Th>
                  <Th>Items asked for</Th>
                  <Th>Reason</Th>
                  <Th>Status &amp; progress</Th>
                  <Th align="right">
                    <span className="sr-only">Action</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {campusRequests.map((r) => (
                  <Tr key={r.id}>
                    <Td className="py-4! align-top">
                      <div className="flex min-w-0 items-start gap-3">
                        <span
                          aria-hidden
                          className="hidden size-10 shrink-0 place-items-center xl:grid rounded-2xl bg-lilac text-ink"
                        >
                          <Building2 size={18} strokeWidth={1.75} />
                        </span>
                        <div className="min-w-0">
                          <Link
                            href={`/cm/requests/campus/${r.id}`}
                            className="cursor-pointer text-base font-semibold tracking-[-0.01em] text-ink transition-colors duration-150 hover:text-accent hover:underline"
                          >
                            {r.lab.name}
                          </Link>
                          <Sub>
                            {r.labManager?.name
                              ? `${r.labManager.name} · ${labManagerRole}`
                              : `No ${labManagerRole} assigned`}
                          </Sub>
                          <Sub>
                            Asked <span className="tabular">{formatDate(r.createdAt)}</span>
                          </Sub>
                        </div>
                      </div>
                    </Td>
                    <Td className="max-w-[260px] py-4! align-top">
                      <span className="font-medium text-ink">{requestItemsText(r)}</span>
                      {r.shipment && r.shipment.units !== r.requestedUnits ? (
                        <Sub>
                          <span className="tabular">
                            {formatCount(r.shipment.units)} of {formatCount(r.requestedUnits)}
                          </span>{' '}
                          sent
                        </Sub>
                      ) : null}
                    </Td>
                    <Td className="max-w-[220px] py-4! align-top break-words text-ink-2">
                      {r.reason}
                    </Td>
                    <Td className="max-w-[300px] py-4! align-top">
                      <CampusRequestProgress r={r} />
                    </Td>
                    <Td align="right" className="py-4! align-top whitespace-nowrap">
                      <LinkButton
                        size="sm"
                        variant="secondary"
                        href={`/cm/requests/campus/${r.id}`}
                      >
                        Inspect
                      </LinkButton>
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            <p className="mt-4 flex w-fit max-w-full items-start gap-2.5 rounded-2xl bg-subtle px-4 py-3 text-xs text-ink-2">
              <Info
                aria-hidden
                size={15}
                strokeWidth={1.75}
                className="mt-0.5 shrink-0 text-accent"
              />
              <span>
                Asking moves nothing. The campus {labManagerRole} prepares and ships the items and
                stays responsible until you accept them in Incoming.
              </span>
            </p>
          </>
        ) : (
          <EmptyState
            icon={Building2}
            title="No requests to campuses yet"
            action={
              <LinkButton variant="primary" size="sm" href="/cm/requests/campus/new" icon={Plus}>
                Ask a campus for items
              </LinkButton>
            }
          >
            Ask a campus when the Central Store needs equipment returned from it.
          </EmptyState>
        )}
      </div>
    );
  } else {
    const counts = {
      all: open.length,
      central: open.filter((m) => kindOf(m) === 'central').length,
      transfer: open.filter((m) => kindOf(m) === 'transfer').length,
    };
    const shown = open.filter((m) => kind === 'all' || kindOf(m) === kind);
    body = (
      <div className="min-w-0">
        <KindFilterBar current={kind} hrefFor={(f) => href('movements', f)} counts={counts} />
        {shown.length ? (
          <>
            <Table caption="Movements in progress">
              <thead>
                <tr>
                  <Th>Movement &amp; route</Th>
                  <Th>Items</Th>
                  <Th>Transit status</Th>
                  <Th>Responsible</Th>
                </tr>
              </thead>
              <tbody>
                {shown.map((m) => (
                  <Tr key={m.id}>
                    <Td className="py-4! align-top">
                      <div className="flex min-w-0 items-start gap-3">
                        <span
                          aria-hidden
                          className="hidden size-10 shrink-0 place-items-center xl:grid rounded-2xl bg-sky-soft text-ink"
                        >
                          <Truck size={18} strokeWidth={1.75} />
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <MovementTypeBadge kind={m.kind} />
                            {m.transferRequestId ? (
                              <Link
                                href={`/cm/requests/${m.transferRequestId}`}
                                className="inline-flex h-6 cursor-pointer items-center rounded-full border border-line bg-surface px-2.5 text-xs font-semibold text-accent transition-colors duration-150 hover:border-ink/40 hover:text-accent-hover"
                              >
                                For a request
                              </Link>
                            ) : null}
                          </div>
                          <div className="mt-1.5">
                            <MovementRoute m={m} />
                          </div>
                          <Sub>
                            Started <span className="tabular">{formatDate(m.createdAt)}</span>
                          </Sub>
                        </div>
                      </div>
                    </Td>
                    <Td className="max-w-[280px] py-4! align-top">
                      <span className="font-medium text-ink">{m.itemsSummary}</span>
                      <Sub>
                        <span className="tabular">{formatCount(m.units)}</span>{' '}
                        {m.units === 1 ? 'unit' : 'units'} in total
                      </Sub>
                      {m.note ? (
                        <span className="mt-2 block rounded-2xl bg-[#f4f5f1] px-3.5 py-2 text-xs break-words text-ink-2">
                          <span className="font-medium text-ink">Note:</span> {m.note}
                        </span>
                      ) : null}
                    </Td>
                    <Td className="max-w-[260px] py-4! align-top">
                      <MovementProgress m={m} />
                    </Td>
                    <Td className="py-4! align-top">
                      <MovementResponsible m={m} />
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            <p className="mt-4 flex w-fit max-w-full items-start gap-2.5 rounded-2xl bg-subtle px-4 py-3 text-xs text-ink-2">
              <Info
                aria-hidden
                size={15}
                strokeWidth={1.75}
                className="mt-0.5 shrink-0 text-accent"
              />
              <span>
                Movements stay open until the receiving {labManagerRole} accepts or flags every
                item. There is no cancel step. Hand-backs from closing labs are under Incoming.
              </span>
            </p>
          </>
        ) : kind !== 'all' && open.length > 0 ? (
          <EmptyState
            icon={Truck}
            title="No movements in progress match this filter"
            action={
              <LinkButton size="sm" href={href('movements', 'all')}>
                Show all movements in progress
              </LinkButton>
            }
          >
            Switch back to All to see every active Central Store shipment and campus transfer.
          </EmptyState>
        ) : (
          <EmptyState icon={Truck} title="No movements in progress">
            Shipments from the Central Store and transfers between campuses appear here until the
            receiving {labManagerRole} accepts them.
          </EmptyState>
        )}
      </div>
    );
  }

  return (
    <div className="min-w-0">
      <PageHeader
        title="Requests"
        description={`Requests from ${labManagerRole}s, items moving to campuses, and your requests to campuses.`}
        actions={
          tab === 'campus' ? (
            <LinkButton variant="primary" href="/cm/requests/campus/new" icon={Plus}>
              Ask a campus for items
            </LinkButton>
          ) : (
            <LinkButton variant="primary" href="/cm/send" icon={Send}>
              Send to lab
            </LinkButton>
          )
        }
      />
      <Tabs
        current={tab}
        tabs={[
          {
            key: 'waiting',
            label: (
              <>
                Waiting{' '}
                <span className="inline-flex rounded-full bg-white">
                  <Badge tone={waiting.page.total > 0 ? 'warning' : 'neutral'} className="tabular">
                    {formatCount(waiting.page.total)}
                  </Badge>
                </span>
              </>
            ),
            href: '/cm/requests',
          },
          { key: 'decided', label: 'Decided', href: '/cm/requests?tab=decided' },
          {
            key: 'movements',
            label: (
              <>
                Movements in progress{' '}
                <span className="inline-flex rounded-full bg-white">
                  <Badge tone={open.length > 0 ? 'info' : 'neutral'} className="tabular">
                    {formatCount(open.length)}
                  </Badge>
                </span>
              </>
            ),
            href: '/cm/requests?tab=movements',
          },
          {
            key: 'campus',
            label: (
              <>
                Requests to campuses{' '}
                <span className="inline-flex rounded-full bg-white">
                  <Badge tone={campusOpen > 0 ? 'info' : 'neutral'} className="tabular">
                    {formatCount(campusOpen)}
                  </Badge>
                </span>
              </>
            ),
            href: '/cm/requests?tab=campus',
          },
        ]}
      />
      {body}
    </div>
  );
}
