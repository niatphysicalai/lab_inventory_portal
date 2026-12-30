import { ArrowLeftRight, ClipboardList, Send } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { requireLabManager } from '@/data-access/lm-server';
import {
  listLmCentralRequests,
  listLmTransferRequests,
  lmInLabUnitsByItem,
} from '@/data-access/lm/movement';
import type { CentralRequestProgressView } from '@/data-access/views-lm-movement';
import { formatCount, formatDate } from '@/client/format';
import { first, type RawSearchParams } from '@/client/search-params';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { COMPACT_TABLE, ACTION_TABLE, IconTile } from '@/components/lm/parts';
import { Badge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { Sub, Table, Td, Th, Tr } from '@/components/ui/Table';
import { Tabs } from '@/components/ui/Tabs';

export const metadata: Metadata = { title: 'Requests' };

const STATE_LABEL = { WAITING: 'Waiting', DECLINED: 'Declined', ACTIONED: 'Going ahead' } as const;

/** What the Lab Manager does next with a Central Manager request (plain words). */
function nextStep(r: CentralRequestProgressView) {
  switch (r.stage) {
    case 'WAITING':
      return 'Prepare the items';
    case 'PREPARED':
      return 'Ship them (see To ship)';
    case 'IN_TRANSIT':
      return 'Waiting for the Central Manager to accept';
    case 'RECEIVED':
      return 'Received by the Central Manager';
  }
}

/**
 * Lab Manager Requests (D-030, FR-10): (1) what the Central Manager asked this campus for, with requested vs In
 * lab quantities and the next step; (2) this Lab Manager's own requests for items and their status.
 */
export default async function LmRequestsPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const { lab } = await requireLabManager();
  const tab = first((await searchParams).tab) === 'mine' ? 'mine' : 'central';
  const [central, mine] = await Promise.all([listLmCentralRequests(), listLmTransferRequests()]);
  const waitingCentral = central.filter((r) => r.stage === 'WAITING');

  let body: React.ReactNode;
  if (tab === 'central') {
    const available = await lmInLabUnitsByItem([
      ...new Set(waitingCentral.flatMap((r) => r.lines.map((l) => l.itemId))),
    ]);
    // Waiting first (today's job), then the rest newest first.
    const rows = [...waitingCentral, ...central.filter((r) => r.stage !== 'WAITING')];
    body = rows.length ? (
      <Table caption="Requests from the Central Manager" className={ACTION_TABLE}>
        <thead>
          <tr>
            <Th>Asked</Th>
            <Th>Items: asked for / In lab now</Th>
            <Th>Reason and instructions</Th>
            <Th>Next step</Th>
            <Th>
              <span className="sr-only">Actions</span>
            </Th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <Tr key={r.id}>
              <Td className="py-4! align-top! whitespace-nowrap">
                <div className="flex items-start gap-3">
                  <IconTile className={r.stage === 'WAITING' ? 'bg-apricot' : 'bg-sky-soft'}>
                    <ArrowLeftRight strokeWidth={1.75} />
                  </IconTile>
                  <div>
                    <Link
                      href={`/lm/requests/central/${r.id}`}
                      className="cursor-pointer font-semibold text-ink transition-colors duration-150 hover:text-accent hover:underline"
                    >
                      {formatDate(r.createdAt)}
                    </Link>
                    <Sub>{r.requestedBy.name}</Sub>
                  </div>
                </div>
              </Td>
              <Td className="max-w-[320px] min-w-[150px] space-y-2 py-4! align-top!">
                {r.lines.map((l) => (
                  <span
                    key={l.itemId}
                    className="block rounded-2xl bg-[#f4f5f1] px-3.5 py-2 font-medium"
                  >
                    {l.itemName}
                    {l.serialOrTag ? ` (${l.serialOrTag})` : ''} × {formatCount(l.quantity)}
                    {r.stage === 'WAITING' ? (
                      <span
                        className={
                          (available[l.itemId] ?? 0) >= l.quantity
                            ? 'block text-xs font-normal text-success-fg'
                            : 'block text-xs font-normal text-warning-fg'
                        }
                      >
                        {formatCount(available[l.itemId] ?? 0)} In lab now
                      </span>
                    ) : null}
                  </span>
                ))}
              </Td>
              <Td className="max-w-[280px] min-w-[150px] py-4! align-top! break-words text-ink-2!">
                {r.reason}
                {r.instructions ? (
                  <span className="mt-1 block text-xs">
                    <span className="font-medium text-ink">Instructions:</span> {r.instructions}
                  </span>
                ) : null}
              </Td>
              <Td className="max-w-[240px] lg:min-w-[160px] py-4! align-top!">
                {r.stage === 'WAITING' ? (
                  <Badge tone="warning">To do</Badge>
                ) : r.stage === 'PREPARED' ? (
                  <StatusBadge status="RESERVED_FOR_TRANSFER" quantity={r.shipment?.units} />
                ) : r.stage === 'IN_TRANSIT' ? (
                  <StatusBadge status="IN_TRANSIT" quantity={r.shipment?.units} />
                ) : (
                  <Badge tone="success">Received</Badge>
                )}
                {r.partlySent ? (
                  <>
                    {' '}
                    <Badge tone="info">Partly sent</Badge>
                  </>
                ) : null}
                <span className="mt-1.5 block text-xs text-ink-2">{nextStep(r)}</span>
              </Td>
              <Td className="py-4! text-right align-top! whitespace-nowrap">
                {r.stage === 'WAITING' ? (
                  <LinkButton size="sm" variant="primary" href={`/lm/requests/central/${r.id}`}>
                    Prepare
                  </LinkButton>
                ) : r.stage === 'PREPARED' && r.shipment ? (
                  <LinkButton size="sm" href={`/lm/to-ship/${r.shipment.id}`}>
                    Ship
                  </LinkButton>
                ) : (
                  <LinkButton size="sm" variant="ghost" href={`/lm/requests/central/${r.id}`}>
                    View
                  </LinkButton>
                )}
              </Td>
            </Tr>
          ))}
        </tbody>
      </Table>
    ) : (
      <EmptyState icon={ClipboardList} title="The Central Manager hasn't asked you for anything">
        When the Central Manager asks {lab.name} for items, the request appears here.
      </EmptyState>
    );
  } else {
    body = mine.length ? (
      <Table caption="Your requests for items" className={COMPACT_TABLE}>
        <thead>
          <tr>
            <Th>Asked</Th>
            <Th>Items</Th>
            <Th>Reason</Th>
            <Th>Status</Th>
          </tr>
        </thead>
        <tbody>
          {mine.map((r) => (
            <Tr key={r.id}>
              <Td className="py-4! align-top! whitespace-nowrap">
                <span className="flex items-center gap-3 font-semibold text-ink">
                  <IconTile
                    className={
                      r.state === 'WAITING'
                        ? 'bg-apricot'
                        : r.state === 'DECLINED'
                          ? 'bg-neutral-bg'
                          : 'bg-sage'
                    }
                  >
                    <Send strokeWidth={1.75} />
                  </IconTile>
                  {formatDate(r.createdAt)}
                </span>
              </Td>
              <Td className="max-w-[320px] min-w-[150px] space-y-2 py-4! align-top!">
                {r.lines.map((l, i) => (
                  <span key={i} className="block rounded-2xl bg-[#f4f5f1] px-3.5 py-2 font-medium">
                    {l.description} × {formatCount(l.quantity)}
                  </span>
                ))}
              </Td>
              <Td className="max-w-[280px] min-w-[150px] py-4! align-top! break-words text-ink-2!">
                {r.reason}
              </Td>
              <Td className="max-w-[260px] lg:min-w-[180px] py-4! align-top!">
                <Badge
                  tone={
                    r.state === 'WAITING'
                      ? 'warning'
                      : r.state === 'DECLINED'
                        ? 'neutral'
                        : 'success'
                  }
                >
                  {STATE_LABEL[r.state]}
                </Badge>
                {r.state === 'WAITING' ? (
                  <Sub>Waiting for the Central Manager to decide</Sub>
                ) : r.state === 'DECLINED' ? (
                  <span className="mt-2 block rounded-xl bg-[#f4f5f1] px-3 py-2 text-xs break-words text-ink-2">
                    “{r.decisionNote}”
                  </span>
                ) : (
                  <Sub>Items are on their way. See Incoming when they are shipped.</Sub>
                )}
              </Td>
            </Tr>
          ))}
        </tbody>
      </Table>
    ) : (
      <EmptyState icon={Send} title="You haven't asked for any items yet">
        Ask the Central Manager when {lab.name} needs more items.
      </EmptyState>
    );
  }

  return (
    <>
      <PageHeader
        title="Requests"
        description={
          tab === 'central'
            ? 'What the Central Manager has asked you to send to the Central Store.'
            : `Items you asked the Central Manager for. They come to ${lab.name}.`
        }
        actions={
          tab === 'mine' ? (
            <LinkButton variant="primary" href="/lm/requests/new">
              Ask for items
            </LinkButton>
          ) : undefined
        }
      />
      <Tabs
        current={tab}
        tabs={[
          {
            key: 'central',
            label: (
              <>
                From the Central Manager <Badge>{formatCount(waitingCentral.length)}</Badge>
              </>
            ),
            href: '/lm/requests',
          },
          {
            key: 'mine',
            label: 'My requests',
            href: '/lm/requests?tab=mine',
          },
        ]}
      />
      {body}
    </>
  );
}
