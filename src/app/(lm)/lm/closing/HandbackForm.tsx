'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useCommand } from '@/client/use-command';
import { formatCount } from '@/client/format';
import { shipHandback } from '@/data-access/lm-client/audits';
import type { LmClosingStockLine } from '@/data-access/views-lm-audits';
import { Button } from '@/components/ui/Button';
import { ChangeSummary } from '@/components/ui/ChangeSummary';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { inputClass } from '@/components/ui/Field';
import { Table, Td, Th, Tr } from '@/components/ui/Table';

/** Choose stock and quantities, confirm once. There is no cancel after sending (not defined by the PRD). */
export function HandbackForm({ lines }: { lines: LmClosingStockLine[] }) {
  const router = useRouter();
  const [qty, setQty] = useState<Record<string, number>>({});
  const [confirm, setConfirm] = useState(false);
  const cmd = useCommand(shipHandback);

  if (!lines.length)
    return (
      <p className="rounded-md border border-line bg-surface px-4 py-3 text-sm text-ink-2">
        Nothing is left in your lab to send back.
      </p>
    );

  const picked = lines.filter((l) => (qty[l.allocationId] ?? 0) > 0);
  const totalUnits = picked.reduce((n, l) => n + qty[l.allocationId]!, 0);
  const setQuantity = (l: LmClosingStockLine, raw: string) => {
    const n = Math.min(l.quantity, Math.max(0, Math.floor(Number(raw) || 0)));
    setQty((q) => ({ ...q, [l.allocationId]: n }));
  };
  const allSelected =
    picked.length === lines.length && picked.every((l) => qty[l.allocationId] === l.quantity);

  const send = async () => {
    const r = await cmd.run(
      picked.map((l) => ({
        allocationId: l.allocationId,
        expectedVersion: l.version,
        quantity: qty[l.allocationId]!,
      })),
    );
    if (r.ok) {
      setConfirm(false);
      setQty({});
      router.refresh();
    }
  };

  return (
    <>
      <Table caption="In lab stock that can be sent back">
        <thead>
          <tr>
            <Th>Item</Th>
            <Th align="right">In lab</Th>
            <Th align="right">Send back</Th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => (
            <Tr key={l.allocationId}>
              <Td>{l.itemName}</Td>
              <Td align="right">{formatCount(l.quantity)}</Td>
              <Td align="right">
                <input
                  aria-label={`Quantity of ${l.itemName} to send back`}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={l.quantity}
                  value={qty[l.allocationId] ?? 0}
                  onChange={(e) => setQuantity(l, e.target.value)}
                  className={`${inputClass} !w-20 text-right`}
                />
              </Td>
            </Tr>
          ))}
        </tbody>
      </Table>
      <div className="mt-3 flex items-center gap-3">
        <Button variant="primary" disabled={!picked.length} onClick={() => setConfirm(true)}>
          Send back
        </Button>
        <Button
          variant="ghost"
          onClick={() =>
            setQty(
              allSelected ? {} : Object.fromEntries(lines.map((l) => [l.allocationId, l.quantity])),
            )
          }
        >
          {allSelected ? 'Clear selection' : 'Select everything'}
        </Button>
        {picked.length ? (
          <span className="text-sm text-ink-2">
            {formatCount(totalUnits)} units from {picked.length} item
            {picked.length === 1 ? '' : 's'}
          </span>
        ) : null}
      </div>
      <ConfirmDialog
        open={confirm}
        onClose={() => {
          setConfirm(false);
          cmd.reset();
        }}
        title="Send these items back?"
        confirmLabel="Send back"
        pendingLabel="Sending…"
        onConfirm={send}
        pending={cmd.pending}
        error={cmd.error}
      >
        <ul className="mb-1 list-disc pl-5 text-sm">
          {picked.map((l) => (
            <li key={l.allocationId}>
              {l.itemName}, quantity {qty[l.allocationId]}
            </li>
          ))}
        </ul>
        <ChangeSummary
          rows={[
            [
              'Status',
              <span key="s" className="flex items-center gap-1.5">
                <StatusBadge status="IN_LAB" /> → <StatusBadge status="IN_TRANSIT" />
              </span>,
            ],
            ['Responsible', 'You, until the Central Manager accepts them'],
          ]}
        />
      </ConfirmDialog>
    </>
  );
}
