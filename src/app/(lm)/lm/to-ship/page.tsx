import { PackageCheck } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { requireLabManager } from '@/data-access/lm-server';
import { listLmToShip } from '@/data-access/lm/movement';
import { CENTRAL_STORE } from '@/data-access/views-lm-movement';
import { formatDateTime } from '@/client/format';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { Badge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { Sub, Table, Td, Th, Tr } from '@/components/ui/Table';

export const metadata: Metadata = { title: 'To ship' };

/**
 * Lab Manager To ship: items Reserved for transfer at this campus — transfers the Central Manager authorised
 * (FR-11) and items prepared for a Central Manager request (D-030). Oldest first.
 */
export default async function LmToShipPage() {
  const { lab } = await requireLabManager();
  const rows = await listLmToShip();
  return (
    <>
      <PageHeader
        title="To ship"
        description={`Items reserved at ${lab.name} that are waiting to leave. Mark them as shipped when they go.`}
      />
      {rows.length ? (
        <Table caption={`Items waiting to leave ${lab.name}`}>
          <thead>
            <tr>
              <Th>Going to</Th>
              <Th>Items</Th>
              <Th>Status</Th>
              <Th>
                <span className="sr-only">Actions</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => (
              <Tr key={s.id}>
                <Td className="align-top">
                  <Link href={`/lm/to-ship/${s.id}`} className="text-accent hover:underline">
                    {s.toLab?.name ?? CENTRAL_STORE}
                  </Link>{' '}
                  {s.kind === 'LAB_TO_CENTRAL' ? (
                    <Badge tone="info">Central Manager request</Badge>
                  ) : (
                    <Badge tone="reserved">Campus transfer</Badge>
                  )}
                  <Sub>Reserved {formatDateTime(s.createdAt)} IST</Sub>
                </Td>
                <Td className="max-w-[340px] align-top">
                  {s.itemsSummary}
                  {s.note ? (
                    <span className="mt-1 block text-xs break-words text-ink-2">
                      <span className="font-medium">Note:</span> {s.note}
                    </span>
                  ) : null}
                </Td>
                <Td className="align-top">
                  <StatusBadge status="RESERVED_FOR_TRANSFER" quantity={s.units} />
                </Td>
                <Td className="text-right align-top whitespace-nowrap">
                  <LinkButton size="sm" variant="primary" href={`/lm/to-ship/${s.id}`}>
                    Ship
                  </LinkButton>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <EmptyState icon={PackageCheck} title="Nothing is waiting to be shipped">
          Transfers the Central Manager authorises and items you prepare for the Central Manager
          appear here.
        </EmptyState>
      )}
    </>
  );
}
