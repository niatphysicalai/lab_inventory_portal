import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getDataSource } from '@/data-access/server';
import { formatDateTime } from '@/client/format';
import { ReceiptEditor } from '@/app/(cm)/cm/incoming/[shipmentId]/ReceiptEditor';
import { PageHeader } from '@/components/ui/PageHeader';

export const metadata: Metadata = { title: 'Receive hand-back' };

/** S-07 receipt of a closing lab's hand-back. Only hand-backs are received by the Central Manager. */
export default async function ReceivePage({ params }: { params: Promise<{ shipmentId: string }> }) {
  const { shipmentId } = await params;
  const shipment = await getDataSource().getShipment(shipmentId);
  if (!shipment || shipment.kind !== 'LAB_HANDBACK') notFound();
  const title = `${shipment.fromLab?.name ?? 'Lab'} hand-back`;
  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Incoming', href: '/cm/incoming' }, { label: title }]}
        title={title}
        description={`Sent by ${shipment.sender.name} (Lab Associate) on ${formatDateTime(shipment.shippedAt ?? shipment.createdAt)} IST. For each item, enter how many arrived. The rest are flagged.`}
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
          version: shipment.version,
          fromLabName: shipment.fromLab?.name ?? 'the lab',
          senderName: shipment.sender.name,
          lines: shipment.lines,
        }}
      />
    </>
  );
}
