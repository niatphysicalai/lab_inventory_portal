import { ArrowLeftRight, Building2, Truck } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getDataSource } from '@/data-access/server';
import type { TransferRequestView } from '@/data-access/views';
import type { MovementView } from '@/data-access/views-movement';
import { classifyRequest, lineFulfilment } from '@/domain/movement/fulfilment';
import { formatCount, formatDate } from '@/client/format';
import { first, type RawSearchParams } from '@/client/search-params';
import {
  KindFilterBar,
  MovementProgress,
  MovementResponsible,
  MovementRoute,
  MovementTypeBadge,
  kindOf,
  type KindFilter,
} from '@/app/(cm)/cm/requests/movement-parts';
import {
  CampusRequestProgress,
  requestItemsText,
} from '@/app/(cm)/cm/requests/campus/campus-parts';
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

const itemsText = (lines: TransferRequestView['lines']) =>
  lines.map((l) => `${l.description} × ${formatCount(l.quantity)}`).join('; ');

/**
 * Requests (FR-10, FR-11, D-029; renamed from "Transfer requests"). Waiting requests from Lab Associates, the
 * decisions taken, and every movement in progress (Central Store shipments and campus transfers, including
 * those started without a request). Opening or reviewing a request reserves nothing.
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
      <>
        <KindFilterBar current={kind} hrefFor={(f) => href('waiting', f)} counts={counts} />
        {shown.length ? (
          <>
            <Table caption="Requests waiting for a decision">
              <thead>
                <tr>
                  <Th>Campus</Th>
                  <Th>Items and Central Store availability</Th>
                  <Th>Reason</Th>
                  <Th>Fulfilment</Th>
                  <Th>
                    <span className="sr-only">Actions</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {shown.map(({ r, option, lines }) => (
                  <Tr key={r.id}>
                    <Td className="align-top">
                      <Link href={`/cm/requests/${r.id}`} className="text-accent hover:underline">
                        {r.lab.name}
                      </Link>
                      <Sub>{r.requestedBy.name}</Sub>
                      <Sub>{formatDate(r.createdAt)} (IST)</Sub>
                    </Td>
                    <Td className="max-w-[320px] align-top">
                      {lines.map((l, i) => (
                        <span key={i} className="block py-0.5">
                          {l.description} × {formatCount(l.quantity)}
                          <span
                            className={
                              l.coveredByCentral
                                ? 'block text-xs text-success-fg'
                                : 'block text-xs text-ink-3'
                            }
                          >
                            {l.itemId
                              ? `Central Store has ${formatCount(l.centralAvailable)}`
                              : 'Not linked to a stock item'}
                          </span>
                        </span>
                      ))}
                    </Td>
                    <Td className="max-w-[220px] align-top text-ink-2">{r.reason}</Td>
                    <Td className="align-top">
                      {option === 'CENTRAL_STORE' ? (
                        <Badge tone="success">Central Store can fulfil</Badge>
                      ) : (
                        <Badge tone="warning">Needs a supplying campus</Badge>
                      )}
                    </Td>
                    <Td className="text-right align-top whitespace-nowrap">
                      <LinkButton size="sm" variant="primary" href={`/cm/requests/${r.id}`}>
                        Review
                      </LinkButton>
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            <p className="mt-2 text-sm text-ink-3">
              Fulfilment shows what the Central Store holds now. You choose the source when you
              review a request; nothing is reserved until you confirm a movement.
            </p>
          </>
        ) : (
          <EmptyState icon={ArrowLeftRight} title="No requests are waiting">
            New requests from Lab Managers appear here.
          </EmptyState>
        )}
      </>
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
      <>
        <KindFilterBar current={kind} hrefFor={(f) => href('decided', f)} />
        {shown.length ? (
          <>
            <Table caption="Decided requests">
              <thead>
                <tr>
                  <Th>Campus</Th>
                  <Th>Items</Th>
                  <Th>Decision</Th>
                  <Th>Decided</Th>
                </tr>
              </thead>
              <tbody>
                {shown.map(({ r, movement }) => (
                  <Tr key={r.id}>
                    <Td className="align-top">
                      <Link href={`/cm/requests/${r.id}`} className="text-accent hover:underline">
                        {r.lab.name}
                      </Link>
                      <Sub>{r.requestedBy.name}</Sub>
                      <Sub>Asked {formatDate(r.createdAt)}</Sub>
                    </Td>
                    <Td className="max-w-[260px] align-top">{itemsText(r.lines)}</Td>
                    <Td className="max-w-[320px] align-top">
                      {r.state === 'DECLINED' ? (
                        <>
                          <Badge>Declined</Badge>{' '}
                          <span className="text-ink-2">“{r.decisionNote}”</span>
                        </>
                      ) : movement ? (
                        <>
                          <MovementTypeBadge kind={movement.kind} />{' '}
                          <span className="text-ink-2">
                            {movement.kind === 'CENTRAL_TO_LAB'
                              ? 'Sent from the Central Store.'
                              : `Transfer from ${movement.fromLab?.name ?? 'a campus'}.`}{' '}
                            {movement.state === 'COMPLETED'
                              ? 'Received.'
                              : 'Movement still in progress.'}
                          </span>
                        </>
                      ) : (
                        <Badge>Went ahead</Badge>
                      )}
                    </Td>
                    <Td className="align-top whitespace-nowrap">
                      {r.decidedAt ? formatDate(r.decidedAt) : ''}
                      {r.decidedBy ? <Sub>{r.decidedBy.name}</Sub> : null}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            {kind !== 'all' ? (
              <p className="mt-2 text-sm text-ink-3">
                Declined requests have no movement, so they appear only under All.
              </p>
            ) : null}
          </>
        ) : (
          <EmptyState icon={ArrowLeftRight} title="No decided requests here yet" />
        )}
      </>
    );
  } else if (tab === 'campus') {
    body = campusRequests.length ? (
      <>
        <Table caption="Your requests to campuses">
          <thead>
            <tr>
              <Th>Campus</Th>
              <Th>Items asked for</Th>
              <Th>Reason</Th>
              <Th>Where it is</Th>
            </tr>
          </thead>
          <tbody>
            {campusRequests.map((r) => (
              <Tr key={r.id}>
                <Td className="align-top">
                  <Link
                    href={`/cm/requests/campus/${r.id}`}
                    className="text-accent hover:underline"
                  >
                    {r.lab.name}
                  </Link>
                  <Sub>{r.labManager?.name ?? 'No Lab Manager'}</Sub>
                  <Sub>Asked {formatDate(r.createdAt)}</Sub>
                </Td>
                <Td className="max-w-[260px] align-top">
                  {requestItemsText(r)}
                  {r.shipment && r.shipment.units !== r.requestedUnits ? (
                    <Sub>
                      {formatCount(r.shipment.units)} of {formatCount(r.requestedUnits)} sent
                    </Sub>
                  ) : null}
                </Td>
                <Td className="max-w-[220px] align-top break-words text-ink-2">{r.reason}</Td>
                <Td className="max-w-[300px] align-top">
                  <CampusRequestProgress r={r} />
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
        <p className="mt-2 text-sm text-ink-3">
          Asking moves nothing. The campus Lab Manager prepares and ships the items and stays
          responsible until you accept them in Incoming.
        </p>
      </>
    ) : (
      <EmptyState icon={Building2} title="You haven't asked any campus for items">
        Ask a campus when the Central Store needs items back from it.
      </EmptyState>
    );
  } else {
    const counts = {
      all: open.length,
      central: open.filter((m) => kindOf(m) === 'central').length,
      transfer: open.filter((m) => kindOf(m) === 'transfer').length,
    };
    const shown = open.filter((m) => kind === 'all' || kindOf(m) === kind);
    body = (
      <>
        <KindFilterBar current={kind} hrefFor={(f) => href('movements', f)} counts={counts} />
        {shown.length ? (
          <>
            <Table caption="Movements in progress">
              <thead>
                <tr>
                  <Th>Movement</Th>
                  <Th>Items</Th>
                  <Th>Where it is</Th>
                  <Th>Responsible</Th>
                </tr>
              </thead>
              <tbody>
                {shown.map((m) => (
                  <Tr key={m.id}>
                    <Td className="align-top">
                      <MovementTypeBadge kind={m.kind} />
                      <span className="mt-1 block">
                        <MovementRoute m={m} />
                      </span>
                      <Sub>Started {formatDate(m.createdAt)}</Sub>
                      {m.transferRequestId ? (
                        <Sub>
                          <Link
                            href={`/cm/requests/${m.transferRequestId}`}
                            className="text-accent hover:underline"
                          >
                            For a request
                          </Link>
                        </Sub>
                      ) : null}
                    </Td>
                    <Td className="max-w-[280px] align-top">
                      {m.itemsSummary}
                      <Sub>{formatCount(m.units)} units in total</Sub>
                      {m.note ? (
                        <span className="mt-1 block text-xs break-words text-ink-2">
                          <span className="font-medium">Note:</span> {m.note}
                        </span>
                      ) : null}
                    </Td>
                    <Td className="max-w-[260px] align-top">
                      <MovementProgress m={m} />
                    </Td>
                    <Td className="align-top">
                      <MovementResponsible m={m} />
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            <p className="mt-2 text-sm text-ink-3">
              Movements stay open until the receiving Lab Manager accepts or flags every item. There
              is no cancel step. Hand-backs from closing labs are under Incoming.
            </p>
          </>
        ) : (
          <EmptyState icon={Truck} title="No movements in progress">
            Shipments from the Central Store and transfers between campuses appear here until they
            are accepted.
          </EmptyState>
        )}
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Requests"
        description="Requests from Lab Managers, items moving to campuses, and your requests to campuses."
        actions={
          tab === 'campus' ? (
            <LinkButton variant="primary" href="/cm/requests/campus/new">
              Ask a campus for items
            </LinkButton>
          ) : (
            <LinkButton variant="primary" href="/cm/send">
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
                Waiting <Badge>{formatCount(waiting.page.total)}</Badge>
              </>
            ),
            href: '/cm/requests',
          },
          { key: 'decided', label: 'Decided', href: '/cm/requests?tab=decided' },
          {
            key: 'movements',
            label: (
              <>
                Movements in progress <Badge>{formatCount(open.length)}</Badge>
              </>
            ),
            href: '/cm/requests?tab=movements',
          },
          {
            key: 'campus',
            label: (
              <>
                Requests to campuses <Badge>{formatCount(campusOpen)}</Badge>
              </>
            ),
            href: '/cm/requests?tab=campus',
          },
        ]}
      />
      {body}
    </>
  );
}
