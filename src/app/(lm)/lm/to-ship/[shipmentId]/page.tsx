import { FileText, Package } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { requireLabManager } from '@/data-access/lm-server';
import { getLmShipment } from '@/data-access/lm/movement';
import { CENTRAL_STORE } from '@/data-access/views-lm-movement';
import { formatCount, formatDateTime } from '@/client/format';
import { ShipPanel } from '@/app/(lm)/lm/to-ship/[shipmentId]/ShipPanel';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { FLUSH_TABLE, Panel } from '@/components/lm/parts';
import { PageHeader } from '@/components/ui/PageHeader';
import { Sub, Table, Td, Th, Tr } from '@/components/ui/Table';

export const metadata: Metadata = { title: 'Ship items' };

/**
 * One reserved shipment from this campus: a transfer to another campus (FR-11, T-13) or items prepared for the
 * Central Manager (D-030, T-15). One main action: Mark as shipped (Reserved for transfer → In transit).
 */
export default async function LmShipPage({ params }: { params: Promise<{ shipmentId: string }> }) {
  const { shipmentId } = await params;
  const { lab } = await requireLabManager();
  const found = await getLmShipment(shipmentId);
  if (
    !found ||
    found.shipment.fromLab?.id !== lab.id ||
    (found.shipment.kind !== 'LAB_TO_LAB' && found.shipment.kind !== 'LAB_TO_CENTRAL')
  )
    notFound();
  const { shipment } = found;
  const to = shipment.toLab?.name ?? CENTRAL_STORE;
  const total = shipment.lines.reduce((n, l) => n + l.quantitySent, 0);

  return (
    <>
      <PageHeader
        crumbs={[{ label: 'To ship', href: '/lm/to-ship' }, { label: `To ${to}` }]}
        title={`Ship items to ${to}`}
        description={
          shipment.kind === 'LAB_TO_CENTRAL'
            ? `You prepared these for the Central Manager on ${formatDateTime(shipment.createdAt)} IST.`
            : `The Central Manager authorised this transfer on ${formatDateTime(shipment.createdAt)} IST.`
        }
      />
      {shipment.note ? (
        <p className="relative mb-6 rounded-lg border border-line bg-surface py-4 pr-5 pl-13 text-sm break-words text-ink-2 shadow-card">
          <FileText
            aria-hidden
            size={17}
            strokeWidth={1.75}
            className="absolute top-[17px] left-5 text-ink-3"
          />
          <span className="font-semibold text-ink">Note from the Central Manager:</span>{' '}
          {shipment.note}
        </p>
      ) : null}
      <Panel icon={Package} iconClassName="bg-sky" title="Items" flush>
        <Table caption={`Items going to ${to}`} className={FLUSH_TABLE}>
          <thead>
            <tr>
              <Th>Item</Th>
              <Th align="right">Quantity</Th>
              <Th>Status</Th>
            </tr>
          </thead>
          <tbody>
            {shipment.lines.map((l) => (
              <Tr key={l.id}>
                <Td className="font-semibold">
                  {l.itemName}
                  {l.serialOrTag ? <Sub mono>{l.serialOrTag}</Sub> : null}
                </Td>
                <Td align="right" className="text-base font-semibold">
                  {formatCount(l.quantitySent)}
                </Td>
                <Td>
                  <StatusBadge
                    status={shipment.state === 'RESERVED' ? 'RESERVED_FOR_TRANSFER' : 'IN_TRANSIT'}
                  />
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      </Panel>
      <ShipPanel
        shipment={{
          id: shipment.id,
          kind: shipment.kind as 'LAB_TO_LAB' | 'LAB_TO_CENTRAL',
          state: shipment.state,
          version: shipment.version,
          to,
          units: total,
        }}
      />
    </>
  );
}
