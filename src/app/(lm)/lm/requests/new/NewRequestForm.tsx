'use client';

import { Plus, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { createTransferRequest } from '@/data-access/lm-client/movement';
import type { CatalogueEntryView } from '@/data-access/views-lm-movement';
import { formatCount } from '@/client/format';
import { useCommand } from '@/client/use-command';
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
}: {
  labName: string;
  catalogue: CatalogueEntryView[];
}) {
  const router = useRouter();
  const [lines, setLines] = useState<Line[]>([{ key: 1, choice: null, text: '', quantity: 1 }]);
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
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
    setConfirm(true);
  };

  return (
    <div className="max-w-[860px]">
      <Table caption="Items you are asking for">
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
              <Td className="py-1.5 align-top">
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
                    className="mt-1.5"
                    placeholder="What do you need?"
                    maxLength={200}
                    value={l.text}
                    onChange={(e) => update(l.key, { text: e.target.value })}
                  />
                ) : null}
              </Td>
              <Td align="right" className="py-1.5 align-top">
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
              <Td className="py-1.5 text-right align-top">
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
      <div className="mt-2 mb-5">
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

      <div className="max-w-[640px]">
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

      {problem ? <Banner tone="warning" title={problem} className="mb-3 max-w-[640px]" /> : null}

      <div className="sticky bottom-0 mt-4 flex justify-end gap-2 border-t border-line bg-canvas py-3">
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
          if (r.ok) router.push('/lm/requests?tab=mine');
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
    </div>
  );
}
