'use client';

import { Camera, CheckCircle2, RotateCcw, TriangleAlert } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { FlagReason } from '@/contracts';
import { receiveShipment } from '@/data-access/client';
import type { ReceiveResult, ShipmentLineView } from '@/data-access/views';
import { formatCount, plural, units } from '@/client/format';
import { useCommand } from '@/client/use-command';
import { FLAG_REASON_LABEL } from '@/components/copy/labels';
import { PhotoInput } from '@/components/domain/PhotoInput';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { Badge } from '@/components/ui/Badge';
import { Banner } from '@/components/ui/Banner';
import { Button, LinkButton } from '@/components/ui/Button';
import { Change, ChangeSummary } from '@/components/ui/ChangeSummary';
import { cn } from '@/components/ui/cn';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { QuantityInput, Select, TextInput } from '@/components/ui/Field';
import { FieldError, focusFirstInvalid } from '@/components/ui/FieldError';
import { Sub, Table, Td, Th, Tr } from '@/components/ui/Table';

interface LineState {
  accepted: number;
  reason: FlagReason | '';
  note: string;
  photoId: string | null;
}

/**
 * Receive incoming items at the Central Store (FR-09 hand-backs & D-030 campus-requested shipments).
 * For each line, enter how many arrived; the rest are flagged (reason + note required, photo optional).
 */
