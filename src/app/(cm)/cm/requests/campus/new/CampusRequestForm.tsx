'use client';

import { Boxes, Building2, MessageSquareText } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { createCentralRequest } from '@/data-access/client';
import type { InLabStockGroupView } from '@/data-access/views-lm-movement';
import { formatCount, units } from '@/client/format';
import { useCommand } from '@/client/use-command';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { PhoneRequiredModal } from '@/components/domain/PhoneRequiredModal';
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
  initialPhone,
  initialEmail,
}: {
  labs: CampusOption[];
  lab: { id: string; name: string; labManager: string | null } | null;
  stock: InLabStockGroupView[];
  initialPhone: string | null;
  initialEmail: string | null;
}) {
  const router = useRouter();
  /** Bulk groups: quantity by group key. Serialized groups: chosen item ids. */
  const [qty, setQty] = useState<Record<string, number>>({});
  const [units_, setUnits] = useState<Record<string, boolean>>({});
  const [reason, setReason] = useState('');
  const [instructions, setInstructions] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [phone, setPhone] = useState<string | null>(initialPhone);
  const [phoneModalOpen, setPhoneModalOpen] = useState(false);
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
    if (!phone) {
      setPhoneModalOpen(true);
      return;
    }
    setConfirm(true);
  };

  return (
    <div className="max-w-[1180px]">
      <section
        aria-labelledby="campus-step"
        className="mb-6 rounded-lg border border-line bg-surface p-6 shadow-card"
      >
        <div className="mb-4 flex items-center gap-3">
          <span
            aria-hidden
            className="grid size-11 shrink-0 place-items-center rounded-2xl bg-sky-soft text-ink"
          >
            <Building2 size={20} strokeWidth={1.75} />
          </span>
          <h2 id="campus-step" className="text-xl font-semibold tracking-[-0.025em]">
            1. Campus
          </h2>
        </div>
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
        <p className="mt-2.5 text-sm text-ink-3">
          Only active campuses with a Lab Manager can be asked. The Lab Manager prepares and ships
          the items.
        </p>
      </section>

      {lab ? (
        <>
          <section
            aria-labelledby="items-step"
            className="mb-6 rounded-lg border border-line bg-surface p-6 shadow-card"
          >
            <div className="mb-4 flex items-start gap-3">
              <span
                aria-hidden
                className="grid size-11 shrink-0 place-items-center rounded-2xl bg-sage text-ink"
              >
                <Boxes size={20} strokeWidth={1.75} />
              </span>
              <div className="min-w-0">
                <h2
                  id="items-step"
                  className="text-xl font-semibold tracking-[-0.025em] break-words"
                >
                  2. Items from {lab.name}
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-ink-2">
                  Stock that is <StatusBadge status="IN_LAB" /> at {lab.name} now. Items with
                  students or reserved for a student or a transfer are not shown and can&apos;t be
                  asked for.
                </p>
              </div>
            </div>
            {stock.length ? (
              <Table
                caption={`In lab stock at ${lab.name}`}
                className="rounded-2xl! border-0! shadow-none!"
              >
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
                      <Td className="py-3.5! font-medium">
                        {g.name}
                        {g.serialized ? <Sub>Choose the units by serial or tag number</Sub> : null}
                      </Td>
                      <Td align="right" className="text-base font-semibold">
                        {formatCount(g.available)}
                      </Td>
                      <Td align="right" className="py-2!">
                        {g.serialized ? (
                          <span className="flex flex-wrap justify-end gap-1.5">
                            {g.lines.map((l) => (
                              <label
                                key={l.allocationId}
                                className="flex h-8 cursor-pointer items-center gap-2 rounded-full border border-line bg-[#f4f5f1] px-3 font-mono text-xs transition-colors duration-150 hover:border-ink/40 has-checked:border-ink has-checked:bg-apricot"
                              >
                                {l.serialOrTag}
                                <input
                                  type="checkbox"
                                  className="cursor-pointer accent-ink"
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
            <section
              aria-labelledby="reason-step"
              className="mb-6 rounded-lg border border-line bg-surface p-6 shadow-card"
            >
              <div className="mb-5 flex items-center gap-3">
                <span
                  aria-hidden
                  className="grid size-11 shrink-0 place-items-center rounded-2xl bg-apricot text-ink"
                >
                  <MessageSquareText size={20} strokeWidth={1.75} />
                </span>
                <h2 id="reason-step" className="text-xl font-semibold tracking-[-0.025em]">
                  3. Reason
                </h2>
              </div>
              <div className="grid min-w-0 gap-x-5 lg:grid-cols-2">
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
              </div>
            </section>
          ) : null}

          {problem ? <Banner tone="warning" title={problem} className="mb-4" /> : null}

          <div className="sticky bottom-4 mt-4 ml-auto flex w-fit justify-end gap-2 rounded-full border border-line bg-surface p-2 shadow-rail">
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
              if (r.ok) {
                router.push(`/cm/requests/campus/${r.data.id}`);
              } else if (r.error.fieldErrors?.some((fe) => fe.path === 'phone')) {
                setConfirm(false);
                setPhone(null);
                setPhoneModalOpen(true);
              }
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

      <PhoneRequiredModal
        open={phoneModalOpen}
        onClose={() => setPhoneModalOpen(false)}
        initialEmail={initialEmail}
        continueLabel="Save & review request"
        onSaved={(savedPhone) => {
          setPhone(savedPhone);
          setPhoneModalOpen(false);
          setConfirm(true);
        }}
      />
    </div>
  );
}
