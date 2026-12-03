import { Eye, Inbox, PackageCheck } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import type { Role } from '@/contracts';
import { getDataSource } from '@/data-access/server';
import { formatCount, formatDateTime, plural } from '@/client/format';
import { Responsible } from '@/components/domain/Responsible';
import { LabStatusBadge, StatusBadge } from '@/components/domain/StatusBadge';
import { Badge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { Sub, Table, Td, Th, Tr } from '@/components/ui/Table';

export const metadata: Metadata = { title: 'Incoming' };

/**
 * S-07 Incoming: items on their way to the Central Store — hand-backs from closing labs (FR-09, FR-03)
 * and items a campus sends because you asked for them (D-030, LAB_TO_CENTRAL).
 */
export default async function IncomingPage() {
  const data = getDataSource();
  const [handbacks, requested, labs] = await Promise.all([
    data.listShipments({ kind: 'LAB_HANDBACK', state: 'IN_TRANSIT', page: 1, pageSize: 100 }),
    data.listShipments({ kind: 'LAB_TO_CENTRAL', state: 'IN_TRANSIT', page: 1, pageSize: 100 }),
    data.listLabOptions(),
  ]);
  const shipments = [...handbacks.data, ...requested.data].sort((a, b) =>
    (a.shippedAt ?? a.createdAt).localeCompare(b.shippedAt ?? b.createdAt),
  );
  const labById = Object.fromEntries(labs.map((l) => [l.id, l]));

  return (
    <>
      <PageHeader
        title="Incoming"
        badge={
          shipments.length > 0 ? (
            <Badge tone="info" className="tabular">
              {plural(shipments.length, 'shipment')}
            </Badge>
          ) : undefined
        }
        description="Hand-backs from closing labs and items requested from campuses. The sending campus stays responsible until you accept each item."
      />
      {shipments.length ? (
        <Table caption="Incoming shipments waiting for receipt at Central Store">
          <thead>
            <tr>
              <Th>Source campus</Th>
              <Th>Reason</Th>
              <Th>Items</Th>
              <Th align="right">Total units</Th>
              <Th>Shipped</Th>
              <Th>Responsible</Th>
              <Th>Status</Th>
              <Th align="right">
                <span className="sr-only">Action</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {shipments.map((s) => {
              const sourceLab = s.fromLab ? labById[s.fromLab.id] : undefined;
              const senderRole: Role =
                sourceLab?.instructor?.id === s.sender.id ? 'INSTRUCTOR' : 'LAB_ASSOCIATE';
              const isInTransit = s.state === 'IN_TRANSIT';

              return (
                <Tr key={s.id}>
                  <Td className="min-w-[160px]">
                    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                      <Link
                        href={`/cm/incoming/${s.id}`}
                        className="cursor-pointer font-semibold text-brand-navy transition-colors duration-150 hover:text-accent hover:underline"
                      >
                        {s.fromLab?.name ?? 'Campus'}
                      </Link>
                      {sourceLab?.lifecycle === 'CLOSING' ? (
                        <LabStatusBadge lifecycle="CLOSING" />
                      ) : null}
                    </div>
                    {sourceLab?.collegeName && sourceLab.collegeName !== s.fromLab?.name ? (
                      <Sub>{sourceLab.collegeName}</Sub>
                    ) : null}
                  </Td>
                  <Td className="whitespace-nowrap">
                    {s.kind === 'LAB_TO_CENTRAL' ? (
                      <Badge tone="info" marker="●">
                        You asked for these
                      </Badge>
                    ) : (
                      <Badge tone="warning" marker="■">
                        Lab closing
                      </Badge>
                    )}
                  </Td>
                  <Td className="max-w-[280px] min-w-[170px]">
                    <span className="block font-medium text-ink">{s.itemsSummary}</span>
                    <Sub>{plural(s.lineCount, 'line')}</Sub>
                    {s.note ? (
                      <span className="mt-1 block text-xs break-words text-ink-2">
                        <span className="font-medium text-ink">Note:</span> {s.note}
                      </span>
                    ) : null}
                  </Td>
                  <Td align="right" className="whitespace-nowrap">
                    <span className="tabular font-medium text-ink">{formatCount(s.units)}</span>
                    {s.unitsReceived > 0 ? (
                      <Sub>{formatCount(s.unitsReceived)} received</Sub>
                    ) : null}
                  </Td>
                  <Td className="tabular whitespace-nowrap text-ink-2">
                    {formatDateTime(s.shippedAt ?? s.createdAt)} IST
                  </Td>
                  <Td className="whitespace-nowrap">
                    <Responsible person={{ name: s.sender.name, role: senderRole }} />
                  </Td>
                  <Td className="whitespace-nowrap">
                    {isInTransit ? (
                      <StatusBadge status="IN_TRANSIT" />
                    ) : (
                      <StatusBadge status="WITH_CENTRAL_MANAGER" />
                    )}
                  </Td>
                  <Td align="right" className="whitespace-nowrap">
                    {isInTransit ? (
                      <LinkButton
                        href={`/cm/incoming/${s.id}`}
                        variant="primary"
                        size="sm"
                        icon={PackageCheck}
                      >
                        Receive
                      </LinkButton>
                    ) : (
                      <LinkButton
                        href={`/cm/incoming/${s.id}`}
                        variant="secondary"
                        size="sm"
                        icon={Eye}
                      >
                        Inspect
                      </LinkButton>
                    )}
                  </Td>
                </Tr>
              );
            })}
          </tbody>
        </Table>
      ) : (
        <EmptyState icon={Inbox} title="No incoming shipments">
          Hand-backs from closing labs and items you requested from campuses will appear here once
          shipped.
        </EmptyState>
      )}
    </>
  );
}
