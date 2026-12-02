'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import type { StockRow } from '@/contracts';
import { createShipment } from '@/data-access/client';
import type { LabOption } from '@/data-access/views';
import { formatCount, units } from '@/client/format';
import { useCommand } from '@/client/use-command';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { Button, LinkButton } from '@/components/ui/Button';
import { Change, ChangeSummary } from '@/components/ui/ChangeSummary';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Field, QuantityInput, Select } from '@/components/ui/Field';
import { controlClass } from '@/components/ui/Field';
import { Stepper } from '@/components/ui/Stepper';
import { Sub, Table, Td, Th, Tr } from '@/components/ui/Table';

/** S-06 Send to lab (FR-08): Items → Lab → Review. The CM stays responsible until the Lab Associate accepts. */
export function SendWizard({
  rows,
  labs,
  preselected,
}: {
  rows: StockRow[];
  labs: LabOption[];
  preselected: string[];
}) {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [qty, setQty] = useState<Record<string, number>>(() =>
    Object.fromEntries(
      rows
        .filter((r) => preselected.includes(r.allocationId))
        .map((r) => [r.allocationId, r.quantity]),
    ),
  );
  const [labId, setLabId] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [sent, setSent] = useState<{ lab: LabOption; units: number } | null>(null);
  const [filter, setFilter] = useState('');
  const visible = rows.filter(
    (r) =>
      !filter.trim() ||
      `${r.name} ${r.serialOrTag ?? ''}`.toLowerCase().includes(filter.trim().toLowerCase()),
  );
  const cmd = useCommand(createShipment);
  const lines = useMemo(() => rows.filter((r) => (qty[r.allocationId] ?? 0) > 0), [rows, qty]);
  const total = lines.reduce((s, r) => s + (qty[r.allocationId] ?? 0), 0);
  const lab = labs.find((l) => l.id === labId);
  const canReceive = (l: LabOption) => l.lifecycle === 'ACTIVE' && !!l.labAssociate;

  if (sent) {
    return (
      <div
        tabIndex={-1}
        ref={(el) => el?.focus()}
        className="max-w-[640px] rounded-md border border-line bg-surface p-5 focus:outline-none"
      >
        <h2 className="text-lg font-semibold text-success-fg">Sent to {sent.lab.name}</h2>
        <p className="mt-1 mb-4 text-ink-2">
          {units(sent.units)} are In transit. {sent.lab.labAssociate?.name} will see them under
          Incoming. You stay responsible until they are accepted.
        </p>
        <div className="flex gap-2">
          <LinkButton variant="primary" href="/cm/send?tab=open">
            View open shipments
          </LinkButton>
          <Button
            onClick={() => {
              setSent(null);
              setQty({});
              setLabId('');
              setStep(1);
              router.replace('/cm/send');
            }}
          >
            Send more
          </Button>
        </div>
      </div>
    );
  }

  return (
    <>
      <Stepper steps={['Items', 'Lab', 'Review']} current={step} />
      <div className="grid grid-cols-[1fr_300px] items-start gap-6">
        <div>
          {step === 1 ? (
            <>
              <div className="mb-3 flex items-center gap-3">
                <input
                  type="search"
                  aria-label="Search items at the central store"
                  placeholder="Search name or serial number"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  className={`${controlClass} w-[280px]`}
                />
                <span aria-live="polite" className="text-sm text-ink-2">
                  {formatCount(visible.length)} of {formatCount(rows.length)} shown · chosen
                  quantities are kept while you search
                </span>
              </div>
              {visible.length ? (
                <Table caption="Items at the central store">
                  <thead>
                    <tr>
                      <Th>Item</Th>
                      <Th align="right">Available</Th>
                      <Th align="right">Quantity to send</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((r) => {
                      const value = qty[r.allocationId] ?? 0;
                      return (
                        <Tr key={r.allocationId}>
                          <Td>
                            {r.name}
                            {r.serialOrTag ? <Sub mono>{r.serialOrTag}</Sub> : null}
                          </Td>
                          <Td align="right">{formatCount(r.quantity)}</Td>
                          <Td align="right" className="py-1.5">
                            <QuantityInput
                              aria-label={`Quantity of ${r.name} to send, up to ${r.quantity}`}
                              min={0}
                              max={r.quantity}
                              value={value || ''}
                              placeholder="0"
                              onChange={(e) => {
                                const n = Math.max(
                                  0,
                                  Math.min(r.quantity, Math.floor(Number(e.target.value) || 0)),
                                );
                                setQty((q) => ({ ...q, [r.allocationId]: n }));
                              }}
                            />
                          </Td>
                        </Tr>
                      );
                    })}
                  </tbody>
                </Table>
              ) : (
                <p className="rounded-md border border-line bg-surface px-4 py-3 text-sm text-ink-2">
                  No items at the central store match. Upload stock first.
                </p>
              )}
              <div className="mt-4 flex justify-end">
                <Button variant="primary" disabled={!lines.length} onClick={() => setStep(2)}>
                  Continue
                </Button>
              </div>
            </>
          ) : step === 2 ? (
            <div className="rounded-md border border-line bg-surface p-5">
              <Field
                id="send-lab"
                label="Lab"
                help="Labs that are closing, deactivated or have no Lab Associate can’t receive stock."
              >
                <Select
                  id="send-lab"
                  aria-describedby="send-lab-help"
                  value={labId}
                  onChange={(e) => setLabId(e.target.value)}
                >
                  <option value="">Choose a lab</option>
                  {labs.map((l) => (
                    <option key={l.id} value={l.id} disabled={!canReceive(l)}>
                      {l.name} · {l.labAssociate?.name ?? 'no Lab Associate'}
                      {canReceive(l)
                        ? ''
                        : l.lifecycle === 'ACTIVE'
                          ? ' (can’t receive)'
                          : ` (${l.lifecycle === 'CLOSING' ? 'closing' : 'deactivated'})`}
                    </option>
                  ))}
                </Select>
              </Field>
              <div className="flex justify-between">
                <Button onClick={() => setStep(1)}>Back</Button>
                <Button variant="primary" disabled={!lab} onClick={() => setStep(3)}>
                  Continue
                </Button>
              </div>
            </div>
          ) : (
            <div className="rounded-md border border-line bg-surface p-5">
              <h2 className="text-lg font-semibold">Review shipment</h2>
              <ChangeSummary
                rows={[
                  [
                    'Items',
                    <span key="i">
                      {lines.map((r) => (
                        <span key={r.allocationId} className="block">
                          {qty[r.allocationId]} × {r.name}
                          {r.serialOrTag ? ` (${r.serialOrTag})` : ''}
                        </span>
                      ))}
                    </span>,
                  ],
                  ['To', lab?.name ?? ''],
                  [
                    'Status',
                    <Change
                      key="s"
                      from={<StatusBadge status="WITH_CENTRAL_MANAGER" />}
                      to={<StatusBadge status="IN_TRANSIT" />}
                    />,
                  ],
                  [
                    'Responsible',
                    `Stays with you until ${lab?.labAssociate?.name ?? 'the Lab Associate'} (Lab Associate) accepts`,
                  ],
                ]}
              />
              <div className="mt-4 flex justify-between">
                <Button onClick={() => setStep(2)}>Back</Button>
                <Button variant="primary" onClick={() => setConfirm(true)}>
                  Send {units(total)}
                </Button>
              </div>
            </div>
          )}
        </div>
        <aside
          aria-label="Shipment summary"
          className="sticky top-[72px] rounded-md border border-line bg-surface p-4 text-sm"
        >
          <h2 className="mb-2 font-semibold">Shipment</h2>
          <dl className="grid grid-cols-[1fr_auto] gap-y-1.5">
            <dt className="text-ink-2">Lines</dt>
            <dd className="tabular text-right">{lines.length}</dd>
            <dt className="text-ink-2">Units</dt>
            <dd className="tabular text-right">{formatCount(total)}</dd>
            <dt className="text-ink-2">To</dt>
            <dd className="text-right">{lab?.name ?? '—'}</dd>
          </dl>
          {step === 1 ? (
            // The panel stays in view: continue without scrolling past the whole list (audit M3).
            <Button
              variant="primary"
              className="mt-3 w-full"
              disabled={!lines.length}
              onClick={() => setStep(2)}
            >
              Continue
            </Button>
          ) : null}
        </aside>
      </div>
      <ConfirmDialog
        open={confirm}
        onClose={() => {
          setConfirm(false);
          cmd.reset();
        }}
        title={`Send ${units(total)} to ${lab?.name}?`}
        confirmLabel="Send"
        pendingLabel="Sending…"
        pending={cmd.pending}
        error={cmd.error}
        onConfirm={async () => {
          if (!lab) return;
          const r = await cmd.run({
            toLabId: lab.id,
            lines: lines.map((l) => ({
              allocationId: l.allocationId,
              expectedVersion: l.version,
              quantity: qty[l.allocationId] ?? 0,
            })),
          });
          if (r.ok) {
            setConfirm(false);
            setSent({ lab, units: total });
            router.refresh();
          }
        }}
      >
        <p>
          The items become In transit. {lab?.labAssociate?.name} is alerted and accepts or flags
          each item.
        </p>
      </ConfirmDialog>
    </>
  );
}
