'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import type { StockRow } from '@/contracts';
import { startTransfer } from '@/data-access/client';
import type { LabOption } from '@/data-access/views';
import { formatCount, units } from '@/client/format';
import { useCommand } from '@/client/use-command';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { Button, LinkButton } from '@/components/ui/Button';
import { Change, ChangeSummary } from '@/components/ui/ChangeSummary';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Field, QuantityInput, Select } from '@/components/ui/Field';
import { Sub, Table, Td, Th, Tr } from '@/components/ui/Table';

/**
 * Start a transfer (FR-11; INTERACTION_PATTERNS 2.16). Only items that are In lab are offered; items with
 * students or reserved can't be moved (PRD §4). Items become Reserved for transfer at the supplying lab.
 */
export function TransferWizard({
  labs,
  fromLabId,
  toLabId: initialTo,
  requestId,
  rows,
}: {
  labs: LabOption[];
  fromLabId: string;
  toLabId: string;
  requestId?: string;
  rows: StockRow[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [toLabId, setToLabId] = useState(initialTo);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [confirm, setConfirm] = useState(false);
  const [done, setDone] = useState(false);
  const cmd = useCommand(startTransfer);
  const from = labs.find((l) => l.id === fromLabId);
  const to = labs.find((l) => l.id === toLabId);
  const lines = rows.filter((r) => (qty[r.allocationId] ?? 0) > 0);
  const total = lines.reduce((s, r) => s + (qty[r.allocationId] ?? 0), 0);
  const canSupply = (l: LabOption) => l.lifecycle === 'ACTIVE' && !!l.labAssociate;

  if (done && from && to) {
    return (
      <div
        tabIndex={-1}
        ref={(el) => el?.focus()}
        className="max-w-[640px] rounded-md border border-line bg-surface p-5 focus:outline-none"
      >
        <h2 className="text-lg font-semibold text-success-fg">Transfer started</h2>
        <p className="mt-1 mb-4 text-ink-2">
          {units(total)} are Reserved for transfer at {from.name}. {from.labAssociate?.name} has
          been asked to pack and ship them to {to.name}.
        </p>
        <LinkButton variant="primary" href="/cm/transfers?tab=progress">
          View transfers in progress
        </LinkButton>
      </div>
    );
  }

  return (
    <div className="max-w-[880px] rounded-md border border-line bg-surface p-5">
      <div className="grid grid-cols-2 gap-4">
        <Field
          id="tr-from"
          label="Supplying lab"
          help="Changing the supplying lab reloads its items."
        >
          <Select
            id="tr-from"
            aria-describedby="tr-from-help"
            value={fromLabId}
            onChange={(e) => {
              const next = new URLSearchParams(params.toString());
              if (e.target.value) next.set('fromLab', e.target.value);
              else next.delete('fromLab');
              router.replace(`${pathname}?${next.toString()}`);
            }}
          >
            <option value="">Choose a lab</option>
            {labs.map((l) => (
              <option key={l.id} value={l.id} disabled={!canSupply(l) || l.id === toLabId}>
                {l.name}
                {!canSupply(l) ? ' (can’t send)' : ''}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          id="tr-to"
          label="Receiving lab"
          help="Only active labs with a Lab Associate can receive."
        >
          <Select
            id="tr-to"
            aria-describedby="tr-to-help"
            value={toLabId}
            onChange={(e) => setToLabId(e.target.value)}
          >
            <option value="">Choose a lab</option>
            {labs.map((l) => (
              <option key={l.id} value={l.id} disabled={!canSupply(l) || l.id === fromLabId}>
                {l.name}
                {!canSupply(l) ? ' (can’t receive)' : ''}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      {from ? (
        <>
          <p className="mb-2 text-sm text-ink-2">
            Only items that are In lab are shown. Items with students or reserved can&apos;t be
            moved.
          </p>
          {rows.length ? (
            <Table caption={`Items in ${from.name} that can be moved`}>
              <thead>
                <tr>
                  <Th>Item</Th>
                  <Th>Status</Th>
                  <Th align="right">Available</Th>
                  <Th align="right">Quantity to move</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <Tr key={r.allocationId}>
                    <Td>
                      {r.name}
                      {r.serialOrTag ? <Sub mono>{r.serialOrTag}</Sub> : null}
                    </Td>
                    <Td>
                      <StatusBadge status={r.status} />
                    </Td>
                    <Td align="right">{formatCount(r.quantity)}</Td>
                    <Td align="right" className="py-1.5">
                      <QuantityInput
                        aria-label={`Quantity of ${r.name} to move, up to ${r.quantity}`}
                        min={0}
                        max={r.quantity}
                        placeholder="0"
                        value={qty[r.allocationId] || ''}
                        onChange={(e) =>
                          setQty((q) => ({
                            ...q,
                            [r.allocationId]: Math.max(
                              0,
                              Math.min(r.quantity, Math.floor(Number(e.target.value) || 0)),
                            ),
                          }))
                        }
                      />
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <p className="rounded-md border border-line px-4 py-3 text-sm text-ink-2">
              {from.name} has no items that are In lab.
            </p>
          )}
        </>
      ) : (
        <p className="text-sm text-ink-2">Choose the supplying lab to see its items.</p>
      )}
      <div className="mt-4 flex items-center justify-end gap-3">
        <span className="text-sm text-ink-2">{units(total)} chosen</span>
        <Button
          variant="primary"
          disabled={!from || !to || !lines.length}
          onClick={() => setConfirm(true)}
        >
          Review transfer
        </Button>
      </div>
      <ConfirmDialog
        open={confirm}
        onClose={() => {
          setConfirm(false);
          cmd.reset();
        }}
        title="Start this transfer?"
        confirmLabel="Start transfer"
        pendingLabel="Starting…"
        pending={cmd.pending}
        error={cmd.error}
        onConfirm={async () => {
          if (!from || !to) return;
          const r = await cmd.run({
            fromLabId: from.id,
            toLabId: to.id,
            ...(requestId ? { transferRequestId: requestId } : {}),
            lines: lines.map((l) => ({
              allocationId: l.allocationId,
              expectedVersion: l.version,
              quantity: qty[l.allocationId] ?? 0,
            })),
          });
          if (r.ok) {
            setConfirm(false);
            setDone(true);
            router.refresh();
          }
        }}
      >
        <ChangeSummary
          rows={[
            [
              'Items',
              <span key="i">
                {lines.map((l) => (
                  <span key={l.allocationId} className="block">
                    {qty[l.allocationId]} × {l.name}
                  </span>
                ))}
              </span>,
            ],
            ['From → To', `${from?.name} → ${to?.name}`],
            [
              'Status',
              <Change
                key="s"
                from={<StatusBadge status="IN_LAB" />}
                to={<StatusBadge status="RESERVED_FOR_TRANSFER" />}
              />,
            ],
            ['Next step', `${from?.labAssociate?.name} (Lab Associate) packs and ships them`],
            ['Responsible', `Stays with ${from?.labAssociate?.name} until ${to?.name} accepts`],
          ]}
        />
      </ConfirmDialog>
    </div>
  );
}
