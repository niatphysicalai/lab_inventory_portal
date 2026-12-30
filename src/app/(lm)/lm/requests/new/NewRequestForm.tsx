'use client';

import { Plus, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { createTransferRequest } from '@/data-access/lm-client/movement';
import type { CatalogueEntryView } from '@/data-access/views-lm-movement';
import { formatCount } from '@/client/format';
import { useCommand } from '@/client/use-command';
import { BUTTON_BAR, CARD, FLUSH_TABLE } from '@/components/lm/parts';
import { PhoneRequiredModal } from '@/components/domain/PhoneRequiredModal';
import { cn } from '@/components/ui/cn';
import { Banner } from '@/components/ui/Banner';
import { Button, IconButton, LinkButton } from '@/components/ui/Button';
import { ChangeSummary } from '@/components/ui/ChangeSummary';
import { Combobox } from '@/components/ui/Combobox';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Field, QuantityInput, Textarea, TextInput } from '@/components/ui/Field';
import { Table, Td, Th, Tr } from '@/components/ui/Table';

const OTHER = '__other__';

interface Line {
  key: number;
  choice: string | null;
  text: string;
  quantity: number;
}

/** FR-10 request form: items from the catalogue (searchable) or described in words, quantities and a reason. */
export function NewRequestForm({
  labName,
  catalogue,
  initialPhone,
  initialEmail,
}: {
  labName: string;
  catalogue: CatalogueEntryView[];
  initialPhone: string | null;
  initialEmail: string | null;
}) {
  const router = useRouter();
  const [lines, setLines] = useState<Line[]>([{ key: 1, choice: null, text: '', quantity: 1 }]);
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [phone, setPhone] = useState<string | null>(initialPhone);
  const [phoneModalOpen, setPhoneModalOpen] = useState(false);
  const cmd = useCommand(createTransferRequest);
  const options = [
    ...catalogue.map((c, i) => ({
      value: String(i),
      label: c.name,
      ...(c.serialized ? { hint: 'Tracked by serial number' } : {}),
    })),
    { value: OTHER, label: 'Not in the list — describe it' },
  ];
  const update = (key: number, patch: Partial<Line>) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const resolved = lines.map((l) => {
    const entry = l.choice && l.choice !== OTHER ? catalogue[Number(l.choice)] : undefined;
    return {
      key: l.key,
      description: entry ? entry.name : l.text.trim(),
      itemId: entry?.itemId ?? undefined,
      quantity: l.quantity,
    };
  });

  const review = () => {
    if (resolved.some((l) => !l.description))
      return setProblem('Choose an item, or describe it, on every line.');
    if (resolved.some((l) => !Number.isInteger(l.quantity) || l.quantity < 1))
      return setProblem('Every line needs a quantity of 1 or more.');
    if (!reason.trim()) return setProblem('Write why you need these items.');
    setProblem(null);
    if (!phone) {
      setPhoneModalOpen(true);
      return;
    }
    setConfirm(true);
  };

  return (
    <div className="max-w-[960px]">
      <div className={cn(CARD, 'overflow-hidden')}>
        <Table caption="Items you are asking for" className={cn(FLUSH_TABLE, '[&_th]:border-t-0!')}>
          <thead>
            <tr>
              <Th className="w-[60%]">Item</Th>
              <Th align="right">Quantity</Th>
              <Th>
                <span className="sr-only">Remove</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => (
              <Tr key={l.key}>
                <Td className="py-3! align-top!">
                  <Combobox
                    ariaLabel={`Item on line ${i + 1}`}
                    searchable
                    searchPlaceholder="Search items"
                    placeholder="Choose an item…"
                    options={options}
                    value={l.choice}
                    onChange={(v) => update(l.key, { choice: v })}
                  />
                  {l.choice === OTHER ? (
                    <TextInput
                      aria-label={`Describe the item on line ${i + 1}`}
                      className="mt-2"
                      placeholder="What do you need?"
                      maxLength={200}
                      value={l.text}
                      onChange={(e) => update(l.key, { text: e.target.value })}
                    />
                  ) : null}
                </Td>
                <Td align="right" className="py-3! align-top!">
                  <QuantityInput
                    aria-label={`Quantity on line ${i + 1}`}
                    min={1}
                    value={l.quantity}
                    onChange={(e) =>
                      update(l.key, {
                        quantity: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                      })
                    }
                  />
                </Td>
                <Td className="py-3! text-right align-top!">
                  {lines.length > 1 ? (
                    <IconButton
                      icon={X}
                      label={`Remove line ${i + 1}`}
                      onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
                    />
                  ) : null}
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
        <div className="border-t border-line px-3 py-2.5">
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              setLines((ls) => [
                ...ls,
                {
                  key: Math.max(...ls.map((x) => x.key)) + 1,
                  choice: null,
                  text: '',
                  quantity: 1,
                },
              ])
            }
          >
            <Plus aria-hidden size={14} strokeWidth={1.5} /> Add another item
          </Button>
        </div>

        <div className="border-t border-line p-5 pb-1">
          <Field
            id="request-reason"
            label="Why you need these items"
            help={`${reason.length}/500. The Central Manager sees this.`}
          >
            <Textarea
              id="request-reason"
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </Field>
        </div>
      </div>

      {problem ? <Banner tone="warning" title={problem} className="mt-5" /> : null}

      <div className={BUTTON_BAR}>
        <LinkButton href="/lm/requests?tab=mine">Cancel</LinkButton>
        <Button variant="primary" onClick={review}>
          Review request
        </Button>
      </div>

      <ConfirmDialog
        open={confirm}
        onClose={() => {
          setConfirm(false);
          cmd.reset();
        }}
        title="Send this request to the Central Manager?"
        confirmLabel="Send request"
        pendingLabel="Sending…"
        pending={cmd.pending}
        error={cmd.error}
        onConfirm={async () => {
          const r = await cmd.run({
            lines: resolved.map(({ description, itemId, quantity }) => ({
              description,
              quantity,
              ...(itemId ? { itemId } : {}),
            })),
            reason: reason.trim(),
          });
          if (r.ok) {
            router.push('/lm/requests?tab=mine');
          } else if (r.error.fieldErrors?.some((fe) => fe.path === 'phone')) {
            setConfirm(false);
            setPhone(null);
            setPhoneModalOpen(true);
          }
        }}
      >
        <ChangeSummary
          rows={[
            [
              'Items',
              <span key="i" className="block">
                {resolved.map((l) => (
                  <span key={l.key} className="block">
                    {formatCount(l.quantity)} × {l.description}
                  </span>
                ))}
              </span>,
            ],
            ['For', labName],
            ['What happens', 'Nothing moves yet. The Central Manager decides.'],
          ]}
        />
      </ConfirmDialog>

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
