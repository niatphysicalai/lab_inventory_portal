'use client';

import { PackageCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { FlagReason } from '@/contracts';
import { receiveShipment } from '@/data-access/lm-client/movement';
import type { ReceiveResult, ShipmentLineView } from '@/data-access/views';
import { formatCount, units } from '@/client/format';
import { useCommand } from '@/client/use-command';
import { PhotoInput } from '@/components/domain/PhotoInput';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { COMPACT_TABLE, BUTTON_BAR, IconTile } from '@/components/lm/parts';
import { Banner } from '@/components/ui/Banner';
import { Button, LinkButton } from '@/components/ui/Button';
import { Change, ChangeSummary } from '@/components/ui/ChangeSummary';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { QuantityInput, Select, TextInput } from '@/components/ui/Field';
import { cn } from '@/components/ui/cn';
import { Sub, Table, Td, Th, Tr } from '@/components/ui/Table';

interface LineState {
  now: boolean;
  accepted: number;
  reason: FlagReason | '';
  note: string;
  photoId: string | null;
}

/**
 * Lab Manager receipt (FR-09, FR-11; shared receipt service). For each item line received now: how many arrived
 * (accepted, → In lab, you become responsible); the rest are flagged (reason and note required, photo optional;
 * the sender stays responsible). Accepted + flagged always equals what was sent on that line. Lines left for later
 * stay In transit.
 */
export function LmReceiptEditor({
  shipment,
}: {
  shipment: {
    id: string;
    version: number;
    fromName: string;
    senderName: string;
    lines: ShipmentLineView[];
  };
}) {
  const router = useRouter();
  const pending = shipment.lines.filter((l) => !l.receivedAt);
  const initial = () =>
    Object.fromEntries(
      pending.map((l) => [
        l.id,
        { now: true, accepted: l.quantitySent, reason: '', note: '', photoId: null } as LineState,
      ]),
    );
  const [state, setState] = useState<Record<string, LineState>>(initial);
  const [missing, setMissing] = useState<string[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [done, setDone] = useState<ReceiveResult | null>(null);
  const cmd = useCommand(receiveShipment);
  const line = (id: string) => state[id] as LineState;
  const update = (id: string, patch: Partial<LineState>) =>
    setState((s) => ({ ...s, [id]: { ...(s[id] as LineState), ...patch } }));
  const chosen = pending.filter((l) => line(l.id).now);
  const accepted = chosen.reduce((s, l) => s + line(l.id).accepted, 0);
  const flagged = chosen.reduce((s, l) => s + (l.quantitySent - line(l.id).accepted), 0);
  const later = pending.length - chosen.length;
  const label = `Accept ${formatCount(accepted)}${flagged ? ` · Flag ${formatCount(flagged)}` : ''}`;

  if (done) {
    return (
      <div
        tabIndex={-1}
        ref={(el) => el?.focus()}
        className="max-w-[760px] rounded-lg border border-line bg-surface p-6 shadow-card focus:outline-none"
      >
        <IconTile className="mb-4 size-11 bg-sage">
          <PackageCheck strokeWidth={1.75} />
        </IconTile>
        <h2 className="text-xl font-semibold tracking-[-0.025em] text-ink">
          Received: {formatCount(done.accepted)} accepted
          {done.flagged ? `, ${formatCount(done.flagged)} flagged` : ''}
        </h2>
        <p className="mt-1.5 mb-5 text-sm text-ink-2">
          Accepted items are In lab and you are now responsible for them.
          {done.flagged
            ? ` Flagged items stay with ${shipment.senderName} and the Central Manager sees them in Problems.`
            : ''}
          {done.shipmentCompleted ? '' : ' The other items are still In transit.'}
        </p>
        <LinkButton variant="primary" href="/lm/incoming">
          Back to Incoming
        </LinkButton>
      </div>
    );
  }

  if (pending.length === 0) {
    const acc = shipment.lines.reduce((n, l) => n + l.quantityAccepted, 0);
    const flg = shipment.lines.reduce((n, l) => n + l.quantityFlagged, 0);
    return (
      <Banner
        tone="info"
        title="These items have already been received."
        actions={
          <LinkButton size="sm" href="/lm/incoming">
            Back to Incoming
          </LinkButton>
        }
      >
        {formatCount(acc)} accepted{flg ? `, ${formatCount(flg)} flagged` : ''}.
      </Banner>
    );
  }

  return (
    <>
      <Table caption={`Items sent from ${shipment.fromName}`} className={COMPACT_TABLE}>
        <thead>
          <tr>
            <Th>Receive now</Th>
            <Th>Item</Th>
            <Th align="right">Sent</Th>
            <Th align="right">Accepted</Th>
            <Th align="right">Flagged</Th>
            <Th className="w-[40%]">Details for flagged items</Th>
          </tr>
        </thead>
        <tbody>
          {pending.map((l) => {
            const s = line(l.id);
            const flag = s.now ? l.quantitySent - s.accepted : 0;
            const incomplete = missing.includes(l.id);
            return (
              <Tr
                key={l.id}
                className={cn(
                  incomplete
                    ? '[&>td]:bg-coral/20 hover:[&>td]:bg-coral/20!'
                    : flag
                      ? '[&>td]:bg-apricot/20 hover:[&>td]:bg-apricot/20!'
                      : '',
                )}
              >
                <Td className="py-4! align-top!">
                  <input
                    type="checkbox"
                    className="size-5 cursor-pointer accent-ink"
                    aria-label={`Receive ${l.itemName} now`}
                    checked={s.now}
                    onChange={(e) => update(l.id, { now: e.target.checked })}
                  />
                </Td>
                <Td className="min-w-[120px] lg:min-w-[160px] py-4! align-top! font-semibold">
                  {l.itemName}
                  {l.serialOrTag ? <Sub mono>{l.serialOrTag}</Sub> : null}
                  {!s.now ? <Sub>Left for later: stays In transit</Sub> : null}
                </Td>
                <Td align="right" className="py-4! align-top! text-base font-semibold">
                  {formatCount(l.quantitySent)}
                </Td>
                <Td align="right" className="py-2! align-top!">
                  <QuantityInput
                    aria-label={`Accepted quantity of ${l.itemName}, ${l.quantitySent} sent`}
                    min={0}
                    max={l.quantitySent}
                    disabled={!s.now}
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
                <Td
                  align="right"
                  className={cn(
                    'py-4! align-top! text-base font-semibold',
                    flag ? 'text-danger-fg!' : 'text-ink-3!',
                  )}
                >
                  {formatCount(flag)}
                </Td>
                <Td className="min-w-[210px] lg:min-w-[300px] py-2! align-top!">
                  {flag ? (
                    <div className="grid gap-2 lg:grid-cols-[130px_minmax(0,1fr)]">
                      <Select
                        className="bg-surface!"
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
                      <div className="lg:col-span-2">
                        <PhotoInput
                          label={`photo of flagged ${l.itemName}`}
                          onChange={(photoId) => update(l.id, { photoId })}
                        />
                      </div>
                      {incomplete ? (
                        <p className="lg:col-span-2 text-xs text-danger-fg">
                          Choose Missing or Damaged and write a note for the flagged items.
                        </p>
                      ) : null}
                    </div>
                  ) : (
                    <span className="block pt-2 text-ink-3">—</span>
                  )}
                </Td>
              </Tr>
            );
          })}
        </tbody>
      </Table>
      <p className="mt-3 px-1 text-sm text-ink-2">
        For each item you receive now, accepted plus flagged equals what was sent. A photo is
        optional when flagging. Untick an item to receive it later.
      </p>
      {problem ? <Banner tone="warning" title={problem} className="mt-4" /> : null}
      <div className={BUTTON_BAR}>
        <Button
          variant="primary"
          onClick={() => {
            if (!chosen.length) {
              setProblem('Tick at least one item to receive now.');
              return;
            }
            const bad = chosen
              .filter(
                (l) =>
                  l.quantitySent - line(l.id).accepted > 0 &&
                  (!line(l.id).reason || !line(l.id).note.trim()),
              )
              .map((l) => l.id);
            setMissing(bad);
            setProblem(
              bad.length ? 'Some flagged items need a reason and a note. See the table.' : null,
            );
            if (!bad.length) setConfirm(true);
          }}
        >
          {label}
        </Button>
      </div>
      <ConfirmDialog
        open={confirm}
        onClose={() => {
          setConfirm(false);
          cmd.reset();
        }}
        title="Receive these items?"
        confirmLabel={label}
        pendingLabel="Receiving…"
        pending={cmd.pending}
        error={cmd.error}
        onConfirm={async () => {
          const r = await cmd.run(shipment.id, {
            expectedVersion: shipment.version,
            lines: chosen.map((l) => {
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
                    to={<StatusBadge status="IN_LAB" />}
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
              ['Shown to', 'The Central Manager, in Problems'],
            ]}
          />
        ) : null}
        {later ? (
          <p className="mt-3 text-sm text-ink-2">
            {later === 1 ? '1 item line stays' : `${later} item lines stay`} In transit for later.
          </p>
        ) : null}
      </ConfirmDialog>
    </>
  );
}
