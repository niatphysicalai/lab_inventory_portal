'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { shipToCentral, shipTransfer } from '@/data-access/lm-client/movement';
import { units } from '@/client/format';
import { useCommand } from '@/client/use-command';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { Banner } from '@/components/ui/Banner';
import { Button, LinkButton } from '@/components/ui/Button';
import { Change, ChangeSummary } from '@/components/ui/ChangeSummary';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';

/** One "Mark as shipped" with a confirmation that shows the change (T-13 transfer, T-15 Central Store). */
export function ShipPanel({
  shipment,
}: {
  shipment: {
    id: string;
    kind: 'LAB_TO_LAB' | 'LAB_TO_CENTRAL';
    state: 'RESERVED' | 'IN_TRANSIT' | 'COMPLETED';
    version: number;
    to: string;
    units: number;
  };
}) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [done, setDone] = useState(false);
  const cmd = useCommand(shipment.kind === 'LAB_TO_CENTRAL' ? shipToCentral : shipTransfer);
  const receiver = shipment.kind === 'LAB_TO_CENTRAL' ? 'the Central Manager' : `${shipment.to}`;

  if (done || shipment.state !== 'RESERVED') {
    return (
      <Banner
        tone="success"
        title={done ? 'Marked as shipped.' : 'These items have already been shipped.'}
        className="max-w-[720px]"
        actions={
          <LinkButton size="sm" href="/lm/to-ship">
            Back to To ship
          </LinkButton>
        }
      >
        The items are In transit. You stay responsible until {receiver} accepts them.
      </Banner>
    );
  }

  return (
    <>
      <div className="sticky bottom-0 mt-4 flex justify-end gap-2 border-t border-line bg-canvas py-3">
        <Button variant="primary" onClick={() => setConfirm(true)}>
          Mark as shipped
        </Button>
      </div>
      <ConfirmDialog
        open={confirm}
        onClose={() => {
          setConfirm(false);
          cmd.reset();
        }}
        title={`Mark these items as shipped to ${shipment.to}?`}
        confirmLabel="Mark as shipped"
        pendingLabel="Saving…"
        pending={cmd.pending}
        error={cmd.error}
        onConfirm={async () => {
          const r = await cmd.run(shipment.id, { expectedVersion: shipment.version });
          if (r.ok) {
            setConfirm(false);
            setDone(true);
            router.refresh();
          }
        }}
      >
        <p className="text-sm">Do this when the items leave the campus.</p>
        <ChangeSummary
          rows={[
            [
              'Status',
              <span key="s" className="flex flex-wrap items-center gap-1.5">
                {units(shipment.units)}:{' '}
                <Change
                  from={<StatusBadge status="RESERVED_FOR_TRANSFER" />}
                  to={<StatusBadge status="IN_TRANSIT" />}
                />
              </span>,
            ],
            ['Responsible', `Stays with you until ${receiver} accepts`],
          ]}
        />
      </ConfirmDialog>
    </>
  );
}
