'use client';

import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  ClipboardList,
  LoaderCircle,
  Package,
  Search,
  Send,
  Warehouse,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useMemo, useRef, useState, useTransition } from 'react';
import type { StockRow, UUID } from '@/contracts';
import { createShipment, startTransfer } from '@/data-access/client';
import type { LabOption } from '@/data-access/views';
import { formatCount, plural, units } from '@/client/format';
import { useCommand } from '@/client/use-command';
import { displayRole } from '@/components/copy/labels';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Change, ChangeSummary } from '@/components/ui/ChangeSummary';
import { Combobox, type ComboboxOption } from '@/components/ui/Combobox';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Field, QuantityInput, Textarea, controlClass } from '@/components/ui/Field';
import { Stepper } from '@/components/ui/Stepper';
import { Sub, Table, Td, Th, Tr } from '@/components/ui/Table';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/components/ui/cn';

/** Which source the server loaded `rows` for: the Central Store, or one campus (`lab:<id>`). */
export type SourceKey = 'central' | `lab:${string}` | null;
type MovementType = 'central' | 'transfer';

export interface SendRequestRef {
  id: UUID;
  version: number;
  labId: UUID;
  labName: string;
  requestedBy: string;
  reason: string;
  lines: { description: string; itemId: UUID | null; quantity: number }[];
}

const LAB_MANAGER = displayRole('LAB_ASSOCIATE');
const NOTE_MAX = 500;
const NOTE_PLACEHOLDER =
  'Add delivery instructions, expected delivery duration, transportation details, or any additional information.';

/** A lab can send or receive only when it is Active and has an assigned Lab Manager (mirrors the services). */
const canUse = (l: LabOption) => l.lifecycle === 'ACTIVE' && !!l.labAssociate;

