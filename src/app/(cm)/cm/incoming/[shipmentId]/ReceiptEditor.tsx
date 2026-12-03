'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { FlagReason } from '@/contracts';
import { receiveShipment } from '@/data-access/client';
import type { ReceiveResult, ShipmentLineView } from '@/data-access/views';
import { formatCount, units } from '@/client/format';
import { useCommand } from '@/client/use-command';
import { PhotoInput } from '@/components/domain/PhotoInput';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { Banner } from '@/components/ui/Banner';
import { Button, LinkButton } from '@/components/ui/Button';
import { Change, ChangeSummary } from '@/components/ui/ChangeSummary';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { QuantityInput, Select, TextInput } from '@/components/ui/Field';
import { Sub, Table, Td, Th, Tr } from '@/components/ui/Table';

interface LineState {
  accepted: number;
  reason: FlagReason | '';
  note: string;
  photoId: string | null;
}

/**
 * Receive a hand-back (FR-09; design S-07; INTERACTION_PATTERNS 2.14). For each item: how many arrived.
 * The rest are flagged (reason + note required, photo optional). Accepted + flagged always equals sent.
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
  const update = (id: string, patch: Partial<LineState>) =>
    setState((s) => ({ ...s, [id]: { ...(s[id] as LineState), ...patch } }));
  const accepted = pending.reduce((s, l) => s + line(l.id).accepted, 0);
  const flagged = pending.reduce((s, l) => s + (l.quantitySent - line(l.id).accepted), 0);

  if (done) {
    return (
      <div
        tabIndex={-1}
        ref={(el) => el?.focus()}
        className="max-w-[720px] rounded-md border border-line bg-surface p-5 focus:outline-none"
      >
        <h2 className="text-lg font-semibold text-success-fg">
          Received: {formatCount(done.accepted)} accepted
          {done.flagged ? `, ${formatCount(done.flagged)} flagged` : ''}
        </h2>
        <p className="mt-1 mb-3 text-ink-2">
          Accepted items are With Central Manager and you are now responsible for them.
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
        <div className="flex gap-2">
          {done.lab && shipment.kind !== 'REQUESTED' ? (
            <LinkButton variant="primary" href={`/cm/labs/${done.lab.id}`}>
              View {done.lab.name}
            </LinkButton>
          ) : null}
          <LinkButton href="/cm/incoming">Back to Incoming</LinkButton>
        </div>
      </div>
    );
  }

  // Nothing left to receive (opened later, or another session received it first): show what the database says.
  if (pending.length === 0) {
    const acc = shipment.lines.reduce((n, l) => n + l.quantityAccepted, 0);
    const flg = shipment.lines.reduce((n, l) => n + l.quantityFlagged, 0);
    return (
      <Banner
        tone="info"
        title={
          shipment.kind === 'REQUESTED'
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
    );
  }

  return (
    <>
      <div className="mb-3 flex justify-end">
        <Button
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
      <Table
        caption={
          shipment.kind === 'REQUESTED'
            ? `Items sent by ${shipment.fromLabName}`
            : `Items handed back by ${shipment.fromLabName}`
        }
      >
        <thead>
          <tr>
            <Th>Item</Th>
            <Th align="right">Sent</Th>
            <Th align="right">Accepted</Th>
            <Th align="right">Flagged</Th>
            <Th className="w-[46%]">Details for flagged items</Th>
          </tr>
        </thead>
        <tbody>
          {pending.map((l) => {
            const s = line(l.id);
            const flag = l.quantitySent - s.accepted;
            const incomplete = missing.includes(l.id);
            return (
              <Tr key={l.id}>
                <Td>
                  {l.itemName}
                  {l.serialOrTag ? <Sub mono>{l.serialOrTag}</Sub> : null}
                </Td>
                <Td align="right">{formatCount(l.quantitySent)}</Td>
                <Td align="right" className="py-1.5">
                  <QuantityInput
                    aria-label={`Accepted quantity of ${l.itemName}, ${l.quantitySent} sent`}
                    min={0}
                    max={l.quantitySent}
                    value={s.accepted}
                    onChange={(e) =>
                      update(l.id, {
                        accepted: Math.max(
                          0,
                          Math.min(l.quantitySent, Math.floor(Number(e.target.value) || 0)),
                        ),
                      })
                    }
                  />
                </Td>
                <Td align="right" className={flag ? 'font-semibold text-danger-fg' : ''}>
                  {formatCount(flag)}
                </Td>
                <Td className="py-2">
                  {flag ? (
                    <div className="grid grid-cols-[120px_1fr] gap-2">
                      <Select
                        aria-label={`Reason for flagged ${l.itemName}`}
                        aria-invalid={incomplete && !s.reason ? true : undefined}
                        value={s.reason}
                        onChange={(e) => update(l.id, { reason: e.target.value as FlagReason })}
                      >
                        <option value="">Reason…</option>
                        <option value="MISSING">Missing</option>
                        <option value="DAMAGED">Damaged</option>
                      </Select>
                      <TextInput
                        aria-label={`Note for flagged ${l.itemName}`}
                        aria-invalid={incomplete && !s.note.trim() ? true : undefined}
                        placeholder="Note (required)"
                        maxLength={500}
                        value={s.note}
                        onChange={(e) => update(l.id, { note: e.target.value })}
                      />
                      <div className="col-span-2">
                        <PhotoInput
                          label={`photo of flagged ${l.itemName}`}
                          onChange={(photoId) => update(l.id, { photoId })}
                        />
                      </div>
                      {incomplete ? (
                        <p className="col-span-2 text-xs text-danger-fg">
                          Choose a reason and add a note for the flagged items.
                        </p>
                      ) : null}
                    </div>
                  ) : (
                    <span className="text-ink-3">—</span>
                  )}
                </Td>
              </Tr>
            );
          })}
        </tbody>
      </Table>
      <p className="mt-2 text-sm text-ink-3">
        Accepted plus flagged always equals what was sent. A photo is optional when flagging.
      </p>
      <div className="sticky bottom-0 mt-4 flex justify-end gap-2 border-t border-line bg-canvas py-3">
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
            if (!bad.length) setConfirm(true);
          }}
        >
          Accept {formatCount(accepted)}
          {flagged ? ` · Flag ${formatCount(flagged)}` : ''}
        </Button>
      </div>
      <ConfirmDialog
        open={confirm}
        onClose={() => {
          setConfirm(false);
          cmd.reset();
        }}
        title={shipment.kind === 'REQUESTED' ? 'Receive these items?' : 'Receive this hand-back?'}
        confirmLabel={`Accept ${formatCount(accepted)}${flagged ? ` · Flag ${formatCount(flagged)}` : ''}`}
        pendingLabel="Receiving…"
        pending={cmd.pending}
        error={cmd.error}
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
        {accepted ? (
          <ChangeSummary
            rows={[
              [
                'Accepted',
                <span key="a" className="flex flex-wrap items-center gap-1.5">
                  {units(accepted)}:{' '}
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
          <ChangeSummary
            rows={[
              [
                'Flagged',
                <span key="f" className="flex flex-wrap items-center gap-1.5">
                  {units(flagged)}:{' '}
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
        ) : null}
      </ConfirmDialog>
    </>
  );
}
