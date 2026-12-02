'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useRef, useState, useTransition } from 'react';
import type { StockRow, UUID } from '@/contracts';
import { createShipment, startTransfer } from '@/data-access/client';
import type { LabOption } from '@/data-access/views';
import { formatCount, plural, units } from '@/client/format';
import { useCommand } from '@/client/use-command';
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

const NOTE_MAX = 500;
const NOTE_PLACEHOLDER =
  'Add delivery instructions, expected delivery duration, transportation details or any additional information.';

/** A lab can send or receive only when it is Active and has a Lab Associate (mirrors the services). */
const canUse = (l: LabOption) => l.lifecycle === 'ACTIVE' && !!l.labAssociate;

function labHint(l: LabOption, extra?: string) {
  const why =
    l.lifecycle === 'CLOSING'
      ? 'Closing'
      : l.lifecycle === 'DEACTIVATED'
        ? 'Deactivated'
        : !l.labAssociate
          ? 'No Lab Associate'
          : null;
  return [
    why ?? (l.labAssociate ? `Lab Associate: ${l.labAssociate.name}` : null),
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
 * Send to lab (D-029): 1 Lab / Location → 2 Items → 3 Review. Both movements use the existing services:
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
            ? `Sent ${units(total)} to ${to.name}. They are In transit until ${to.labAssociate?.name ?? 'the Lab Associate'} accepts.`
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
  const afterConfirm =
    type === 'central'
      ? `The items become In transit. You (Central Manager) stay responsible until ${to?.labAssociate?.name ?? 'the receiving Lab Associate'} at ${to?.name ?? 'the receiving campus'} accepts them.`
      : `The items become Reserved for transfer at ${from?.name ?? 'the supplying campus'}. ${from?.labAssociate?.name ?? 'The supplying Lab Associate'} stays responsible, packs them and marks them shipped; only then do they become In transit. They stay responsible until ${to?.labAssociate?.name ?? 'the receiving Lab Associate'} at ${to?.name ?? 'the receiving campus'} accepts them.`;

  const footer = (
    <div className="sticky bottom-0 z-10 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-surface px-4 py-3">
      <p aria-live="polite" className="text-sm text-ink-2">
        {lines.length ? (
          <>
            <span className="font-medium text-ink">{plural(lines.length, 'line')}</span> ·{' '}
            {units(total)} selected
            {to ? ` · to ${to.name}` : ''}
          </>
        ) : (
          'No items selected yet'
        )}
      </p>
      <div className="flex gap-2">
        {step > 1 ? <Button onClick={() => setStep(step - 1)}>Back</Button> : null}
        {step === 1 ? (
          <Button variant="primary" disabled={!step1Valid} onClick={() => setStep(2)}>
            Continue
          </Button>
        ) : step === 2 ? (
          <Button variant="primary" disabled={!step2Valid} onClick={() => setStep(3)}>
            Continue
          </Button>
        ) : (
          <Button
            variant="primary"
            disabled={!step1Valid || !step2Valid}
            onClick={() => setConfirm(true)}
          >
            {type === 'central' ? `Send ${units(total)}` : 'Start transfer'}
          </Button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-w-0">
      <Stepper steps={['Lab / Location', 'Items', 'Review']} current={step} />

      {request ? (
        <div className="mb-4 rounded-md border border-line bg-surface px-4 py-3 text-sm">
          <p>
            <span className="font-medium">For the request from {request.labName}</span> by{' '}
            {request.requestedBy}:{' '}
            {request.lines.map((l) => `${l.description} × ${formatCount(l.quantity)}`).join('; ')}
          </p>
          <p className="mt-1 text-ink-2">Reason: {request.reason}</p>
          <p className="mt-1 text-xs text-ink-3">
            Nothing is reserved until you confirm. The request is marked as decided only when this
            movement is created.
          </p>
        </div>
      ) : null}

      {step === 1 ? (
        <div className="rounded-md border border-line bg-surface p-5">
          <fieldset className="mb-5">
            <legend className="mb-2 text-sm font-medium">What are you sending?</legend>
            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  [
                    'central',
                    'Send from Central Store',
                    'Items With Central Manager in the Central Store go to one campus.',
                  ],
                  [
                    'transfer',
                    'Transfer between campuses',
                    'Items In lab at one campus move to another campus.',
                  ],
                ] as const
              ).map(([value, title, help]) => (
                <label
                  key={value}
                  className={cn(
                    'flex cursor-pointer gap-3 rounded-md border p-3',
                    type === value ? 'border-accent ring-1 ring-accent' : 'border-line-strong',
                  )}
                >
                  <input
                    type="radio"
                    name="movement-type"
                    value={value}
                    checked={type === value}
                    onChange={() => changeSource(value, value === 'central' ? '' : fromLabId)}
                    className="mt-1"
                  />
                  <span>
                    <span className="block font-medium">{title}</span>
                    <span className="block text-sm text-ink-2">{help}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="grid grid-cols-2 gap-4">
            {type === 'central' ? (
              <div className="mb-4 flex flex-col gap-1.5">
                <span className="text-sm font-medium">From</span>
                <p className="flex h-[34px] items-center rounded-sm border border-line bg-subtle px-2.5 text-ink-2">
                  Central Store
                </p>
                <p className="text-sm text-ink-3">
                  Items stay with you (Central Manager) until the receiving Lab Associate accepts.
                </p>
              </div>
            ) : (
              <Field
                id="send-from"
                label="Supplying campus"
                help="Only campuses that are Active and have a Lab Associate can ship items."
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
            <Field
              id="send-to"
              label="Receiving campus"
              help={
                request
                  ? `Fixed by the request: items go to ${request.labName}.`
                  : 'Only campuses that are Active and have a Lab Associate can receive items.'
              }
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
            <p className="text-sm text-danger-fg">
              The receiving campus must be different from the supplying campus.
            </p>
          ) : null}
        </div>
      ) : step === 2 ? (
        <div>
          {notice ? <Banner tone="info" title={notice} className="mb-3" /> : null}
          <p className="mb-2 text-sm text-ink-2">
            {type === 'central'
              ? 'Only items With Central Manager in the Central Store are shown.'
              : `Only items In lab at ${from?.name ?? 'the supplying campus'} are shown. Items with students, reserved, In transit or Flagged can’t be moved.`}
          </p>
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <input
              type="search"
              aria-label={`Search items at ${sourceLabel}`}
              placeholder="Search name or serial / tag number"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className={`${controlClass} w-[280px]`}
            />
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={onlySelected}
                onChange={(e) => setOnlySelected(e.target.checked)}
              />
              Show selected only
            </label>
            <span aria-live="polite" className="text-sm text-ink-3">
              {formatCount(visible.length)} of {formatCount(sourceRows.length)} shown · your choices
              are kept while you search
            </span>
          </div>
          {!rowsReady || isLoading ? (
            <p className="rounded-md border border-line bg-surface px-4 py-3 text-sm text-ink-2">
              Loading items at {sourceLabel}…
            </p>
          ) : visible.length ? (
            <Table caption={`Items at ${sourceLabel} that can be sent`}>
              <thead>
                <tr>
                  <Th className="w-10">
                    <span className="sr-only">Choose</span>
                  </Th>
                  <Th>Item</Th>
                  <Th>Serial / tag</Th>
                  <Th align="right">Available</Th>
                  <Th align="right">Quantity to send</Th>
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
                    <Tr key={r.allocationId}>
                      <Td>
                        <input
                          type="checkbox"
                          aria-label={`Choose ${r.name}${r.serialOrTag ? ` (${r.serialOrTag})` : ''}`}
                          checked={chosen}
                          onChange={(e) => toggle(r, e.target.checked)}
                        />
                      </Td>
                      <Td>{r.name}</Td>
                      <Td className="font-mono text-xs">{r.serialOrTag ?? '—'}</Td>
                      <Td align="right">{formatCount(r.quantity)}</Td>
                      <Td align="right" className="py-1.5">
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
                          <span id={`${qid}-error`} className="mt-1 block text-xs text-danger-fg">
                            {err}
                          </span>
                        ) : null}
                      </Td>
                    </Tr>
                  );
                })}
              </tbody>
            </Table>
          ) : (
            <p className="rounded-md border border-line bg-surface px-4 py-3 text-sm text-ink-2">
              {sourceRows.length
                ? 'No items match your search.'
                : type === 'central'
                  ? 'The Central Store has no items With Central Manager. Upload stock first.'
                  : `${from?.name ?? 'This campus'} has no items that are In lab.`}
            </p>
          )}
        </div>
      ) : (
        <div className="rounded-md border border-line bg-surface p-5">
          <h2 className="text-lg font-semibold">Review</h2>
          <ChangeSummary
            rows={[
              [
                'Movement',
                type === 'central' ? 'Send from Central Store' : 'Transfer between campuses',
              ],
              ['From', type === 'central' ? 'Central Store' : (from?.name ?? '')],
              [
                'To',
                `${to?.name ?? ''}${to?.labAssociate ? ` (Lab Associate: ${to.labAssociate.name})` : ''}`,
              ],
              ...(request
                ? ([['For request', `${request.labName}, asked by ${request.requestedBy}`]] as [
                    string,
                    string,
                  ][])
                : []),
              [
                'Items',
                <span key="items">
                  {lines.map((r) => (
                    <span key={r.allocationId} className="block">
                      {formatCount(Number(picked[r.allocationId]))} × {r.name}
                      {r.serialOrTag ? <Sub mono>{r.serialOrTag}</Sub> : null}
                    </span>
                  ))}
                </span>,
              ],
              ['Status', statusChange],
              ['Responsible now', responsibleNow || '—'],
              ['After you confirm', afterConfirm],
            ]}
          />
          <Field
            id="send-note"
            label="Note"
            optional
            help={`Shown on the movement and its history. It can’t be changed later. ${formatCount(note.length)} of ${NOTE_MAX} characters.`}
            className="mt-4 mb-0"
          >
            <Textarea
              id="send-note"
              aria-describedby="send-note-help"
              maxLength={NOTE_MAX}
              placeholder={NOTE_PLACEHOLDER}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </Field>
        </div>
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