export function ReceiptEditor({
  shipment,
}: {
  shipment: {
    id: string;
    /** HANDBACK: a closing lab's hand-back. REQUESTED: items a campus sends because you asked (D-030). */
    kind?: 'HANDBACK' | 'REQUESTED';
    version: number;
    fromLabName: string;
    senderName: string;
    lines: ShipmentLineView[];
  };
}) {
  const router = useRouter();
  const isRequested = shipment.kind === 'REQUESTED';
  const pending = shipment.lines.filter((l) => !l.receivedAt);
  const [state, setState] = useState<Record<string, LineState>>(() =>
    Object.fromEntries(
      pending.map((l) => [l.id, { accepted: l.quantitySent, reason: '', note: '', photoId: null }]),
    ),
  );
  const [missing, setMissing] = useState<string[]>([]);
  const [confirm, setConfirm] = useState(false);
  const [done, setDone] = useState<ReceiveResult | null>(null);
  const cmd = useCommand(receiveShipment);

  const line = (id: string) => state[id] as LineState;
  const update = (id: string, patch: Partial<LineState>) => {
    const current = state[id] as LineState;
    const nextLine = { ...current, ...patch };
    setState((prev) => ({ ...prev, [id]: { ...(prev[id] as LineState), ...patch } }));
    const target = pending.find((l) => l.id === id);
    if (target) {
      const nextFlag = target.quantitySent - nextLine.accepted;
      if (nextFlag === 0 || (nextLine.reason && nextLine.note.trim())) {
        setMissing((m) => (m.includes(id) ? m.filter((item) => item !== id) : m));
      }
    }
  };

  const totalExpected = pending.reduce((sum, l) => sum + l.quantitySent, 0);
  const accepted = pending.reduce((sum, l) => sum + line(l.id).accepted, 0);
  const flagged = pending.reduce((sum, l) => sum + (l.quantitySent - line(l.id).accepted), 0);
  const flaggedLines = pending.filter((l) => l.quantitySent - line(l.id).accepted > 0);

  if (done) {
    return (
      <div
        tabIndex={-1}
        ref={(el) => el?.focus()}
        className="max-w-[760px] rounded-lg border border-line bg-surface p-6 shadow-card focus:outline-none"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            aria-hidden
            className="mr-1 grid size-11 shrink-0 place-items-center rounded-2xl bg-sage text-ink"
          >
            <CheckCircle2 size={20} strokeWidth={1.75} />
          </span>
          <h2 className="text-xl font-semibold tracking-[-0.01em] text-ink">Receipt recorded</h2>
          <Badge tone="success" icon={CheckCircle2}>
            {formatCount(done.accepted)} accepted
          </Badge>
          {done.flagged ? (
            <Badge tone="danger" icon={TriangleAlert}>
              {formatCount(done.flagged)} flagged
            </Badge>
          ) : null}
        </div>
        <p className="mt-4 mb-5 text-sm text-ink-2">
          Accepted items are now With Central Manager and you are responsible for them.
          {done.flagged
            ? ` Flagged items stay with ${shipment.senderName} and appear in Problems.`
            : ''}
        </p>
        {done.lab?.lifecycle === 'DEACTIVATED' ? (
          <Banner tone="success" title={`${done.lab.name} is now Deactivated.`} className="mb-4">
            You accepted the last item. Its history stays available.
          </Banner>
        ) : done.lab?.lifecycle === 'CLOSING' ? (
          <Banner tone="warning" title={`${done.lab.name} stays Closing.`} className="mb-4">
            It becomes Deactivated when you have accepted every item. See what is still open on the
            lab page.
          </Banner>
        ) : null}
        <div className="flex flex-wrap gap-2">
          {done.lab && !isRequested ? (
            <LinkButton variant="primary" href={`/cm/labs/${done.lab.id}`}>
              View {done.lab.name}
            </LinkButton>
          ) : null}
          <LinkButton variant={isRequested ? 'primary' : 'secondary'} href="/cm/incoming">
            Back to Incoming
          </LinkButton>
        </div>
      </div>
    );
  }

  // Nothing left to receive: show what the database says.
  if (pending.length === 0) {
    const acc = shipment.lines.reduce((n, l) => n + l.quantityAccepted, 0);
    const flg = shipment.lines.reduce((n, l) => n + l.quantityFlagged, 0);
    return (
      <div className="space-y-5">
        <Banner
          tone="info"
          title={
            isRequested
              ? 'These items have already been received.'
              : 'This hand-back has already been received.'
          }
          actions={
            <LinkButton size="sm" href="/cm/incoming">
              Back to Incoming
            </LinkButton>
          }
        >
          {formatCount(acc)} accepted{flg ? `, ${formatCount(flg)} flagged` : ''}. Every item was
          accepted or flagged.
        </Banner>
        {shipment.lines.length > 0 ? (
          <Table caption={`Received items from ${shipment.fromLabName}`}>
            <thead>
              <tr>
                <Th>Item</Th>
                <Th align="right">Expected</Th>
                <Th align="right">Accepted</Th>
                <Th align="right">Flagged</Th>
                <Th>Discrepancy details</Th>
              </tr>
            </thead>
            <tbody>
              {shipment.lines.map((l) => (
                <Tr key={l.id}>
                  <Td>
                    <span className="font-medium text-ink">{l.itemName}</span>
                    {l.serialOrTag ? <Sub mono>{l.serialOrTag}</Sub> : null}
                  </Td>
                  <Td align="right" className="text-ink-2!">
                    {formatCount(l.quantitySent)}
                  </Td>
                  <Td align="right" className="font-semibold text-success-fg!">
                    {formatCount(l.quantityAccepted)}
                  </Td>
                  <Td
                    align="right"
                    className={
                      l.quantityFlagged > 0 ? 'font-semibold text-danger-fg!' : 'text-ink-3!'
                    }
                  >
                    {formatCount(l.quantityFlagged)}
                  </Td>
                  <Td className="max-w-[320px]">
                    {l.quantityFlagged > 0 ? (
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        {l.flagReason ? (
                          <Badge tone="danger" icon={TriangleAlert}>
                            {FLAG_REASON_LABEL[l.flagReason]}
                          </Badge>
                        ) : null}
                        {l.flagNote ? (
                          <span className="break-words text-ink-2">{l.flagNote}</span>
                        ) : null}
                      </div>
                    ) : (
                      <span className="text-ink-3">—</span>
                    )}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        ) : null}
      </div>
    );
  }

  return (
    <div className="min-w-0">
      <div className="dot-board min-w-0 rounded-[24px] border border-line p-5">
        <div className="mb-5 flex min-w-0 flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 flex-wrap items-center gap-4">
            <div className="min-w-32 rounded-lg border border-line bg-surface px-5 py-4 shadow-card">
              <span className="block text-xs font-medium text-ink-2">Expected:</span>
              <span className="tabular mt-1 block text-3xl font-semibold tracking-[-0.03em] text-ink">
                {formatCount(totalExpected)}
              </span>
            </div>
            <div className="min-w-32 rounded-lg border border-line bg-surface px-5 py-4 shadow-card">
              <span className="block text-xs font-medium text-ink-2">Accepting:</span>
              <span className="tabular mt-1 block text-3xl font-semibold tracking-[-0.03em] text-success-fg">
                {formatCount(accepted)}
              </span>
            </div>
            <div className="min-w-32 rounded-lg border border-line bg-surface px-5 py-4 shadow-card">
              <span className="block text-xs font-medium text-ink-2">Flagging:</span>
              <span
                className={cn(
                  'tabular mt-1 block text-3xl font-semibold tracking-[-0.03em]',
                  flagged > 0 ? 'text-danger-fg' : 'text-ink-3',
                )}
              >
                {formatCount(flagged)}
              </span>
            </div>
            {flaggedLines.length > 0 ? (
              <Badge tone="warning" icon={TriangleAlert}>
                {plural(flaggedLines.length, 'discrepancy', 'discrepancies')}
              </Badge>
            ) : null}
          </div>
          <Button
            size="sm"
            variant="secondary"
            icon={RotateCcw}
            disabled={flagged === 0}
            onClick={() => {
              setMissing([]);
              setState(
                Object.fromEntries(
                  pending.map((l) => [
                    l.id,
                    { accepted: l.quantitySent, reason: '', note: '', photoId: null },
                  ]),
                ),
              );
            }}
          >
            Accept all as sent
          </Button>
        </div>

        {missing.length > 0 ? (
          <Banner tone="danger" className="mb-5" title="Reason and note required for flagged items">
            Complete the highlighted {plural(missing.length, 'line')} below before confirming
            receipt.
          </Banner>
        ) : null}

        <Table
          caption={
            isRequested
              ? `Items sent by ${shipment.fromLabName}`
              : `Items handed back by ${shipment.fromLabName}`
          }
        >
          <thead>
            <tr>
              <Th>Item</Th>
              <Th align="right" className="w-[104px]">
                Expected
              </Th>
              <Th align="right" className="w-[132px]">
                Accepted
              </Th>
              <Th align="right" className="w-[104px]">
                Flagged
              </Th>
            </tr>
          </thead>
          <tbody>
            {pending.map((l, idx) => {
              const s = line(l.id);
              const flag = l.quantitySent - s.accepted;
              const hasDiscrepancy = flag > 0;
              const incomplete = missing.includes(l.id);
              const reasonInvalid = incomplete && !s.reason;
              const noteInvalid = incomplete && !s.note.trim();
              const isLast = idx === pending.length - 1;
              const reasonId = `flag-reason-${l.id}`;
              const noteId = `flag-note-${l.id}`;
              const errorTargetId = reasonInvalid ? reasonId : noteId;
              const rowTint = incomplete
                ? 'bg-coral/20'
                : hasDiscrepancy
                  ? 'bg-apricot/20'
                  : undefined;

              return (
                <FragmentRow
                  key={l.id}
                  line={l}
                  state={s}
                  flag={flag}
                  hasDiscrepancy={hasDiscrepancy}
                  incomplete={incomplete}
                  reasonInvalid={reasonInvalid}
                  noteInvalid={noteInvalid}
                  isLast={isLast}
                  reasonId={reasonId}
                  noteId={noteId}
                  errorTargetId={errorTargetId}
                  rowTint={rowTint}
                  onUpdate={(patch) => update(l.id, patch)}
                />
              );
            })}
          </tbody>
        </Table>
      </div>

      <div className="sticky bottom-3 z-10 mt-5 flex flex-wrap items-center justify-between gap-3 rounded-[28px] border border-line bg-surface py-2 pr-2 pl-6 shadow-rail">
        <p className="text-xs text-ink-2">
          Accepted plus flagged always equals expected. A photo is optional when flagging.
        </p>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <LinkButton href="/cm/incoming">Cancel</LinkButton>
          <Button
            variant="primary"
            onClick={() => {
              const bad = pending
                .filter(
                  (l) =>
                    l.quantitySent - line(l.id).accepted > 0 &&
                    (!line(l.id).reason || !line(l.id).note.trim()),
                )
                .map((l) => l.id);
              setMissing(bad);
              if (bad.length) {
                focusFirstInvalid();
              } else {
                setConfirm(true);
              }
            }}
          >
            Accept {formatCount(accepted)}
            {flagged ? ` · Flag ${formatCount(flagged)}` : ''}
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={confirm}
        onClose={() => {
          setConfirm(false);
          cmd.reset();
        }}
        title={isRequested ? 'Receive these items?' : 'Receive this hand-back?'}
        confirmLabel={`Accept ${formatCount(accepted)}${flagged ? ` · Flag ${formatCount(flagged)}` : ''}`}
        pendingLabel="Receiving…"
        pending={cmd.pending}
        error={cmd.error}
        size={flaggedLines.length > 0 ? 'lg' : 'md'}
        onConfirm={async () => {
          const r = await cmd.run(shipment.id, {
            expectedVersion: shipment.version,
            lines: pending.map((l) => {
              const s = line(l.id);
              const f = l.quantitySent - s.accepted;
              return {
                shipmentLineId: l.id,
                quantityAccepted: s.accepted,
                quantityFlagged: f,
                ...(f
                  ? {
                      flagReason: s.reason as FlagReason,
                      flagNote: s.note.trim(),
                      ...(s.photoId ? { flagPhotoId: s.photoId } : {}),
                    }
                  : {}),
              };
            }),
          });
          if (r.ok) {
            setConfirm(false);
            setDone(r.data);
            router.refresh();
          }
        }}
      >
        <p className="text-sm text-ink-2">
          Confirm receipt for <span className="font-medium text-ink">{shipment.fromLabName}</span> (
          <span className="tabular">{units(totalExpected)}</span> expected).
        </p>
        {accepted ? (
          <ChangeSummary
            rows={[
              [
                'Accepted',
                <span key="a" className="flex flex-wrap items-center gap-1.5">
                  <span className="tabular font-medium text-ink">{units(accepted)}:</span>{' '}
                  <Change
                    from={<StatusBadge status="IN_TRANSIT" />}
                    to={<StatusBadge status="WITH_CENTRAL_MANAGER" />}
                  />
                </span>,
              ],
              ['Responsible', <Change key="r" from={shipment.senderName} to="you" />],
            ]}
          />
        ) : null}
        {flagged ? (
          <>
            <ChangeSummary
              rows={[
                [
                  'Flagged',
                  <span key="f" className="flex flex-wrap items-center gap-1.5">
                    <span className="tabular font-medium text-danger-fg">{units(flagged)}:</span>{' '}
                    <Change
                      from={<StatusBadge status="IN_TRANSIT" />}
                      to={<StatusBadge status="FLAGGED" />}
                    />
                  </span>,
                ],
                ['Responsible', `Stays with ${shipment.senderName}`],
                ['Shown in', 'Problems'],
              ]}
            />
            <div className="mt-3 rounded-2xl bg-coral/20 p-4">
              <p className="text-xs font-semibold text-danger-fg">
                Flagged breakdown ({plural(flaggedLines.length, 'line')})
              </p>
              <ul className="mt-2 space-y-2 text-xs text-ink">
                {flaggedLines.map((l) => {
                  const s = line(l.id);
                  const f = l.quantitySent - s.accepted;
                  return (
                    <li
                      key={l.id}
                      className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-t border-black/10 pt-2 first:border-t-0 first:pt-0"
                    >
                      <div className="min-w-0 flex-1">
                        <span className="font-medium text-ink">{l.itemName}</span>
                        <span className="mx-1.5 text-ink-3">·</span>
                        <span className="tabular font-semibold text-danger-fg">
                          {units(f)} ({s.reason ? FLAG_REASON_LABEL[s.reason] : ''})
                        </span>
                        <p className="mt-0.5 break-words text-ink-2">{s.note.trim()}</p>
                      </div>
                      {s.photoId ? (
                        <span className="inline-flex shrink-0 items-center gap-1 text-ink-2">
                          <Camera aria-hidden size={13} strokeWidth={1.75} />
                          Photo attached
                        </span>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </div>
          </>
        ) : null}
      </ConfirmDialog>
    </div>
  );
}

function FragmentRow({
  line,
  state,
  flag,
  hasDiscrepancy,
  incomplete,
  reasonInvalid,
  noteInvalid,
  isLast,
  reasonId,
  noteId,
  errorTargetId,
  rowTint,
  onUpdate,
}: {
  line: ShipmentLineView;
  state: LineState;
  flag: number;
  hasDiscrepancy: boolean;
  incomplete: boolean;
  reasonInvalid: boolean;
  noteInvalid: boolean;
  isLast: boolean;
  reasonId: string;
  noteId: string;
  errorTargetId: string;
  rowTint?: string;
  onUpdate: (patch: Partial<LineState>) => void;
}) {
  return (
    <>
      <Tr
        className={cn(
          hasDiscrepancy && 'hover:[&>td]:bg-apricot/20!',
          incomplete && 'hover:[&>td]:bg-coral/20!',
        )}
      >
        <Td
          className={cn(
            rowTint,
            hasDiscrepancy && 'border-b-0!',
            !hasDiscrepancy && isLast && 'border-b-0!',
          )}
        >
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-medium text-ink">{line.itemName}</span>
            {hasDiscrepancy ? (
              <Badge tone={incomplete ? 'danger' : 'warning'} icon={TriangleAlert}>
                Discrepancy
              </Badge>
            ) : null}
          </div>
          {line.serialOrTag ? <Sub mono>{line.serialOrTag}</Sub> : null}
        </Td>
        <Td
          align="right"
          className={cn(
            'text-ink-2!',
            rowTint,
            hasDiscrepancy && 'border-b-0!',
            !hasDiscrepancy && isLast && 'border-b-0!',
          )}
        >
          {formatCount(line.quantitySent)}
        </Td>
        <Td
          align="right"
          className={cn(
            'py-2.5',
            rowTint,
            hasDiscrepancy && 'border-b-0!',
            !hasDiscrepancy && isLast && 'border-b-0!',
          )}
        >
          <QuantityInput
            aria-label={`Accepted quantity of ${line.itemName}, ${line.quantitySent} expected`}
            min={0}
            max={line.quantitySent}
            value={state.accepted}
            onChange={(e) =>
              onUpdate({
                accepted: Math.max(
                  0,
                  Math.min(line.quantitySent, Math.floor(Number(e.target.value) || 0)),
                ),
              })
            }
          />
        </Td>
        <Td
          align="right"
          className={cn(
            rowTint,
            hasDiscrepancy ? 'font-semibold text-danger-fg!' : 'text-ink-3!',
            hasDiscrepancy && 'border-b-0!',
            !hasDiscrepancy && isLast && 'border-b-0!',
          )}
        >
          {formatCount(flag)}
        </Td>
      </Tr>

      {hasDiscrepancy ? (
        <tr className={incomplete ? 'bg-coral/20' : 'bg-apricot/20'}>
          <td
            colSpan={4}
            className={cn('border-b border-line px-4 pt-1 pb-4', isLast && 'border-b-0!')}
          >
            <div className="min-w-0 rounded-2xl bg-surface p-5">
              <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-[200px_minmax(0,1fr)]">
                <div className="min-w-0">
                  <label htmlFor={reasonId} className="mb-1.5 block text-xs font-medium text-ink-2">
                    Flag reason{' '}
                    <span className="text-danger-fg" aria-hidden>
                      *
                    </span>
                  </label>
                  <Select
                    id={reasonId}
                    aria-invalid={reasonInvalid || undefined}
                    aria-describedby={reasonInvalid ? `${errorTargetId}-error` : undefined}
                    value={state.reason}
                    onChange={(e) => onUpdate({ reason: e.target.value as FlagReason })}
                  >
                    <option value="">Choose reason…</option>
                    <option value="MISSING">Missing</option>
                    <option value="DAMAGED">Damaged</option>
                  </Select>
                </div>

                <div className="min-w-0">
                  <label htmlFor={noteId} className="mb-1.5 block text-xs font-medium text-ink-2">
                    Note{' '}
                    <span className="text-danger-fg" aria-hidden>
                      *
                    </span>
                  </label>
                  <TextInput
                    id={noteId}
                    aria-invalid={noteInvalid || undefined}
                    aria-describedby={noteInvalid ? `${errorTargetId}-error` : undefined}
                    placeholder="Describe what is missing or damaged"
                    maxLength={500}
                    value={state.note}
                    onChange={(e) => onUpdate({ note: e.target.value })}
                  />
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-xs font-medium text-ink-2">
                    Photo evidence <span className="font-normal text-ink-3">(Optional)</span>
                  </span>
                  <PhotoInput
                    label={`photo of flagged ${line.itemName}`}
                    onChange={(photoId) => onUpdate({ photoId })}
                  />
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    onUpdate({ accepted: line.quantitySent, reason: '', note: '', photoId: null })
                  }
                >
                  Match expected
                </Button>
              </div>

              {incomplete ? (
                <div className="mt-4">
                  <FieldError id={errorTargetId}>
                    Choose a reason and add a note for the {units(flag)} flagged.
                  </FieldError>
                </div>
              ) : null}
            </div>
          </td>
        </tr>
      ) : null}
    </>
  );
}
