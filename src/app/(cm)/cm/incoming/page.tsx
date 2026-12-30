import { Building2, Eye, Inbox, PackageCheck, Send, TriangleAlert } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import type { Role } from '@/contracts';
import { getDataSource } from '@/data-access/server';
import { formatCount, formatDateTime, plural } from '@/client/format';
import { Responsible } from '@/components/domain/Responsible';
import { LabStatusBadge, StatusBadge } from '@/components/domain/StatusBadge';
import { Badge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { cn } from '@/components/ui/cn';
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
        <Table
          caption="Incoming shipments waiting for receipt at Central Store"
          className="[&_td]:px-3! [&_td:first-child]:pl-5! [&_th]:px-3! [&_th:first-child]:pl-5!"
        >
          <thead>
            <tr>
              <Th>Source campus</Th>
              <Th>Status</Th>
              <Th>Reason</Th>
              <Th>Items</Th>
              <Th align="right">Total units</Th>
              <Th>Shipped</Th>
              <Th>Responsible</Th>
              <Th align="right" className="sticky right-0 max-[1439px]:border-l">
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
                  <Td className="min-w-[160px] py-4! min-[1440px]:min-w-[200px]">
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        aria-hidden
                        className={cn(
                          'hidden size-10 shrink-0 place-items-center rounded-2xl text-ink min-[1440px]:grid',
                          s.kind === 'LAB_TO_CENTRAL' ? 'bg-sky-soft' : 'bg-apricot',
                        )}
                      >
                        <Building2 size={18} strokeWidth={1.75} />
                      </span>
                      <div className="min-w-0">
                        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                          <Link
                            href={`/cm/incoming/${s.id}`}
                            className="cursor-pointer font-semibold break-words text-ink transition-colors duration-150 hover:text-accent hover:underline"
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
                      </div>
                    </div>
                  </Td>
                  <Td className="whitespace-nowrap">
                    {isInTransit ? (
                      <StatusBadge status="IN_TRANSIT" />
                    ) : (
                      <StatusBadge status="WITH_CENTRAL_MANAGER" />
                    )}
                  </Td>
                  <Td className="whitespace-nowrap">
                    {s.kind === 'LAB_TO_CENTRAL' ? (
                      <Badge tone="info" icon={Send}>
                        You asked for these
                      </Badge>
                    ) : (
                      <Badge tone="warning" icon={TriangleAlert}>
                        Lab closing
                      </Badge>
                    )}
                  </Td>
                  <Td className="max-w-[280px] min-w-[160px]">
                    <span className="block font-medium text-ink">{s.itemsSummary}</span>
                    <Sub>{plural(s.lineCount, 'line')}</Sub>
                    {s.note ? (
                      <span className="mt-2 block rounded-xl bg-[#f4f5f1] px-3 py-2 text-xs break-words text-ink-2">
                        <span className="font-medium text-ink">Note:</span> {s.note}
                      </span>
                    ) : null}
                  </Td>
                  <Td align="right" className="whitespace-nowrap">
                    <span className="tabular text-xl font-semibold tracking-[-0.03em] text-ink">
                      {formatCount(s.units)}
                    </span>
                    {s.unitsReceived > 0 ? (
                      <Sub>{formatCount(s.unitsReceived)} received</Sub>
                    ) : null}
                  </Td>
                  <Td className="tabular min-w-[125px] text-ink-2!">
                    {formatDateTime(s.shippedAt ?? s.createdAt)} IST
                  </Td>
                  <Td className="whitespace-nowrap">
                    <Responsible person={{ name: s.sender.name, role: senderRole }} />
                  </Td>
                  <Td
                    align="right"
                    className="sticky right-0 border-line bg-surface max-[1439px]:border-l whitespace-nowrap group-hover/row:bg-brand-surface!"
                  >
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
