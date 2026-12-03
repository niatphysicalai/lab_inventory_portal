'use client';

import { Boxes } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { createCentralRequest } from '@/data-access/client';
import type { InLabStockGroupView } from '@/data-access/views-lm-movement';
import { formatCount, units } from '@/client/format';
import { useCommand } from '@/client/use-command';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { Banner } from '@/components/ui/Banner';
import { Button, LinkButton } from '@/components/ui/Button';
import { ChangeSummary } from '@/components/ui/ChangeSummary';
import { Combobox } from '@/components/ui/Combobox';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { Field, QuantityInput, Textarea } from '@/components/ui/Field';
import { Sub, Table, Td, Th, Tr } from '@/components/ui/Table';

interface CampusOption {
  id: string;
  name: string;
  collegeName: string;
  labManager: string | null;
}

const MAX_TEXT = 500;

/**
 * Ask a campus for items (D-030). Step 1 chooses the campus (its In lab stock loads with the page); step 2 the
 * quantities; step 3 the reason and optional instructions; one confirmation shows what will (and won't) change.
 */
export function CampusRequestForm({
  labs,
  lab,
  stock,
}: {
  labs: CampusOption[];
  lab: { id: string; name: string; labManager: string | null } | null;
  stock: InLabStockGroupView[];
}) {
  const router = useRouter();
  /** Bulk groups: quantity by group key. Serialized groups: chosen item ids. */
  const [qty, setQty] = useState<Record<string, number>>({});
  const [units_, setUnits] = useState<Record<string, boolean>>({});
  const [reason, setReason] = useState('');
  const [instructions, setInstructions] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const cmd = useCommand(createCentralRequest);

  const lines: { itemId: string; quantity: number; label: string }[] = [];
  for (const g of stock) {
    if (g.serialized) {
      for (const l of g.lines)
        if (units_[l.itemId])
          lines.push({ itemId: l.itemId, quantity: 1, label: `${g.name} (${l.serialOrTag})` });
    } else {
      const q = qty[g.key] ?? 0;
      if (q > 0) lines.push({ itemId: g.lines[0]!.itemId, quantity: q, label: g.name });
    }
  }
  const totalUnits = lines.reduce((n, l) => n + l.quantity, 0);

  const review = () => {
    if (!lines.length) return setProblem('Choose at least one item and how many you need.');
    if (!reason.trim()) return setProblem('Write why the Central Store needs these items.');
    setProblem(null);
    setConfirm(true);
  };

  return (
    <div className="max-w-[960px]">
      <section aria-labelledby="campus-step" className="mb-6">
        <h2 id="campus-step" className="mb-2 text-lg font-semibold">
          1. Campus
        </h2>
        <div className="max-w-[420px]">
          <Combobox
            ariaLabel="Campus"
            searchable
            searchPlaceholder="Search campuses"
            placeholder="Choose a campus…"
            value={lab?.id ?? null}
            options={labs.map((l) => ({
              value: l.id,
              label: l.name,
              hint: l.labManager ? `Lab Manager: ${l.labManager}` : 'No Lab Manager assigned',
              disabled: !l.labManager,
            }))}
            onChange={(id) => router.push(`/cm/requests/campus/new?lab=${id}`)}
          />
        </div>
        <p className="mt-1.5 text-sm text-ink-3">
          Only active campuses with a Lab Manager can be asked. The Lab Manager prepares and ships
          the items.
        </p>
      </section>

      {lab ? (
        <>
          <section aria-labelledby="items-step" className="mb-6">
            <h2 id="items-step" className="mb-1 text-lg font-semibold">
              2. Items from {lab.name}
            </h2>
            <p className="mb-2 text-sm text-ink-2">
              Stock that is <StatusBadge status="IN_LAB" /> at {lab.name} now. Items with students
              or reserved for a student or a transfer are not shown and can&apos;t be asked for.
            </p>
            {stock.length ? (
              <Table caption={`In lab stock at ${lab.name}`}>
                <thead>
                  <tr>
                    <Th>Item</Th>
                    <Th align="right">In lab</Th>
                    <Th align="right">Ask for</Th>
                  </tr>
                </thead>
                <tbody>
                  {stock.map((g) => (
                    <Tr key={g.key}>
                      <Td className="align-top">
                        {g.name}
                        {g.serialized ? <Sub>Choose the units by serial or tag number</Sub> : null}
                      </Td>
                      <Td align="right" className="align-top">
                        {formatCount(g.available)}
                      </Td>
                      <Td align="right" className="py-1.5 align-top">
                        {g.serialized ? (
                          <span className="flex flex-col items-end gap-1">
                            {g.lines.map((l) => (
                              <label
                                key={l.allocationId}
                                className="flex items-center gap-2 font-mono text-xs"
                              >
                                {l.serialOrTag}
                                <input
                                  type="checkbox"
                                  checked={!!units_[l.itemId]}
                                  onChange={(e) =>
                                    setUnits((s) => ({ ...s, [l.itemId]: e.target.checked }))
                                  }
                                />
                              </label>
                            ))}
                          </span>
                        ) : (
                          <QuantityInput
                            aria-label={`How many ${g.name} to ask for, ${g.available} in lab`}
                            min={0}
                            max={g.available}
                            value={qty[g.key] ?? 0}
                            onChange={(e) =>
                              setQty((s) => ({
                                ...s,
                                [g.key]: Math.max(
                                  0,
                                  Math.min(g.available, Math.floor(Number(e.target.value) || 0)),
                                ),
                              }))
                            }
                          />
                        )}
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            ) : (
              <EmptyState icon={Boxes} title={`${lab.name} has nothing In lab right now`}>
                Choose another campus.
              </EmptyState>
            )}
          </section>

          {stock.length ? (
            <section aria-labelledby="reason-step" className="mb-4 max-w-[640px]">
              <h2 id="reason-step" className="mb-2 text-lg font-semibold">
                3. Reason
              </h2>
              <Field
                id="cr-reason"
                label="Why the Central Store needs these items"
                help={`${reason.length}/${MAX_TEXT}. The Lab Manager sees this.`}
              >
                <Textarea
                  id="cr-reason"
                  maxLength={MAX_TEXT}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </Field>
              <Field
                id="cr-instructions"
                label="Instructions for the Lab Manager"
                optional
                help="For example, how to pack the items."
              >
                <Textarea
                  id="cr-instructions"
                  maxLength={MAX_TEXT}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                />
              </Field>
            </section>
          ) : null}

          {problem ? (
            <Banner tone="warning" title={problem} className="mb-3 max-w-[640px]" />
          ) : null}

          <div className="sticky bottom-0 mt-4 flex justify-end gap-2 border-t border-line bg-canvas py-3">
            <LinkButton href="/cm/requests?tab=campus">Cancel</LinkButton>
            <Button variant="primary" onClick={review} disabled={!stock.length}>
              Review request{totalUnits ? ` (${units(totalUnits)})` : ''}
            </Button>
          </div>

          <ConfirmDialog
            open={confirm}
            onClose={() => {
              setConfirm(false);
              cmd.reset();
            }}
            title={`Ask ${lab.name} for these items?`}
            confirmLabel="Send request"
            pendingLabel="Sending…"
            pending={cmd.pending}
            error={cmd.error}
            onConfirm={async () => {
              const r = await cmd.run({
                labId: lab.id,
                lines: lines.map(({ itemId, quantity }) => ({ itemId, quantity })),
                reason: reason.trim(),
                ...(instructions.trim() ? { instructions: instructions.trim() } : {}),
              });
              if (r.ok) router.push(`/cm/requests/campus/${r.data.id}`);
            }}
          >
            <ChangeSummary
              rows={[
                ['Campus', lab.name],
                [
                  'Items',
                  <span key="i" className="block">
                    {lines.map((l) => (
                      <span key={l.itemId} className="block">
                        {formatCount(l.quantity)} × {l.label}
                      </span>
                    ))}
                  </span>,
                ],
                ['Prepared by', lab.labManager ?? 'the Lab Manager'],
                ['Item status', 'Nothing changes now. Items stay In lab until they are prepared.'],
              ]}
            />
          </ConfirmDialog>
        </>
      ) : null}
    </div>
  );
}
