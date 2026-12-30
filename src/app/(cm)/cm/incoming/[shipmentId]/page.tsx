import { Building2, Calendar, CheckCircle2, FileText, Package, UserRound } from 'lucide-react';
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
            <Badge tone="success" icon={CheckCircle2}>
              Received
            </Badge>
          )
        }
        description="The sending campus stays responsible until you accept each item. Enter how many arrived for each line — any shortfall is flagged."
      />

      <section
        aria-label="Shipment summary"
        className="mb-5 min-w-0 rounded-lg border border-line bg-surface p-6 shadow-card"
      >
        <dl className="grid min-w-0 grid-cols-1 gap-x-6 gap-y-6 sm:grid-cols-2 xl:grid-cols-4">
          <div className="relative min-h-11 min-w-0 pl-14">
            <dt className="text-xs font-medium text-ink-2">
              <span
                aria-hidden
                className="absolute top-0 left-0 grid size-11 place-items-center rounded-2xl bg-sky-soft text-ink"
              >
                <Building2 size={18} strokeWidth={1.75} />
              </span>
              Source campus
            </dt>
            <dd className="mt-1 text-sm font-semibold break-words text-ink">
              {shipment.fromLab?.name ?? (requested ? 'Campus' : 'Closing lab')}
            </dd>
          </div>

          <div className="relative min-h-11 min-w-0 pl-14">
            <dt className="text-xs font-medium text-ink-2">
              <span
                aria-hidden
                className="absolute top-0 left-0 grid size-11 place-items-center rounded-2xl bg-lilac text-ink"
              >
                <UserRound size={18} strokeWidth={1.75} />
              </span>
              Responsible sender
            </dt>
            <dd className="mt-1 min-w-0 text-sm break-words">
              <span className="font-semibold text-ink">{shipment.sender.name}</span>
              <span className="ml-1.5 text-xs text-ink-3">{senderRoleLabel}</span>
            </dd>
          </div>

          <div className="relative min-h-11 min-w-0 pl-14">
            <dt className="text-xs font-medium text-ink-2">
              <span
                aria-hidden
                className="absolute top-0 left-0 grid size-11 place-items-center rounded-2xl bg-apricot text-ink"
              >
                <Calendar size={18} strokeWidth={1.75} />
              </span>
              Shipped
            </dt>
            <dd className="tabular mt-1 text-sm font-semibold text-ink">{shippedAt} IST</dd>
          </div>

          <div className="relative min-h-11 min-w-0 pl-14">
            <dt className="text-xs font-medium text-ink-2">
              <span
                aria-hidden
                className="absolute top-0 left-0 grid size-11 place-items-center rounded-2xl bg-sage text-ink"
              >
                <Package size={18} strokeWidth={1.75} />
              </span>
              Expected shipment
            </dt>
            <dd className="tabular mt-1 text-sm">
              <span className="font-semibold text-ink">
                {formatCount(totalExpected)} {totalExpected === 1 ? 'unit' : 'units'}
              </span>
              <span className="ml-1.5 text-xs text-ink-3">
                · {plural(shipment.lines.length, 'line')}
              </span>
            </dd>
          </div>
        </dl>

        {shipment.note ? (
          <div className="mt-6 flex min-w-0 items-start gap-3 rounded-2xl bg-[#f4f5f1] px-4 py-3.5 text-sm">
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