function labHint(l: LabOption, extra?: string) {
  const why =
    l.lifecycle === 'CLOSING'
      ? 'Closing'
      : l.lifecycle === 'DEACTIVATED'
        ? 'Deactivated'
        : !l.labAssociate
          ? `No ${LAB_MANAGER}`
          : null;
  return [
    why ?? (l.labAssociate ? `${LAB_MANAGER}: ${l.labAssociate.name}` : null),
    extra,
    l.collegeName,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** Quantities chosen per allocation, filled from a request's lines (reserves nothing; the CM can change them). */
function prefillFromRequest(rows: StockRow[], lines: SendRequestRef['lines']) {
  const out: Record<string, string> = {};
  for (const line of lines) {
    if (!line.itemId) continue;
    let remaining = line.quantity;
    for (const r of rows) {
      if (remaining <= 0) break;
      if (r.itemId !== line.itemId) continue;
      const already = Number(out[r.allocationId] ?? 0);
      const take = Math.min(r.quantity - already, remaining);
      if (take > 0) {
        out[r.allocationId] = String(already + take);
        remaining -= take;
      }
    }
  }
  return out;
}

function quantityError(value: string | undefined, available: number): string | undefined {
  const text = (value ?? '').trim();
  const n = Number(text);
  if (!text || !Number.isInteger(n) || n < 1) return 'Enter a whole number, at least 1.';
  if (n > available) return `Only ${formatCount(available)} available.`;
  return undefined;
}

/**
 * Send to lab (D-029): 1 Location → 2 Items → 3 Review. Both movements use the existing services:
 * `createShipment` (Central Store) and `startTransfer` (campus to campus). When opened from a request, the
 * request id and version go with the command so the request is marked actioned in the same transaction.
 */
export function SendWizard({
  labs,
  rows,
  loadedKey,
  initial,
  request,
  preselected,
}: {
  labs: LabOption[];
  rows: StockRow[];
  loadedKey: SourceKey;
  initial: { type: MovementType; fromLabId: string; toLabId: string };
  request: SendRequestRef | null;
  preselected: string[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [isLoading, startTransition] = useTransition();
  const [type, setType] = useState<MovementType>(initial.type);
  const [fromLabId, setFromLabId] = useState(initial.fromLabId);
  const [toLabId, setToLabId] = useState(initial.toLabId);
  const [step, setStep] = useState(1);
  const [picked, setPicked] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      rows
        .filter((r) => preselected.includes(r.allocationId))
        .map((r) => [r.allocationId, String(r.quantity)]),
    ),
  );
  const [prefilledFor, setPrefilledFor] = useState<SourceKey>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [filter, setFilter] = useState('');
  const [onlySelected, setOnlySelected] = useState(false);
  const [note, setNote] = useState('');
  const [confirm, setConfirm] = useState(false);
  const submitting = useRef(false);
  const shipCmd = useCommand(createShipment);
  const transferCmd = useCommand(startTransfer);
  const cmd = type === 'central' ? shipCmd : transferCmd;

  const selectedKey: SourceKey =
    type === 'central' ? 'central' : fromLabId ? `lab:${fromLabId}` : null;
  const rowsReady = selectedKey !== null && loadedKey === selectedKey;
  const sourceRows = useMemo(() => (rowsReady ? rows : []), [rowsReady, rows]);

  // A request's lines prefill the quantities once per loaded source (React's "adjust state on prop change").
  if (request && rowsReady && prefilledFor !== loadedKey) {
    setPrefilledFor(loadedKey);
    setPicked(prefillFromRequest(sourceRows, request.lines));
  }

  const from = labs.find((l) => l.id === fromLabId);
  const to = labs.find((l) => l.id === toLabId);
  const lines = sourceRows.filter((r) => picked[r.allocationId] !== undefined);
  const invalid = lines.some((r) => quantityError(picked[r.allocationId], r.quantity));
  const total = lines.reduce((s, r) => s + (Number(picked[r.allocationId]) || 0), 0);
  const sourceLabel = type === 'central' ? 'the Central Store' : (from?.name ?? 'the campus');
  const responsibleNow = [...new Set(lines.map((r) => r.responsible.name))].join(', ');

  const step1Valid =
    !!to &&
    canUse(to) &&
    (type === 'central' || (!!from && canUse(from) && from.id !== to.id)) &&
    (!request || to.id === request.labId);
  const step2Valid = rowsReady && lines.length > 0 && !invalid;

  /** Changing where the items come from reloads the list and clears the chosen lines (they can't move). */
  function changeSource(nextType: MovementType, nextFrom: string) {
    if (nextType === type && nextFrom === fromLabId) return;
    const count = lines.length;
    const nextLabel =
      nextType === 'central'
        ? 'the Central Store'
        : (labs.find((l) => l.id === nextFrom)?.name ?? 'the new campus');
    setPicked({});
    setPrefilledFor(null);
    setNotice(
      count
        ? `You changed where the items come from, so ${plural(count, 'chosen line')} ${count === 1 ? 'was' : 'were'} cleared. Choose items from ${nextLabel}.`
        : null,
    );
    setType(nextType);
    setFromLabId(nextFrom);
    let nextTo = toLabId;
    if (nextType === 'transfer' && nextTo && nextTo === nextFrom && !request) {
      nextTo = '';
      setToLabId('');
    }
    const params = new URLSearchParams();
    if (nextType === 'central') params.set('source', 'central');
    else {
      params.set('type', 'transfer');
      if (nextFrom) params.set('from', nextFrom);
    }
    if (nextTo) params.set('to', nextTo);
    if (request) params.set('request', request.id);
    startTransition(() => router.replace(`/cm/send?${params.toString()}`, { scroll: false }));
  }

  const destinationOptions: ComboboxOption[] = labs.map((l) => {
    const sameAsSource = type === 'transfer' && l.id === fromLabId;
    return {
      value: l.id,
      label: l.name,
      hint: labHint(l, sameAsSource ? 'Supplying campus' : undefined),
      disabled: !canUse(l) || sameAsSource || (!!request && l.id !== request.labId),
    };
  });
  const supplierOptions: ComboboxOption[] = labs.map((l) => {
    const isDestination = l.id === toLabId;
    return {
      value: l.id,
      label: l.name,
      hint: labHint(l, isDestination ? 'Receiving campus' : undefined),
      disabled: !canUse(l) || isDestination,
    };
  });

  const q = filter.trim().toLowerCase();
  const visible = sourceRows.filter(
    (r) =>
      (!onlySelected || picked[r.allocationId] !== undefined) &&
      (!q || `${r.name} ${r.serialOrTag ?? ''}`.toLowerCase().includes(q)),
  );

  const toggle = (r: StockRow, on: boolean) =>
    setPicked((p) => {
      const next = { ...p };
      if (on) next[r.allocationId] = '1';
      else delete next[r.allocationId];
      return next;
    });

  async function submit() {
    if (!to || submitting.current) return;
    submitting.current = true;
    try {
      const picks = lines.map((l) => ({
        allocationId: l.allocationId,
        expectedVersion: l.version,
        quantity: Number(picked[l.allocationId]),
      }));
      const trimmed = note.trim();
      const link = request
        ? { transferRequestId: request.id, transferRequestVersion: request.version }
        : {};
      const r =
        type === 'central'
          ? await shipCmd.run({
              toLabId: to.id,
              lines: picks,
              ...(trimmed ? { note: trimmed } : {}),
              ...link,
            })
          : await transferCmd.run({
              fromLabId: fromLabId,
              toLabId: to.id,
              lines: picks,
              ...(trimmed ? { note: trimmed } : {}),
              ...link,
            });
      if (r.ok) {
        setConfirm(false);
        toast(
          type === 'central'
            ? `Sent ${units(total)} to ${to.name}. They are In transit until ${to.labAssociate?.name ?? `the ${LAB_MANAGER}`} accepts.`
            : `Transfer started: ${units(total)} are Reserved for transfer at ${from?.name}.`,
        );
        router.push('/cm/requests?tab=movements');
      } else {
        // Stock may have changed: reload the list so a retry uses current quantities.
        startTransition(() => router.refresh());
      }
    } finally {
      submitting.current = false;
    }
  }

  const statusChange =
    type === 'central' ? (
      <Change
        from={<StatusBadge status="WITH_CENTRAL_MANAGER" />}
        to={<StatusBadge status="IN_TRANSIT" />}
      />
    ) : (
      <Change
        from={<StatusBadge status="IN_LAB" />}
        to={<StatusBadge status="RESERVED_FOR_TRANSFER" />}
      />
    );

  const receivingManager = to?.labAssociate?.name ?? `the receiving ${LAB_MANAGER}`;
  const supplyingManager = from?.labAssociate?.name ?? `the supplying ${LAB_MANAGER}`;
  const afterConfirm =
    type === 'central'
      ? `The items become In transit. You (Central Manager) remain responsible until ${receivingManager} at ${to?.name ?? 'the receiving campus'} accepts them.`
      : `The items become Reserved for transfer at ${from?.name ?? 'the supplying campus'}. ${supplyingManager} remains responsible, packs them, and marks them shipped; responsibility transfers only when ${receivingManager} at ${to?.name ?? 'the receiving campus'} accepts them.`;

  const footer = (
    <div className="sticky bottom-4 z-10 mt-5 flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-[32px] border border-line bg-surface py-2.5 pr-2.5 pl-6 shadow-card">
      <div aria-live="polite" className="min-w-0 flex-1 text-sm text-ink-2">
        {lines.length ? (
          <p className="tabular truncate">
            <span className="font-semibold text-brand-navy">{plural(lines.length, 'line')}</span>
            <span aria-hidden className="mx-1.5 text-line-strong">
              ·
            </span>
            <span className="font-medium text-ink">{units(total)}</span> selected
            {to ? (
              <>
                <span aria-hidden className="mx-1.5 text-line-strong">
                  ·
                </span>
                <span>to {to.name}</span>
              </>
            ) : null}
          </p>
        ) : (
          <p className="truncate text-ink-3">
            {step === 1
              ? step1Valid
                ? `Ready to choose items from ${type === 'central' ? 'Central Store' : (from?.name ?? 'supplying campus')}`
                : 'Select movement details to continue'
              : 'No items selected yet'}
          </p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {step > 1 ? (
          <Button icon={ArrowLeft} disabled={cmd.pending} onClick={() => setStep(step - 1)}>
            Back
          </Button>
        ) : null}
        {step === 1 ? (
          <Button variant="primary" disabled={!step1Valid} onClick={() => setStep(2)}>
            Continue
            <ArrowRight aria-hidden size={15} strokeWidth={1.75} />
          </Button>
        ) : step === 2 ? (
          <Button variant="primary" disabled={!step2Valid} onClick={() => setStep(3)}>
            Continue
            <ArrowRight aria-hidden size={15} strokeWidth={1.75} />
          </Button>
        ) : (
          <Button
            variant="primary"
            icon={Send}
            disabled={!step1Valid || !step2Valid}
            pending={cmd.pending}
            pendingLabel={type === 'central' ? 'Sending…' : 'Starting…'}
            onClick={() => setConfirm(true)}
          >
            {type === 'central' ? `Confirm & send ${units(total)}` : 'Confirm & start transfer'}
          </Button>
        )}
      </div>
    </div>
  );

  const stepper = (
    <div className="shrink-0 [&>ol]:mb-0">
      <Stepper steps={['Location', 'Items', 'Review']} current={step} />
    </div>
  );

  return (
    <div className="min-w-0">
      {request ? (
        <div className="mb-5 flex min-w-0 items-start gap-4 rounded-lg border border-line bg-surface p-5 text-sm shadow-card">
          <span
            aria-hidden
            className="grid size-11 shrink-0 place-items-center rounded-2xl bg-lilac text-ink"
          >
            <ClipboardList aria-hidden size={19} strokeWidth={1.75} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-ink">
              <span className="font-semibold text-brand-navy">
                For the request from {request.labName}
              </span>{' '}
              <span className="text-ink-2">by {request.requestedBy}:</span>{' '}
              <span className="tabular">
                {request.lines
                  .map((l) => `${l.description} × ${formatCount(l.quantity)}`)
                  .join('; ')}
              </span>
            </p>
            <p className="mt-1 text-xs text-ink-2">Reason: {request.reason}</p>
            <p className="mt-1 text-xs text-ink-3">
              Nothing is reserved until you confirm. The request is marked as decided only when this
              movement is created.
            </p>
          </div>
        </div>
      ) : null}

      {step === 1 ? (
        <section
          aria-labelledby="step-location-heading"
          className="min-w-0 overflow-hidden rounded-lg border border-line bg-surface shadow-card"
        >
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-line px-6 py-5">
            <div className="min-w-0 flex-1">
              <h2
                id="step-location-heading"
                className="text-lg font-semibold tracking-[-0.025em] text-ink"
              >
                Location &amp; movement type
              </h2>
              <p className="mt-1 text-sm text-ink-2">
                Choose whether stock is leaving the Central Store or transferring between two active
                campuses.
              </p>
            </div>
            {stepper}
          </div>

          <div className="p-6">
            <fieldset className="mb-6 min-w-0">
              <legend className="mb-3 text-sm font-semibold text-ink">What are you sending?</legend>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {[
                  {
                    value: 'central' as const,
                    title: 'Send from Central Store',
                    help: 'Items With Central Manager in the Central Store go to one campus.',
                    Icon: Warehouse,
                  },
                  {
                    value: 'transfer' as const,
                    title: 'Transfer between campuses',
                    help: 'Items In lab at one campus move to another campus.',
                    Icon: ArrowLeftRight,
                  },
                ].map(({ value, title, help, Icon }) => {
                  const active = type === value;
                  return (
                    <label
                      key={value}
                      className={cn(
                        'flex min-w-0 cursor-pointer items-center gap-4 rounded-lg p-5 transition-colors duration-150',
                        active ? 'bg-apricot text-ink' : 'bg-[#f4f5f1] hover:bg-subtle',
                      )}
                    >
                      <input
                        type="radio"
                        name="movement-type"
                        value={value}
                        checked={active}
                        onChange={() => changeSource(value, value === 'central' ? '' : fromLabId)}
                        className="order-last size-[18px] shrink-0 cursor-pointer self-start accent-ink"
                      />
                      <span
                        aria-hidden
                        className={cn(
                          'grid size-12 shrink-0 place-items-center rounded-2xl text-ink transition-colors duration-150',
                          active ? 'bg-surface' : value === 'central' ? 'bg-sky' : 'bg-sage',
                        )}
                      >
                        <Icon aria-hidden size={21} strokeWidth={1.75} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span
                          className={cn(
                            'block text-base font-semibold tracking-[-0.02em] text-ink',
                          )}
                        >
                          {title}
                        </span>
                        <span
                          className={cn(
                            'mt-1 block text-sm',
                            active ? 'text-ink/80' : 'text-ink-2',
                          )}
                        >
                          {help}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <div className="dot-board grid min-w-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 rounded-[24px] p-5">
              {type === 'central' ? (
                <div className="flex h-full min-w-0 flex-col gap-1.5 rounded-[20px] bg-surface p-5 shadow-card">
                  <span className="text-sm font-medium text-ink">From</span>
                  <p className="flex h-10 items-center gap-2 rounded-md bg-brand-surface px-3.5 text-sm font-semibold text-ink">
                    <Warehouse
                      aria-hidden
                      size={15}
                      strokeWidth={1.75}
                      className="shrink-0 text-ink-2"
                    />
                    <span className="truncate">Central Store</span>
                  </p>
                  <p className="text-xs text-ink-3">
                    Items stay with you (Central Manager) until the receiving {LAB_MANAGER} accepts.
                  </p>
                </div>
              ) : (
                <Field
                  id="send-from"
                  label="From (Supplying campus)"
                  help={`Only campuses that are Active and have a ${LAB_MANAGER} can ship items.`}
                  className="mb-0! h-full min-w-0 rounded-[20px] bg-surface p-5 shadow-card"
                >
                  <Combobox
                    id="send-from"
                    aria-describedby="send-from-help"
                    searchable
                    searchPlaceholder="Search campuses"
                    placeholder="Choose the supplying campus"
                    options={supplierOptions}
                    value={fromLabId || null}
                    onChange={(v) => changeSource('transfer', v)}
                  />
                </Field>
              )}

              <span
                aria-hidden
                className="grid size-10 place-items-center rounded-full bg-ink text-white"
              >
                <ArrowRight aria-hidden size={17} strokeWidth={1.75} />
              </span>

              <Field
                id="send-to"
                label="Destination (Receiving campus)"
                help={
                  request
                    ? `Fixed by the request: items go to ${request.labName}.`
                    : `Only campuses that are Active and have a ${LAB_MANAGER} can receive items.`
                }
                className="mb-0! h-full min-w-0 rounded-[20px] bg-surface p-5 shadow-card"
              >
                <Combobox
                  id="send-to"
                  aria-describedby="send-to-help"
                  searchable
                  searchPlaceholder="Search campuses"
                  placeholder="Choose the receiving campus"
                  options={destinationOptions}
                  value={toLabId || null}
                  disabled={!!request}
                  onChange={setToLabId}
                />
              </Field>
            </div>

            {type === 'transfer' && from && to && from.id === to.id ? (
              <p
                role="alert"
                className="mt-4 rounded-2xl bg-danger-bg px-4 py-3 text-sm font-medium text-danger-fg"
              >
                The receiving campus must be different from the supplying campus.
              </p>
            ) : null}
          </div>
        </section>
      ) : step === 2 ? (
        <section
          aria-labelledby="step-items-heading"
          className="min-w-0 overflow-hidden rounded-lg border border-line bg-surface shadow-card"
        >
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-line px-6 py-5">
            <div className="min-w-0 flex-1">
              <h2
                id="step-items-heading"
                className="text-lg font-semibold tracking-[-0.025em] text-ink"
              >
                Select items from {type === 'central' ? 'Central Store' : (from?.name ?? 'campus')}
              </h2>
              <p className="mt-1 text-sm text-ink-2">
                {type === 'central'
                  ? 'Only items With Central Manager in the Central Store are shown.'
                  : `Only items In lab at ${from?.name ?? 'the supplying campus'} are shown. Items with students, reserved, In transit, or Flagged can’t be moved.`}
              </p>
            </div>
            {stepper}
          </div>

          {notice ? <Banner tone="info" title={notice} className="mx-6 mt-5" /> : null}

          <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 px-6 py-4">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
              <div className="relative w-full min-w-0 sm:w-[320px]">
                <Search
                  aria-hidden
                  size={15}
                  strokeWidth={1.75}
                  className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-ink-3"
                />
                <input
                  type="search"
                  aria-label={`Search items at ${sourceLabel}`}
                  placeholder="Search item name or serial / tag"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  className={cn(controlClass, 'w-full rounded-full! bg-brand-surface! pl-10!')}
                />
              </div>
              <label
                className={cn(
                  'inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm transition-colors duration-150',
                  onlySelected
                    ? 'border-transparent bg-apricot font-medium text-ink'
                    : 'border-line bg-surface text-ink-2 hover:bg-brand-surface',
                )}
              >
                <input
                  type="checkbox"
                  checked={onlySelected}
                  onChange={(e) => setOnlySelected(e.target.checked)}
                  className="size-3.5 cursor-pointer accent-ink"
                />
                <span>Show selected only</span>
                {lines.length > 0 ? (
                  <span
                    className={cn(
                      'tabular rounded-full px-2 py-0.5 text-xs font-semibold text-ink',
                      onlySelected ? 'bg-surface' : 'bg-neutral-bg',
                    )}
                  >
                    {formatCount(lines.length)}
                  </span>
                ) : null}
              </label>
            </div>
            <span aria-live="polite" className="tabular text-xs text-ink-3">
              {formatCount(visible.length)} of {formatCount(sourceRows.length)} shown · choices kept
              while searching
            </span>
          </div>

          {!rowsReady || isLoading ? (
            <div className="flex items-center justify-center gap-2.5 border-t border-line px-6 py-14 text-sm text-ink-2">
              <LoaderCircle
                aria-hidden
                size={16}
                strokeWidth={1.75}
                className="animate-spin text-accent"
              />
              <span>Loading eligible items at {sourceLabel}…</span>
            </div>
          ) : visible.length ? (
            <Table
              caption={`Items at ${sourceLabel} that can be sent`}
              className="rounded-none! border-x-0! border-b-0! shadow-none!"
            >
              <thead>
                <tr>
                  <Th className="w-14 pl-6!">
                    <span className="sr-only">Choose</span>
                  </Th>
                  <Th>Item &amp; serial / tag</Th>
                  <Th align="right" className="w-28">
                    Available
                  </Th>
                  <Th align="right" className="w-60 pr-6!">
                    Quantity to send
                  </Th>
                </tr>
              </thead>
              <tbody>
                {visible.map((r) => {
                  const chosen = picked[r.allocationId] !== undefined;
                  const err = chosen
                    ? quantityError(picked[r.allocationId], r.quantity)
                    : undefined;
                  const qid = `qty-${r.allocationId}`;
                  return (
                    <Tr key={r.allocationId} className={cn(chosen && '[&>td]:bg-apricot/25!')}>
                      <Td className="pl-6!">
                        <input
                          type="checkbox"
                          aria-label={`Choose ${r.name}${r.serialOrTag ? ` (${r.serialOrTag})` : ''}`}
                          checked={chosen}
                          onChange={(e) => toggle(r, e.target.checked)}
                          className="size-[18px] cursor-pointer align-middle accent-ink"
                        />
                      </Td>
                      <Td>
                        <span className="block font-medium text-ink">{r.name}</span>
                        {r.serialOrTag ? <Sub mono>{r.serialOrTag}</Sub> : null}
                      </Td>
                      <Td align="right" className="font-medium text-ink-2">
                        {formatCount(r.quantity)}
                      </Td>
                      <Td align="right" className="pr-6!">
                        <div className="flex flex-col items-end">
                          <QuantityInput
                            id={qid}
                            aria-label={`Quantity of ${r.name} to send, 1 to ${r.quantity}`}
                            aria-invalid={err ? true : undefined}
                            aria-describedby={err ? `${qid}-error` : undefined}
                            min={1}
                            max={r.quantity}
                            disabled={!chosen}
                            placeholder="0"
                            value={picked[r.allocationId] ?? ''}
                            onChange={(e) =>
                              setPicked((p) => ({ ...p, [r.allocationId]: e.target.value }))
                            }
                          />
                          {err ? (
                            <span
                              id={`${qid}-error`}
                              role="alert"
                              className="mt-1 block text-right text-xs text-danger-fg"
                            >
                              {err}
                            </span>
                          ) : null}
                        </div>
                      </Td>
                    </Tr>
                  );
                })}
              </tbody>
            </Table>
          ) : (
            <div className="flex flex-col items-center justify-center border-t border-line px-6 py-14 text-center">
              <span
                aria-hidden
                className="mb-3 grid size-12 place-items-center rounded-2xl bg-sky text-ink"
              >
                <Package aria-hidden size={22} strokeWidth={1.75} />
              </span>
              <p className="text-base font-semibold text-ink">
                {sourceRows.length
                  ? 'No items match your current filter.'
                  : type === 'central'
                    ? 'The Central Store has no items With Central Manager.'
                    : `${from?.name ?? 'This campus'} has no items currently In lab.`}
              </p>
              <p className="mt-1 text-sm text-ink-2">
                {sourceRows.length
                  ? 'Clear the search or uncheck "Show selected only" to see all eligible items.'
                  : type === 'central'
                    ? 'Upload stock first before sending items to a campus.'
                    : 'Choose another supplying campus or send from the Central Store instead.'}
              </p>
              {sourceRows.length > 0 && (filter || onlySelected) ? (
                <Button
                  size="sm"
                  className="mt-3"
                  onClick={() => {
                    setFilter('');
                    setOnlySelected(false);
                  }}
                >
                  Clear filters
                </Button>
              ) : null}
            </div>
          )}
        </section>
      ) : (
        <section aria-labelledby="step-review-heading" className="min-w-0">
          <div className="min-w-0 overflow-hidden rounded-lg border border-line bg-surface shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-line px-6 py-5">
              <div className="flex min-w-0 flex-wrap items-center gap-3">
                <h2
                  id="step-review-heading"
                  className="text-lg font-semibold tracking-[-0.025em] text-ink"
                >
                  Review movement
                </h2>
                <span className="tabular rounded-full bg-neutral-bg px-3 py-1 text-xs font-semibold text-ink">
                  {plural(lines.length, 'line')} · {units(total)}
                </span>
              </div>
              {stepper}
            </div>

            <div className="space-y-5 p-6">
              <Banner
                tone="info"
                title={
                  type === 'central'
                    ? `Sending does not transfer responsibility until the receiving ${LAB_MANAGER} accepts`
                    : `Authorizing this transfer does not transfer responsibility until the receiving ${LAB_MANAGER} accepts`
                }
              >
                {afterConfirm}
              </Banner>

              <dl className="dot-board grid min-w-0 grid-cols-3 gap-4 rounded-[24px] p-5">
                <div className="min-w-0 rounded-[20px] bg-surface p-5 shadow-card">
                  <dt className="text-xs font-medium text-ink-2">Movement type</dt>
                  <dd className="mt-1.5 flex items-center gap-2 text-base font-semibold tracking-[-0.02em] text-ink">
                    {type === 'central' ? (
                      <Warehouse
                        aria-hidden
                        size={15}
                        strokeWidth={1.75}
                        className="shrink-0 text-ink"
                      />
                    ) : (
                      <ArrowLeftRight
                        aria-hidden
                        size={15}
                        strokeWidth={1.75}
                        className="shrink-0 text-ink"
                      />
                    )}
                    <span className="min-w-0">
                      {type === 'central' ? 'Send from Central Store' : 'Transfer between campuses'}
                    </span>
                  </dd>
                  <dd className="mt-2.5 flex flex-wrap items-center gap-1.5">{statusChange}</dd>
                </div>

                <div className="min-w-0 rounded-[20px] bg-surface p-5 shadow-card">
                  <dt className="text-xs font-medium text-ink-2">Source</dt>
                  <dd className="mt-1.5 text-lg font-semibold tracking-[-0.025em] break-words text-ink">
                    {type === 'central' ? 'Central Store' : (from?.name ?? '—')}
                  </dd>
                  <dd className="mt-1 text-sm text-ink-2">
                    {type === 'central'
                      ? `Responsible now: ${responsibleNow || 'Central Manager'}`
                      : `${LAB_MANAGER}: ${from?.labAssociate?.name ?? '—'}`}
                  </dd>
                </div>

                <div className="min-w-0 rounded-[20px] bg-surface p-5 shadow-card">
                  <dt className="text-xs font-medium text-ink-2">Destination</dt>
                  <dd className="mt-1.5 text-lg font-semibold tracking-[-0.025em] break-words text-ink">
                    {to?.name ?? '—'}
                  </dd>
                  <dd className="mt-1 text-sm text-ink-2">
                    {LAB_MANAGER}: {to?.labAssociate?.name ?? '—'}
                  </dd>
                </div>
              </dl>

              {request ? (
                <div className="flex min-w-0 items-center gap-2.5 rounded-2xl bg-lilac px-4 py-3 text-sm text-ink">
                  <ClipboardList
                    aria-hidden
                    size={14}
                    strokeWidth={1.75}
                    className="shrink-0 text-ink"
                  />
                  <span>
                    Linked request from{' '}
                    <span className="font-semibold text-ink">{request.labName}</span> (asked by{' '}
                    {request.requestedBy}) — marked actioned when confirmed.
                  </span>
                </div>
              ) : null}

              <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1fr)_360px] xl:items-start">
                <div className="min-w-0">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-semibold text-ink">
                      Selected items ({formatCount(lines.length)})
                    </h3>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={cmd.pending}
                      onClick={() => setStep(2)}
                    >
                      Edit items
                    </Button>
                  </div>
                  <Table
                    caption="Selected items and quantities to send"
                    className="rounded-2xl! shadow-none!"
                  >
                    <thead>
                      <tr>
                        <Th>Item &amp; serial / tag</Th>
                        <Th align="right" className="w-28">
                          Available
                        </Th>
                        <Th align="right" className="w-32">
                          Quantity
                        </Th>
                      </tr>
                    </thead>
                    <tbody>
                      {lines.map((r) => (
                        <Tr key={r.allocationId}>
                          <Td>
                            <span className="block font-medium text-ink">{r.name}</span>
                            {r.serialOrTag ? <Sub mono>{r.serialOrTag}</Sub> : null}
                          </Td>
                          <Td align="right" className="text-ink-3">
                            {formatCount(r.quantity)}
                          </Td>
                          <Td align="right" className="font-semibold text-brand-navy">
                            {formatCount(Number(picked[r.allocationId]))}
                          </Td>
                        </Tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-brand-surface">
                        <td
                          colSpan={2}
                          className="border-t border-line px-4 py-3 text-xs font-semibold text-ink-2"
                        >
                          Total ({plural(lines.length, 'line')})
                        </td>
                        <td className="tabular border-t border-line px-4 py-3 text-right text-sm font-semibold text-brand-navy">
                          {units(total)}
                        </td>
                      </tr>
                    </tfoot>
                  </Table>
                </div>

                <div className="min-w-0 rounded-2xl bg-[#f4f5f1] p-5">
                  <Field
                    id="send-note"
                    label="Movement note"
                    optional
                    help={
                      <span className="flex flex-wrap items-center justify-between gap-2">
                        <span>
                          Shown on the movement and its history. It can’t be changed later.
                        </span>
                        <span className="tabular font-medium text-ink-2">
                          {formatCount(note.length)} / {NOTE_MAX}
                        </span>
                      </span>
                    }
                    className="mb-0!"
                  >
                    <Textarea
                      id="send-note"
                      className="min-h-[140px]!"
                      aria-describedby="send-note-help"
                      maxLength={NOTE_MAX}
                      placeholder={NOTE_PLACEHOLDER}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                    />
                  </Field>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {footer}

      <ConfirmDialog
        open={confirm}
        onClose={() => {
          setConfirm(false);
          cmd.reset();
        }}
        title={
          type === 'central'
            ? `Send ${units(total)} to ${to?.name}?`
            : `Start a transfer from ${from?.name} to ${to?.name}?`
        }
        confirmLabel={type === 'central' ? 'Send' : 'Start transfer'}
        pendingLabel={type === 'central' ? 'Sending…' : 'Starting…'}
        pending={cmd.pending}
        error={cmd.error}
        onConfirm={submit}
      >
        <ChangeSummary
          rows={[
            [
              'Movement',
              type === 'central' ? 'Send from Central Store' : 'Transfer between campuses',
            ],
            ['From', type === 'central' ? 'Central Store' : (from?.name ?? '')],
            [
              'To',
              `${to?.name ?? ''}${to?.labAssociate ? ` (${LAB_MANAGER}: ${to.labAssociate.name})` : ''}`,
            ],
            ['Items', `${plural(lines.length, 'line')}, ${units(total)}`],
            ['Status', statusChange],
            ['After you confirm', afterConfirm],
            ...(note.trim() ? ([['Note', note.trim()]] as [string, string][]) : []),
          ]}
        />
      </ConfirmDialog>
    </div>
  );
}
