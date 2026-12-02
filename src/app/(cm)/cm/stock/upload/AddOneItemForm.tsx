'use client';

import Link from 'next/link';
import { useState } from 'react';
import { createItem } from '@/data-access/client';
import { parseRupees } from '@/client/format';
import { useCommand } from '@/client/use-command';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { Button } from '@/components/ui/Button';
import { Change, ChangeSummary } from '@/components/ui/ChangeSummary';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Field, Select, TextInput, describedBy } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toast';
import { focusFirstInvalid } from '@/components/ui/FieldError';

/** Add one item (FR-06). Same rules as a spreadsheet row; destination is kept for "Add another". */
export function AddOneItemForm({ labs }: { labs: { id: string; name: string }[] }) {
  const toast = useToast();
  const [v, setV] = useState({ name: '', quantity: '', cost: '', serial: '', destination: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState(false);
  const [lastAdded, setLastAdded] = useState<{ id: string; name: string } | null>(null);
  const cmd = useCommand(createItem);
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) =>
    setV((s) => ({ ...s, [k]: e.target.value }));
  const quantity = Number(v.quantity);
  const paise = parseRupees(v.cost);
  const destName = labs.find((l) => l.id === v.destination)?.name;
  const err = (k: string) => errors[k] ?? cmd.fieldError(k);

  const review = () => {
    const e: Record<string, string> = {};
    if (!v.name.trim()) e.name = 'Enter the item name.';
    if (!Number.isInteger(quantity) || quantity < 1)
      e.quantity = 'Enter a whole number of 1 or more.';
    if (paise === null) e.unitCostPaise = 'Enter an amount in rupees, for example 450 or 450.50.';
    setErrors(e);
    if (!Object.keys(e).length) setConfirm(true);
    else focusFirstInvalid();
  };

  return (
    <div className="max-w-[640px] rounded-md border border-line bg-surface p-5">
      {lastAdded ? (
        <p
          role="status"
          className="mb-4 rounded-sm border border-success-line bg-success-bg px-3 py-2 text-sm"
        >
          Added{' '}
          <Link className="font-medium text-accent underline" href={`/cm/items/${lastAdded.id}`}>
            {lastAdded.name}
          </Link>
          . Add another below.
        </p>
      ) : null}
      <Field id="one-name" label="Name" error={err('name')}>
        <TextInput
          {...describedBy('one-name', err('name'))}
          value={v.name}
          onChange={set('name')}
        />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field id="one-qty" label="Quantity" error={err('quantity')}>
          <TextInput
            {...describedBy('one-qty', err('quantity'))}
            inputMode="numeric"
            value={v.quantity}
            onChange={set('quantity')}
          />
        </Field>
        <Field
          id="one-cost"
          label="Unit cost (₹)"
          error={err('unitCostPaise')}
          help="Items above ₹5,000 need a photo when audited."
        >
          <TextInput
            {...describedBy('one-cost', err('unitCostPaise'), true)}
            inputMode="decimal"
            value={v.cost}
            onChange={set('cost')}
          />
        </Field>
      </div>
      <Field
        id="one-serial"
        label="Serial or tag number"
        optional
        error={err('serialOrTag')}
        help="Must be unique."
      >
        <TextInput
          {...describedBy('one-serial', err('serialOrTag'), true)}
          className="font-mono"
          value={v.serial}
          onChange={set('serial')}
        />
      </Field>
      <Field
        id="one-dest"
        label="Destination"
        optional
        error={err('destinationLabId')}
        help="Choosing a lab sends the item straight to it as a shipment."
      >
        <Select
          {...describedBy('one-dest', err('destinationLabId'), true)}
          value={v.destination}
          onChange={set('destination')}
        >
          <option value="">Keep at the central store</option>
          {labs.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </Select>
      </Field>
      <Button variant="primary" onClick={review}>
        Add item
      </Button>
      <ConfirmDialog
        open={confirm}
        size="sm"
        onClose={() => {
          setConfirm(false);
          cmd.reset();
        }}
        title="Add this item?"
        confirmLabel="Add item"
        pendingLabel="Adding…"
        pending={cmd.pending}
        error={cmd.error}
        onConfirm={async () => {
          const r = await cmd.run({
            name: v.name.trim(),
            quantity,
            unitCostPaise: paise ?? 0,
            ...(v.serial.trim() ? { serialOrTag: v.serial.trim() } : {}),
            ...(v.destination ? { destinationLabId: v.destination } : {}),
          });
          if (r.ok) {
            setConfirm(false);
            setLastAdded({ id: r.data.id, name: r.data.name });
            setV((s) => ({
              name: '',
              quantity: '',
              cost: '',
              serial: '',
              destination: s.destination,
            }));
            toast('Item added.');
          } else if (r.error.fieldErrors?.length) {
            setConfirm(false);
          }
        }}
      >
        <ChangeSummary
          rows={[
            ['Item', `${v.quantity} × ${v.name.trim()}`],
            [
              'Status',
              destName ? (
                <Change
                  key="s"
                  from={<StatusBadge status="WITH_CENTRAL_MANAGER" />}
                  to={<StatusBadge status="IN_TRANSIT" />}
                />
              ) : (
                <StatusBadge status="WITH_CENTRAL_MANAGER" />
              ),
            ],
            ['Responsible', destName ? `You, until ${destName} accepts it` : 'You'],
          ]}
        />
      </ConfirmDialog>
    </div>
  );
}
