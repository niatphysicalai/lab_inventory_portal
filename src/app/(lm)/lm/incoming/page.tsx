import { Inbox, Truck } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { requireLabManager } from '@/data-access/lm-server';
import { listLmIncoming } from '@/data-access/lm/movement';
import { CENTRAL_STORE } from '@/data-access/views-lm-movement';
import { formatCount, formatDateTime } from '@/client/format';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { ACTION_TABLE, IconTile } from '@/components/lm/parts';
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
        <Table caption={`Items on their way to ${lab.name}`} className={ACTION_TABLE}>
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
                <Td className="lg:min-w-[220px] py-4! align-top!">
                  <div className="flex min-w-0 items-start gap-3">
                    <IconTile className={s.kind === 'LAB_TO_LAB' ? 'bg-lilac' : 'bg-sky-soft'}>
                      <Truck strokeWidth={1.75} />
                    </IconTile>
                    <div className="min-w-0">
                      <Link
                        href={`/lm/incoming/${s.id}`}
                        className="cursor-pointer text-base font-semibold text-ink transition-colors duration-150 hover:text-accent hover:underline"
                      >
                        {s.fromLab?.name ?? CENTRAL_STORE}
                      </Link>{' '}
                      {s.kind === 'LAB_TO_LAB' ? (
                        <Badge tone="reserved">Campus transfer</Badge>
                      ) : (
                        <Badge tone="info">Central Store</Badge>
                      )}
                      <Sub>Shipped {formatDateTime(s.shippedAt ?? s.createdAt)} IST</Sub>
                    </div>
                  </div>
                </Td>
                <Td className="max-w-[320px] min-w-[160px] py-4! align-top! font-medium">
                  {s.itemsSummary}
                  {s.note ? (
                    <span className="mt-2 block rounded-xl bg-[#f4f5f1] px-3 py-2 text-xs break-words text-ink-2">
                      <span className="font-medium text-ink">Note:</span> {s.note}
                    </span>
                  ) : null}
                </Td>
                <Td align="right" className="py-4! align-top!">
                  <StatusBadge status="IN_TRANSIT" quantity={s.units - s.unitsReceived} />
                  {s.unitsReceived ? (
                    <Sub>{formatCount(s.unitsReceived)} already received</Sub>
                  ) : null}
                </Td>
                <Td className="lg:min-w-[130px] py-4! align-top! font-medium">
                  {s.sender.name}
                  <Sub>Until you accept</Sub>
                </Td>
                <Td className="py-4! text-right align-top! whitespace-nowrap">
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
