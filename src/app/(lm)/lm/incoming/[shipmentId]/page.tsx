import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { requireLabManager } from '@/data-access/lm-server';
import { getLmShipment } from '@/data-access/lm/movement';
import { CENTRAL_STORE } from '@/data-access/views-lm-movement';
import { formatDateTime } from '@/client/format';
import { LmReceiptEditor } from '@/app/(lm)/lm/incoming/[shipmentId]/LmReceiptEditor';
import { HistoryTimeline } from '@/components/domain/HistoryTimeline';
import { Section } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';

export const metadata: Metadata = { title: 'Check and accept' };

/**
 * One shipment to this campus (FR-09, FR-11): where it came from, what was sent, who is responsible now, the note
 * and its history — and the receipt (accept some or all; flag the rest with a reason and note).
 */
export default async function LmIncomingShipmentPage({
  params,
}: {
  params: Promise<{ shipmentId: string }>;
}) {
  const { shipmentId } = await params;
  const { lab } = await requireLabManager();
  const found = await getLmShipment(shipmentId);
  if (
    !found ||
    found.shipment.toLab?.id !== lab.id ||
    (found.shipment.kind !== 'CENTRAL_TO_LAB' && found.shipment.kind !== 'LAB_TO_LAB') ||
    found.shipment.state === 'RESERVED'
  )
    notFound();
  const { shipment, history } = found;
  const from = shipment.fromLab?.name ?? CENTRAL_STORE;
  const labNames: Record<string, string> = { [lab.id]: lab.name };
  if (shipment.fromLab) labNames[shipment.fromLab.id] = shipment.fromLab.name;

  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Incoming', href: '/lm/incoming' }, { label: `From ${from}` }]}
        title={`Items from ${from}`}
        description={`Shipped by ${shipment.sender.name} on ${formatDateTime(shipment.shippedAt ?? shipment.createdAt)} IST. ${shipment.sender.name} stays responsible until you accept.`}
      />
      {shipment.note ? (
        <p className="mb-4 max-w-[720px] rounded-md border border-line bg-surface px-4 py-3 text-sm break-words">
          <span className="font-medium">Note from {shipment.sender.name}:</span> {shipment.note}
        </p>
      ) : null}
      <LmReceiptEditor
        shipment={{
          id: shipment.id,
          version: shipment.version,
          fromName: from,
          senderName: shipment.sender.name,
          lines: shipment.lines,
        }}
      />
      <Section title="History" className="mt-8" flush>
        {history.length ? (
          <HistoryTimeline lines={history} labNames={labNames} />
        ) : (
          <p className="p-4 text-sm text-ink-3">No history yet.</p>
        )}
      </Section>
    </>
  );
}
