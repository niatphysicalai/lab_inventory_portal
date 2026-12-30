'use client';

import { PackageCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { prepareCentralRequest } from '@/data-access/lm-client/movement';
import type { CentralRequestLineView, InLabStockLineView } from '@/data-access/views-lm-movement';
import { formatCount, units } from '@/client/format';
import { useCommand } from '@/client/use-command';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { BUTTON_BAR, CARD, IconTile } from '@/components/lm/parts';
import { cn } from '@/components/ui/cn';
import { Banner } from '@/components/ui/Banner';
import { Button, LinkButton } from '@/components/ui/Button';
import { Change, ChangeSummary } from '@/components/ui/ChangeSummary';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Field, QuantityInput, Textarea } from '@/components/ui/Field';
import { Sub, Table, Td, Th, Tr } from '@/components/ui/Table';

/** Splits a quantity over the In lab stock lines of one item, in order (never more than each holds). */
function pickFrom(lines: InLabStockLineView[], quantity: number) {
  const picks: { allocationId: string; expectedVersion: number; quantity: number }[] = [];
  let left = quantity;
  for (const l of lines) {
    if (left <= 0) break;
    const take = Math.min(left, l.quantity);
    picks.push({ allocationId: l.allocationId, expectedVersion: l.version, quantity: take });
    left -= take;
  }
  return picks;
}

/**
 * Prepare step (D-030 T-14). For each item asked for: how many to send (up to what was asked and what is In lab).
 * Fewer than asked needs a note for the Central Manager. One confirmation shows the change before it happens.
 */
export function PrepareForm({
  request,
  stock,
}: {
  request: { id: string; version: number; lines: CentralRequestLineView[] };
  stock: InLabStockLineView[];
}) {
  const router = useRouter();
  const inLab = (itemId: string) => stock.filter((s) => s.itemId === itemId);
  const available = (itemId: string) => inLab(itemId).reduce((n, s) => n + s.quantity, 0);
  const [qty, setQty] = useState<Record<string, number>>(() =>
    Object.fromEntries(
      request.lines.map((l) => [l.itemId, Math.min(l.quantity, available(l.itemId))]),
    ),
  );
  const [note, setNote] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [done, setDone] = useState<{ shipmentId: string; units: number } | null>(null);
  const cmd = useCommand(prepareCentralRequest);

  const asked = request.lines.reduce((n, l) => n + l.quantity, 0);
  const chosen = request.lines.reduce((n, l) => n + (qty[l.itemId] ?? 0), 0);
  const short = chosen < asked;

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
          Prepared: {units(done.units)} Reserved for transfer
        </h2>
        <p className="mt-1.5 mb-5 text-sm text-ink-2">
          You are still responsible for them. Mark them as shipped when they leave the campus.
        </p>
        <LinkButton variant="primary" href={`/lm/to-ship/${done.shipmentId}`}>
          Go to To ship
        </LinkButton>
      </div>
    );
  }

  return (
    <>
      <Table caption="Items to prepare">
        <thead>
          <tr>
            <Th>Item</Th>
            <Th align="right">Asked for</Th>
            <Th align="right">In lab now</Th>
            <Th align="right">Send</Th>
          </tr>
        </thead>
        <tbody>
          {request.lines.map((l) => {
            const max = Math.min(l.quantity, available(l.itemId));
            return (
              <Tr key={l.itemId}>
                <Td className="py-3.5! font-semibold">
                  {l.itemName}
                  {l.serialOrTag ? <Sub mono>{l.serialOrTag}</Sub> : null}
                  {available(l.itemId) < l.quantity ? (
                    <Sub>Only {formatCount(available(l.itemId))} In lab</Sub>
                  ) : null}
                </Td>
                <Td align="right" className="text-base font-semibold">
                  {formatCount(l.quantity)}
                </Td>
                <Td align="right">
                  <span
                    className={cn(
                      'inline-block min-w-11 rounded-full px-3 py-1 text-center font-semibold',
                      available(l.itemId) < l.quantity ? 'bg-apricot/75' : 'bg-sage/65',
                    )}
                  >
                    {formatCount(available(l.itemId))}
                  </span>
                </Td>
                <Td align="right" className="py-2!">
                  <QuantityInput
                    aria-label={`How many ${l.itemName} to send, up to ${max}`}
                    min={0}
                    max={max}
                    value={qty[l.itemId] ?? 0}
                    onChange={(e) =>
                      setQty((s) => ({
                        ...s,
                        [l.itemId]: Math.max(
                          0,
                          Math.min(max, Math.floor(Number(e.target.value) || 0)),
                        ),
                      }))
                    }
                  />
                </Td>
              </Tr>
            );
          })}
        </tbody>
      </Table>
      <p className="mt-3 px-1 text-sm text-ink-2">
        Only items that are In lab can be sent. Items with students or reserved for a student or a
        transfer are never included.
      </p>

      {short ? (
        <div className={cn(CARD, 'mt-5 p-5 pb-2 sm:px-6')}>
          <Field
            id="shortfall-note"
            label={`Why you are sending ${formatCount(chosen)} of ${formatCount(asked)}`}
            help="Required. The Central Manager sees this note and can ask again later."
          >
            <Textarea
              id="shortfall-note"
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </Field>
        </div>
      ) : null}

      {problem ? <Banner tone="warning" title={problem} className="mt-4" /> : null}

      <div className={BUTTON_BAR}>
        <Button
          variant="primary"
          onClick={() => {
            if (chosen < 1) return setProblem('Choose at least one item to send.');
            if (short && !note.trim())
              return setProblem('You are sending fewer than asked. Write a short note saying why.');
            setProblem(null);
            setConfirm(true);
          }}
        >
          Prepare {units(chosen)}
        </Button>
      </div>

      <ConfirmDialog
        open={confirm}
        onClose={() => {
          setConfirm(false);
          cmd.reset();
        }}
        title="Prepare these items for the Central Store?"
        confirmLabel={`Prepare ${units(chosen)}`}
        pendingLabel="Preparing…"
        pending={cmd.pending}
        error={cmd.error}
        onConfirm={async () => {
          const picks = request.lines.flatMap((l) => pickFrom(inLab(l.itemId), qty[l.itemId] ?? 0));
          const r = await cmd.run(request.id, {
            expectedVersion: request.version,
            picks,
            ...(short ? { shortfallNote: note.trim() } : {}),
          });
          if (r.ok) {
            setConfirm(false);
            setDone({ shipmentId: r.data.shipment.id, units: chosen });
            router.refresh();
          }
        }}
      >
        <ChangeSummary
          rows={[
            [
              'Items',
              <span key="i" className="block">
                {request.lines
                  .filter((l) => (qty[l.itemId] ?? 0) > 0)
                  .map((l) => (
                    <span key={l.itemId} className="block">
                      {formatCount(qty[l.itemId] ?? 0)} × {l.itemName}
                    </span>
                  ))}
              </span>,
            ],
            [
              'Status',
              <Change
                key="s"
                from={<StatusBadge status="IN_LAB" />}
                to={<StatusBadge status="RESERVED_FOR_TRANSFER" />}
              />,
            ],
            ['Responsible', 'Stays with you until the Central Manager accepts'],
            ...(short
              ? ([['Partly sent', `${formatCount(chosen)} of ${formatCount(asked)}`]] as [
                  string,
                  string,
                ][])
              : []),
          ]}
        />
      </ConfirmDialog>
    </>
  );
}
