import { Inbox } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getDataSource } from '@/data-access/server';
import { formatCount, formatDateTime } from '@/client/format';
import { LabStatusBadge } from '@/components/domain/StatusBadge';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { Table, Td, Th, Tr } from '@/components/ui/Table';

export const metadata: Metadata = { title: 'Incoming' };

/** S-07 Incoming: hand-backs from closing labs waiting for the Central Manager (FR-09, FR-03). */
export default async function IncomingPage() {
  const data = getDataSource();
  const [shipments, labs] = await Promise.all([
    data.listShipments({ kind: 'LAB_HANDBACK', state: 'IN_TRANSIT', page: 1, pageSize: 100 }),
    data.listLabOptions(),
  ]);
  const lifecycle = Object.fromEntries(labs.map((l) => [l.id, l.lifecycle]));
  return (
    <>
      <PageHeader
        title="Incoming"
        description="Items handed back from closing labs. Accept what arrived and flag anything missing or damaged."
      />
      {shipments.data.length ? (
        <Table caption="Hand-backs waiting for you">
          <thead>
            <tr>
              <Th>From lab</Th>
              <Th>Sent by</Th>
              <Th>Sent on</Th>
              <Th>Items</Th>
              <Th align="right">Units</Th>
              <Th align="right">Received so far</Th>
            </tr>
          </thead>
          <tbody>
            {shipments.data.map((s) => (
              <Tr key={s.id}>
                <Td>
                  <Link href={`/cm/incoming/${s.id}`} className="text-accent hover:underline">
                    {s.fromLab?.name}
                  </Link>{' '}
                  {s.fromLab && lifecycle[s.fromLab.id] ? (
                    <LabStatusBadge lifecycle={lifecycle[s.fromLab.id] as 'CLOSING'} />
                  ) : null}
                </Td>
                <Td>{s.sender.name}</Td>
                <Td>{formatDateTime(s.shippedAt ?? s.createdAt)}</Td>
                <Td className="max-w-[320px]">
                  {s.itemsSummary}
                  {s.note ? (
                    <span className="mt-1 block text-xs break-words text-ink-2">
                      <span className="font-medium">Note:</span> {s.note}
                    </span>
                  ) : null}
                </Td>
                <Td align="right">{formatCount(s.units)}</Td>
                <Td align="right">{formatCount(s.unitsReceived)}</Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <EmptyState icon={Inbox} title="Nothing is waiting for you">
          Hand-backs from closing labs appear here.
        </EmptyState>
      )}
    </>
  );
}
