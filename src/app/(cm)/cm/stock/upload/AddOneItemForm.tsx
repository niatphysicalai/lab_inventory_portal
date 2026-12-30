'use client';

import catalogue from '@/contracts/component-images.json';
import { Camera, CircleCheck, Info, Plus, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { createItem } from '@/data-access/client';
import { formatCount, formatMoney, parseRupees } from '@/client/format';
import { useCommand } from '@/client/use-command';
import { displayRole } from '@/components/copy/labels';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { Button } from '@/components/ui/Button';
import { Change, ChangeSummary } from '@/components/ui/ChangeSummary';
import { Combobox, type ComboboxOption } from '@/components/ui/Combobox';
import { CommandErrorBanner } from '@/components/ui/CommandErrorBanner';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Field, TextInput, describedBy } from '@/components/ui/Field';
import { focusFirstInvalid } from '@/components/ui/FieldError';
import { useToast } from '@/components/ui/Toast';

const LAB_MANAGER_LABEL = displayRole('LAB_ASSOCIATE');

export interface AddOneLabOption {
  id: string;
  name: string;
  collegeName?: string;
}

/** Add one item (FR-06). Same rules as a spreadsheet row; destination is kept for "Add another". */
export function AddOneItemForm({ labs }: { labs: AddOneLabOption[] }) {
  const toast = useToast();
  const [v, setV] = useState({
    name: '',
    quantity: '',
    cost: '',
    serial: '',
    category: '',
    image: '',
    destination: '',
  });
  const [isConsumable, setIsConsumable] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState(false);
  const [lastAdded, setLastAdded] = useState<{ id: string; name: string } | null>(null);
  const cmd = useCommand(createItem);

  const destinationOptions = useMemo<ComboboxOption[]>(
    () => [
      {
        value: '',
        label: 'Keep at the central store',
        hint: 'Item stays With Central Manager until sent to a lab',
      },
      ...labs.map((l) => ({
        value: l.id,
        label: l.name,
        ...(l.collegeName ? { hint: l.collegeName } : {}),
      })),
    ],
    [labs],
  );

  const clearError = (fieldKey: string) => {
    setErrors((prev) => {
      if (!prev[fieldKey]) return prev;
      const next = { ...prev };
      delete next[fieldKey];
      return next;
    });
  };

  const set = (k: keyof typeof v, errorKey: string) => (e: { target: { value: string } }) => {
    setV((s) => ({ ...s, [k]: e.target.value }));
    clearError(errorKey);
  };

  const quantity = Number(v.quantity);
  const paise = parseRupees(v.cost);
  const destName = labs.find((l) => l.id === v.destination)?.name;
  const err = (k: string) => errors[k] ?? cmd.fieldError(k);
  const hasAnyValue = Boolean(
    v.name.trim() ||
    v.quantity.trim() ||
    v.cost.trim() ||
    v.image ||
    v.category.trim() ||
    v.serial.trim() ||
    v.destination,
  );
  const validLineTotalPaise =
    Number.isInteger(quantity) && quantity >= 1 && paise !== null ? paise * quantity : null;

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

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    review();
  };

  const clearForm = () => {
    setV({
      name: '',
      quantity: '',
      cost: '',
      serial: '',
      category: '',
      image: '',
      destination: '',
    });
    setErrors({});
    cmd.reset();
  };

  return (
    <div className="grid min-w-0 grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_360px]">
      <form
        noValidate
        onSubmit={onSubmit}
        className="min-w-0 rounded-lg border border-line bg-surface p-6 shadow-card"
      >
        <div className="mb-6 flex min-w-0 flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold tracking-[-0.03em] text-ink">Item details</h2>
            <p className="mt-1 text-sm text-ink-2">
              Enter a single stock item using the same validation rules as a CSV row.
            </p>
          </div>
          <span className="shrink-0 rounded-full bg-neutral-bg px-3 py-1 text-xs text-ink-2">
            Fields marked <span className="font-semibold text-danger-fg">*</span> are required
          </span>
        </div>

        {lastAdded ? (
          <div
            role="status"
            className="mb-6 flex items-start gap-3 rounded-2xl bg-success-bg px-4 py-3 text-sm text-ink"
          >
            <CircleCheck
              aria-hidden
              size={17}
              strokeWidth={1.75}
              className="mt-0.5 shrink-0 text-success-fg"
            />
            <p className="min-w-0 flex-1 break-words">
              Added{' '}
              <Link
                className="cursor-pointer font-semibold text-accent underline underline-offset-2 transition-colors duration-150 hover:text-accent-hover"
                href={`/cm/items/${lastAdded.id}`}
              >
                {lastAdded.name}
              </Link>
              . Destination has been kept so you can add another item right away.
            </p>
          </div>
        ) : null}

        {!confirm && cmd.error && !cmd.error.fieldErrors?.length ? (
          <CommandErrorBanner error={cmd.error} className="mb-4" />
        ) : null}

        <div className="grid min-w-0 grid-cols-1 gap-x-5 gap-y-1 sm:grid-cols-2">
          <Field
            id="one-name"
            className="sm:col-span-2"
            label={
              <>
                Name{' '}
                <span aria-hidden className="text-danger-fg">
                  *
                </span>
              </>
            }
            error={err('name')}
          >
            <TextInput
              {...describedBy('one-name', err('name'))}
              required
              placeholder="e.g., Arduino Uno R3 kit"
              value={v.name}
              onChange={set('name', 'name')}
            />
          </Field>

          <Field
            id="one-qty"
            label={
              <>
                Quantity{' '}
                <span aria-hidden className="text-danger-fg">
                  *
                </span>
              </>
            }
            error={err('quantity')}
            help="Whole number of 1 or more units."
          >
            <TextInput
              {...describedBy('one-qty', err('quantity'), true)}
              required
              inputMode="numeric"
              placeholder="e.g., 5"
              className="tabular"
              value={v.quantity}
              onChange={set('quantity', 'quantity')}
            />
          </Field>

          <Field
            id="one-cost"
            label={
              <>
                Unit cost (₹){' '}
                <span aria-hidden className="text-danger-fg">
                  *
                </span>
              </>
            }
            error={err('unitCostPaise')}
            help="Items above ₹5,000 require a photo when audited."
          >
            <TextInput
              {...describedBy('one-cost', err('unitCostPaise'), true)}
              required
              inputMode="decimal"
              placeholder="e.g., 450 or 450.50"
              className="tabular"
              value={v.cost}
              onChange={set('cost', 'unitCostPaise')}
            />
          </Field>

          <Field
            id="one-serial"
            label="Serial or tag number"
            optional
            error={err('serialOrTag')}
            help="Must be unique across inventory."
          >
            <TextInput
              {...describedBy('one-serial', err('serialOrTag'), true)}
              placeholder="e.g., NW-BOT-042"
              className="font-mono"
              value={v.serial}
              onChange={set('serial', 'serialOrTag')}
            />
          </Field>

          <Field id="one-category" label="Category" optional>
            <TextInput
              id="one-category"
              placeholder="e.g. Sensors"
              value={v.category}
              onChange={set('category', 'category')}
            />
          </Field>
          <Field id="one-image" label="Component image" optional>
            <Combobox
              id="one-image"
              value={v.image}
              onChange={(image) => setV((prev) => ({ ...prev, image }))}
              searchable
              options={[
                { value: '', label: 'No image' },
                ...catalogue.map((i) => ({ value: i.name, label: i.name, hint: i.category })),
              ]}
            />
          </Field>
          <Field
            id="one-dest"
            label="Destination"
            optional
            error={err('destinationLabId')}
            help={`Choosing a lab sends the item straight to it as a shipment. Only active labs with an assigned ${LAB_MANAGER_LABEL} are listed.`}
          >
            <Combobox
              id="one-dest"
              aria-describedby={
                describedBy('one-dest', err('destinationLabId'), true)['aria-describedby']
              }
              invalid={Boolean(err('destinationLabId'))}
              options={destinationOptions}
              value={v.destination}
              onChange={(next) => {
                setV((s) => ({ ...s, destination: next }));
                clearError('destinationLabId');
              }}
              searchable={labs.length > 0}
              searchPlaceholder="Search active labs…"
              placeholder="Keep at the central store"
            />
          </Field>
        </div>

        <label className="mt-2 flex cursor-pointer items-start gap-3 rounded-2xl bg-[#f4f5f1] px-5 py-4 text-sm transition-colors duration-150 hover:bg-subtle">
          <input
            type="checkbox"
            checked={isConsumable}
            onChange={(e) => setIsConsumable(e.target.checked)}
            className="mt-0.5 size-4 shrink-0 cursor-pointer accent-accent"
          />
          <span>
            <span className="block font-medium text-ink">Consumable item</span>
            <span className="block text-xs text-ink-2">
              For wires, tape, solder, resistors, or batteries that get used up during builds.
            </span>
          </span>
        </label>

        <div className="mt-6 flex min-w-0 flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="submit"
              variant="primary"
              icon={Plus}
              pending={cmd.pending}
              pendingLabel="Adding…"
            >
              Add item
            </Button>
            {hasAnyValue ? (
              <Button
                type="button"
                variant="ghost"
                icon={RotateCcw}
                disabled={cmd.pending}
                onClick={clearForm}
              >
                Clear
              </Button>
            ) : null}
          </div>
          {validLineTotalPaise !== null ? (
            <p className="tabular rounded-full bg-sky-soft px-4 py-2 text-sm text-ink">
              Estimated total:{' '}
              <strong className="font-semibold text-ink">{formatMoney(validLineTotalPaise)}</strong>{' '}
              ({formatCount(quantity)} {quantity === 1 ? 'unit' : 'units'})
            </p>
          ) : null}
        </div>
      </form>

      <aside
        aria-label="Single item entry notes"
        className="min-w-0 rounded-lg border border-line bg-surface p-6 text-sm shadow-card lg:sticky lg:top-[72px]"
      >
        <h2 className="text-lg font-semibold tracking-[-0.03em] text-ink">Before you add</h2>
        <ul className="mt-5 space-y-5 text-sm text-ink-2">
          <li className="flex items-start gap-3.5">
            <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-sky text-ink">
              <Info aria-hidden size={18} strokeWidth={1.75} />
            </span>
            <span>
              Leave <strong className="font-medium text-ink">Destination</strong> at the central
              store to keep the item under your responsibility, or pick an active lab to ship it
              immediately to its {LAB_MANAGER_LABEL}.
            </span>
          </li>
          <li className="flex items-start gap-3.5">
            <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-apricot text-ink">
              <Camera aria-hidden size={18} strokeWidth={1.75} />
            </span>
            <span>
              Items with a unit cost above <strong className="font-medium text-ink">₹5,000</strong>{' '}
              automatically require photo verification during lab audits.
            </span>
          </li>
          <li className="flex items-start gap-3.5">
            <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-sage text-ink">
              <CircleCheck aria-hidden size={18} strokeWidth={1.75} />
            </span>
            <span>
              Adding several items for the same lab? Your selected destination is remembered after
              each save.
            </span>
          </li>
        </ul>
      </aside>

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
            extra: {
              ...(v.category.trim() ? { Category: v.category.trim() } : {}),
              ...(v.image ? { Image: v.image } : {}),
            },
            ...(isConsumable ? { isConsumable: true } : {}),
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
              category: '',
              image: '',
              destination: s.destination,
            }));
            setIsConsumable(false);
            setErrors({});
            toast('Item added.');
          } else if (r.error.fieldErrors?.length) {
            setConfirm(false);
          }
        }}
      >
        <ChangeSummary
          rows={[
            ['Item', `${formatCount(quantity)} × ${v.name.trim()}`],
            ...(validLineTotalPaise !== null
              ? [['Total value', formatMoney(validLineTotalPaise)] as [string, string]]
              : []),
            ...(v.serial.trim()
              ? [
                  [
                    'Serial or tag',
                    <span key="serial" className="font-mono text-xs">
                      {v.serial.trim()}
                    </span>,
                  ] as [string, ReactNode],
                ]
              : []),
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
            [
              'Responsible',
              destName ? `You, until the ${LAB_MANAGER_LABEL} of ${destName} accepts it` : 'You',
            ],
            ['Destination', destName ?? 'Central store'],
          ]}
        />
      </ConfirmDialog>
    </div>
  );
}
