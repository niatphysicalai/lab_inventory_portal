import { Inbox } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { requireLabManager } from '@/data-access/lm-server';
import { listLmIncoming } from '@/data-access/lm/movement';
import { CENTRAL_STORE } from '@/data-access/views-lm-movement';
import { formatCount, formatDateTime } from '@/client/format';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { Badge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { Sub, Table, Td, Th, Tr } from '@/components/ui/Table';

export const metadata: Metadata = { title: 'Incoming' };

/**
 * Lab Manager Incoming (FR-09, FR-11): items on their way to this campus — from the Central Store or another
 * campus. The sender stays responsible until you accept. Oldest first.
 */
export default async function LmIncomingPage() {
  const { lab } = await requireLabManager();
  const rows = await listLmIncoming();
  return (
    <>
      <PageHeader
        title="Incoming"
        description={`Items on their way to ${lab.name}. Check what arrived, then accept it or flag what is missing or damaged.`}
      />
      {rows.length ? (
        <Table caption={`Items on their way to ${lab.name}`}>
          <thead>
            <tr>
              <Th>From</Th>
              <Th>Items</Th>
              <Th align="right">Units</Th>
              <Th>Responsible now</Th>
              <Th>
                <span className="sr-only">Actions</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => (
              <Tr key={s.id}>
                <Td className="align-top">
                  <Link href={`/lm/incoming/${s.id}`} className="text-accent hover:underline">
                    {s.fromLab?.name ?? CENTRAL_STORE}
                  </Link>{' '}
                  {s.kind === 'LAB_TO_LAB' ? (
                    <Badge tone="reserved">Campus transfer</Badge>
                  ) : (
                    <Badge tone="info">Central Store</Badge>
                  )}
                  <Sub>Shipped {formatDateTime(s.shippedAt ?? s.createdAt)} IST</Sub>
                </Td>
                <Td className="max-w-[320px] align-top">
                  {s.itemsSummary}
                  {s.note ? (
                    <span className="mt-1 block text-xs break-words text-ink-2">
                      <span className="font-medium">Note:</span> {s.note}
                    </span>
                  ) : null}
                </Td>
                <Td align="right" className="align-top">
                  <StatusBadge status="IN_TRANSIT" quantity={s.units - s.unitsReceived} />
                  {s.unitsReceived ? (
                    <Sub>{formatCount(s.unitsReceived)} already received</Sub>
                  ) : null}
                </Td>
                <Td className="align-top">
                  {s.sender.name}
                  <Sub>Until you accept</Sub>
                </Td>
                <Td className="text-right align-top whitespace-nowrap">
                  <LinkButton size="sm" variant="primary" href={`/lm/incoming/${s.id}`}>
                    Check and accept
                  </LinkButton>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <EmptyState icon={Inbox} title="Nothing is on its way to you">
          Shipments from the Central Store and transfers from other campuses appear here once they
          are shipped.
        </EmptyState>
      )}
    </>
  );
}
