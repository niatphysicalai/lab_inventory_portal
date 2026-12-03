import { Building2, Calendar, FileText, Package, UserRound } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getDataSource } from '@/data-access/server';
import { formatCount, formatDateTime, plural } from '@/client/format';
import { ReceiptEditor } from '@/app/(cm)/cm/incoming/[shipmentId]/ReceiptEditor';
import { displayRole } from '@/components/copy/labels';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { Badge } from '@/components/ui/Badge';
import { PageHeader } from '@/components/ui/PageHeader';

export const metadata: Metadata = { title: 'Receive shipment' };

/**
 * S-07 receipt at Central Store: supports both closing-lab hand-backs (LAB_HANDBACK) and
 * campus-request shipments (LAB_TO_CENTRAL, D-030).
 */
export default async function ReceivePage({ params }: { params: Promise<{ shipmentId: string }> }) {
  const { shipmentId } = await params;
  const shipment = await getDataSource().getShipment(shipmentId);
  if (!shipment || (shipment.kind !== 'LAB_HANDBACK' && shipment.kind !== 'LAB_TO_CENTRAL')) {
    notFound();
  }

  const requested = shipment.kind === 'LAB_TO_CENTRAL';
  const title = requested
    ? `Items from ${shipment.fromLab?.name ?? 'a campus'}`
    : `${shipment.fromLab?.name ?? 'Lab'} hand-back`;
  const senderRoleLabel = displayRole('LAB_ASSOCIATE');
  const shippedAt = formatDateTime(shipment.shippedAt ?? shipment.createdAt);
  const totalExpected = shipment.lines.reduce((sum, l) => sum + l.quantitySent, 0);
  const hasPending = shipment.lines.some((l) => !l.receivedAt);

  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Incoming', href: '/cm/incoming' }, { label: title }]}
        title={title}
        badge={
          hasPending ? (
            <StatusBadge status="IN_TRANSIT" />
          ) : (
            <Badge tone="success" marker="●">
              Received
            </Badge>
          )
        }
        description="The sending campus stays responsible until you accept each item. Enter how many arrived for each line — any shortfall is flagged."
      />

      <section
        aria-label="Shipment summary"
        className="mb-5 min-w-0 rounded-lg border border-line bg-surface p-4 shadow-card"
      >
        <dl className="grid min-w-0 grid-cols-1 gap-x-6 gap-y-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="min-w-0">
            <dt className="flex items-center gap-1.5 text-xs font-medium text-ink-3">
              <Building2 aria-hidden size={14} strokeWidth={1.75} className="shrink-0" />
              Source campus
            </dt>
            <dd className="mt-1 truncate text-sm font-medium text-ink">
              {shipment.fromLab?.name ?? (requested ? 'Campus' : 'Closing lab')}
            </dd>
          </div>

          <div className="min-w-0">
            <dt className="flex items-center gap-1.5 text-xs font-medium text-ink-3">
              <UserRound aria-hidden size={14} strokeWidth={1.75} className="shrink-0" />
              Responsible sender
            </dt>
            <dd className="mt-1 min-w-0 text-sm">
              <span className="font-medium text-ink">{shipment.sender.name}</span>
              <span className="ml-1.5 text-xs text-ink-3">{senderRoleLabel}</span>
            </dd>
          </div>

          <div className="min-w-0">
            <dt className="flex items-center gap-1.5 text-xs font-medium text-ink-3">
              <Calendar aria-hidden size={14} strokeWidth={1.75} className="shrink-0" />
              Shipped
            </dt>
            <dd className="tabular mt-1 text-sm font-medium text-ink">{shippedAt} IST</dd>
          </div>

          <div className="min-w-0">
            <dt className="flex items-center gap-1.5 text-xs font-medium text-ink-3">
              <Package aria-hidden size={14} strokeWidth={1.75} className="shrink-0" />
              Expected shipment
            </dt>
            <dd className="tabular mt-1 text-sm">
              <span className="font-medium text-ink">
                {formatCount(totalExpected)} {totalExpected === 1 ? 'unit' : 'units'}
              </span>
              <span className="ml-1.5 text-xs text-ink-3">
                · {plural(shipment.lines.length, 'line')}
              </span>
            </dd>
          </div>
        </dl>

        {shipment.note ? (
          <div className="mt-3.5 flex min-w-0 items-start gap-2.5 border-t border-line pt-3 text-sm">
            <FileText
              aria-hidden
              size={15}
              strokeWidth={1.75}
              className="mt-0.5 shrink-0 text-ink-3"
            />
            <p className="min-w-0 flex-1 break-words text-ink-2">
              <span className="font-medium text-ink">Note from {shipment.sender.name}: </span>
              {shipment.note}
            </p>
          </div>
        ) : null}
      </section>

      {/* Always mounted: after a receipt the page refreshes from the database and keeps showing the result. */}
      <ReceiptEditor
        shipment={{
          id: shipment.id,
          kind: requested ? 'REQUESTED' : 'HANDBACK',
          version: shipment.version,
          fromLabName: shipment.fromLab?.name ?? 'the lab',
          senderName: shipment.sender.name,
          lines: shipment.lines,
        }}
      />
    </>
  );
}
