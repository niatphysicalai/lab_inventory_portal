import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getDataSource } from '@/data-access/server';
import { formatDateTime } from '@/client/format';
import { ReceiptEditor } from '@/app/(cm)/cm/incoming/[shipmentId]/ReceiptEditor';
import { PageHeader } from '@/components/ui/PageHeader';

export const metadata: Metadata = { title: 'Receive items' };

/**
 * S-07 receipt by the Central Manager: a closing lab's hand-back, or items a campus sends because the Central
 * Manager asked for them (D-030, LAB_TO_CENTRAL). Other shipments are received by Lab Managers.
 */
export default async function ReceivePage({ params }: { params: Promise<{ shipmentId: string }> }) {
  const { shipmentId } = await params;
  const shipment = await getDataSource().getShipment(shipmentId);
  if (!shipment || (shipment.kind !== 'LAB_HANDBACK' && shipment.kind !== 'LAB_TO_CENTRAL'))
    notFound();
  const requested = shipment.kind === 'LAB_TO_CENTRAL';
  const title = requested
    ? `Items from ${shipment.fromLab?.name ?? 'a campus'}`
    : `${shipment.fromLab?.name ?? 'Lab'} hand-back`;
  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Incoming', href: '/cm/incoming' }, { label: title }]}
        title={title}
        description={`Sent by ${shipment.sender.name} (Lab Manager) on ${formatDateTime(shipment.shippedAt ?? shipment.createdAt)} IST. For each item, enter how many arrived. The rest are flagged.`}
      />
      {shipment.note ? (
        <p className="mb-4 max-w-[720px] rounded-md border border-line bg-surface px-4 py-3 text-sm break-words">
          <span className="font-medium">Note from {shipment.sender.name}:</span> {shipment.note}
        </p>
      ) : null}
      {/* Always mounted: after a receipt the page refreshes from the database and the editor keeps showing
          the confirmed result; opened later, it shows the received summary. */}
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
