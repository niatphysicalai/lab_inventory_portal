import { ArrowLeftRight } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getDataSource } from '@/data-access/server';
import { formatCount, formatDate } from '@/client/format';
import { first, type RawSearchParams } from '@/client/search-params';
import { DeclineButton } from '@/app/(cm)/cm/transfers/DeclineButton';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { Badge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { Table, Td, Th, Tr } from '@/components/ui/Table';
import { Tabs } from '@/components/ui/Tabs';

export const metadata: Metadata = { title: 'Transfer requests' };

const TABS = ['waiting', 'decided', 'progress'] as const;
type Tab = (typeof TABS)[number];

/** S-08 Transfer requests (FR-10, FR-11): decide requests; follow transfers until accepted. */
export default async function TransfersPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const sp = await searchParams;
  const t = first(sp.tab);
  const tab: Tab = (TABS as readonly string[]).includes(t ?? '') ? (t as Tab) : 'waiting';
  const data = getDataSource();
  const [waiting, declined, actioned, transfers] = await Promise.all([
    data.listTransferRequests({ state: 'WAITING', page: 1, pageSize: 100 }),
    data.listTransferRequests({ state: 'DECLINED', page: 1, pageSize: 100 }),
    data.listTransferRequests({ state: 'ACTIONED', page: 1, pageSize: 100 }),
    data.listShipments({ kind: 'LAB_TO_LAB', page: 1, pageSize: 100 }),
  ]);
  const inProgress = transfers.data.filter((s) => s.state !== 'COMPLETED');
  const decided = [...declined.data, ...actioned.data].sort((a, b) =>
    (b.decidedAt ?? '').localeCompare(a.decidedAt ?? ''),
  );
  const items = (lines: { description: string; quantity: number }[]) =>
    lines.map((l) => `${l.description} × ${formatCount(l.quantity)}`).join('; ');

  let body: React.ReactNode;
  if (tab === 'waiting') {
    body = waiting.data.length ? (
      <Table caption="Transfer requests waiting for a decision">
        <thead>
          <tr>
            <Th>Requested</Th>
            <Th>Lab</Th>
            <Th>Requested by</Th>
            <Th>Items</Th>
            <Th>Reason</Th>
            <Th>
              <span className="sr-only">Actions</span>
            </Th>
          </tr>
        </thead>
        <tbody>
          {waiting.data.map((r) => (
            <Tr key={r.id}>
              <Td className="whitespace-nowrap">{formatDate(r.createdAt)}</Td>
              <Td>
                <Link href={`/cm/labs/${r.lab.id}`} className="text-accent hover:underline">
                  {r.lab.name}
                </Link>
              </Td>
              <Td>{r.requestedBy.name}</Td>
              <Td className="max-w-[260px]">{items(r.lines)}</Td>
              <Td className="max-w-[280px] text-ink-2">{r.reason}</Td>
              <Td className="text-right whitespace-nowrap">
                <span className="inline-flex gap-2">
                  <DeclineButton
                    request={{
                      id: r.id,
                      version: r.version,
                      labName: r.lab.name,
                      requestedBy: r.requestedBy.name,
                      items: items(r.lines),
                    }}
                  />
                  <LinkButton
                    size="sm"
                    variant="primary"
                    href={`/cm/transfers/new?request=${r.id}`}
                  >
                    Go ahead
                  </LinkButton>
                </span>
              </Td>
            </Tr>
          ))}
        </tbody>
      </Table>
    ) : (
      <EmptyState icon={ArrowLeftRight} title="No transfer requests are waiting">
        New requests from Lab Associates appear here.
      </EmptyState>
    );
  } else if (tab === 'decided') {
    body = decided.length ? (
      <Table caption="Decided transfer requests">
        <thead>
          <tr>
            <Th>Requested</Th>
            <Th>Lab</Th>
            <Th>Items</Th>
            <Th>Decision</Th>
            <Th>Decided</Th>
          </tr>
        </thead>
        <tbody>
          {decided.map((r) => (
            <Tr key={r.id}>
              <Td className="whitespace-nowrap">{formatDate(r.createdAt)}</Td>
              <Td>{r.lab.name}</Td>
              <Td className="max-w-[260px]">{items(r.lines)}</Td>
              <Td className="max-w-[340px]">
                {r.state === 'DECLINED' ? (
                  <>
                    <Badge>Declined</Badge> <span className="text-ink-2">“{r.decisionNote}”</span>
                  </>
                ) : (
                  <>
                    <Badge>Went ahead</Badge>{' '}
                    <span className="text-ink-2">A transfer was started.</span>
                  </>
                )}
              </Td>
              <Td className="whitespace-nowrap">
                {r.decidedAt ? formatDate(r.decidedAt) : ''}
                {r.decidedBy ? (
                  <span className="block text-xs text-ink-3">{r.decidedBy.name}</span>
                ) : null}
              </Td>
            </Tr>
          ))}
        </tbody>
      </Table>
    ) : (
      <EmptyState icon={ArrowLeftRight} title="No decided requests yet" />
    );
  } else {
    body = inProgress.length ? (
      <>
        <Table caption="Transfers in progress">
          <thead>
            <tr>
              <Th>From → To</Th>
              <Th>Items</Th>
              <Th>Where it is</Th>
              <Th>Since</Th>
            </tr>
          </thead>
          <tbody>
            {inProgress.map((s) => (
              <Tr key={s.id}>
                <Td>
                  {s.fromLab?.name} → {s.toLab?.name}
                </Td>
                <Td className="max-w-[260px]">{s.itemsSummary}</Td>
                <Td>
                  {s.state === 'RESERVED' ? (
                    <>
                      <StatusBadge status="RESERVED_FOR_TRANSFER" />{' '}
                      <span className="text-ink-2">Waiting for {s.sender.name} to ship</span>
                    </>
                  ) : (
                    <>
                      <StatusBadge status="IN_TRANSIT" />{' '}
                      <span className="text-ink-2">
                        On the way, waiting for {s.toLab?.name} to accept. {s.sender.name} stays
                        responsible.
                      </span>
                    </>
                  )}
                </Td>
                <Td className="whitespace-nowrap">{formatDate(s.shippedAt ?? s.createdAt)}</Td>
              </Tr>
            ))}
          </tbody>
        </Table>
        <p className="mt-2 text-sm text-ink-3">
          Transfers stay open until the receiving Lab Associate accepts or flags every item. There
          is no cancel step.
        </p>
      </>
    ) : (
      <EmptyState icon={ArrowLeftRight} title="No transfers in progress" />
    );
  }

  return (
    <>
      <PageHeader
        title="Transfer requests"
        description="Requests from Lab Associates, and transfers between labs."
        actions={
          <LinkButton variant="primary" href="/cm/transfers/new">
            Start a transfer
          </LinkButton>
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
            href: '/cm/transfers',
          },
          { key: 'decided', label: 'Decided', href: '/cm/transfers?tab=decided' },
          {
            key: 'progress',
            label: (
              <>
                Transfers in progress <Badge>{formatCount(inProgress.length)}</Badge>
              </>
            ),
            href: '/cm/transfers?tab=progress',
          },
        ]}
      />
      {body}
    </>
  );
}
