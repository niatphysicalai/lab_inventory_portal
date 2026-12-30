import { PackageCheck, Send } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { requireLabManager } from '@/data-access/lm-server';
import { listLmToShip } from '@/data-access/lm/movement';
import { CENTRAL_STORE } from '@/data-access/views-lm-movement';
import { formatDateTime } from '@/client/format';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { ACTION_TABLE, IconTile } from '@/components/lm/parts';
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
        <Table caption={`Items waiting to leave ${lab.name}`} className={ACTION_TABLE}>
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
                <Td className="lg:min-w-[220px] py-4! align-top!">
                  <div className="flex min-w-0 items-start gap-3">
                    <IconTile className={s.kind === 'LAB_TO_CENTRAL' ? 'bg-sky-soft' : 'bg-lilac'}>
                      <Send strokeWidth={1.75} />
                    </IconTile>
                    <div className="min-w-0">
                      <Link
                        href={`/lm/to-ship/${s.id}`}
                        className="cursor-pointer text-base font-semibold text-ink transition-colors duration-150 hover:text-accent hover:underline"
                      >
                        {s.toLab?.name ?? CENTRAL_STORE}
                      </Link>{' '}
                      {s.kind === 'LAB_TO_CENTRAL' ? (
                        <Badge tone="info">Central Manager request</Badge>
                      ) : (
                        <Badge tone="reserved">Campus transfer</Badge>
                      )}
                      <Sub>Reserved {formatDateTime(s.createdAt)} IST</Sub>
                    </div>
                  </div>
                </Td>
                <Td className="max-w-[380px] min-w-[160px] py-4! align-top! font-medium">
                  {s.itemsSummary}
                  {s.note ? (
                    <span className="mt-2 block rounded-xl bg-[#f4f5f1] px-3 py-2 text-xs break-words text-ink-2">
                      <span className="font-medium text-ink">Note:</span> {s.note}
                    </span>
                  ) : null}
                </Td>
                <Td className="py-4! align-top!">
                  <StatusBadge status="RESERVED_FOR_TRANSFER" quantity={s.units} />
                </Td>
                <Td className="py-4! text-right align-top! whitespace-nowrap">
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
