'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { StockRow } from '@/contracts';
import { formatCount } from '@/client/format';
import { canSendToLab } from '@/client/presenters';
import { Responsible } from '@/components/domain/Responsible';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { Button, LinkButton } from '@/components/ui/Button';
import { Sub, Table, Td, Th, Tr } from '@/components/ui/Table';

/**
 * Stock table (S-04). Only rows With Central Manager can be selected, for Send to lab.
 * Every row shows status and responsible person, so the holder is visible from the list (FR-19).
 */
export function StockTable({ rows, caption }: { rows: StockRow[]; caption: string }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const selectable = rows.filter(canSendToLab);
  const chosen = rows.filter((r) => selected.has(r.allocationId));
  const allChosen = selectable.length > 0 && selectable.every((r) => selected.has(r.allocationId));
  const toggle = (id: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <>
      {chosen.length ? (
        <div
          role="status"
          className="mb-3 flex items-center gap-3 rounded-md border border-info-line bg-accent-subtle px-3 py-2 text-sm"
        >
          <strong className="font-semibold">{chosen.length} selected</strong>
          <span className="text-ink-2">
            {formatCount(chosen.reduce((s, r) => s + r.quantity, 0))} units at the central store
          </span>
          <LinkButton
            size="sm"
            variant="primary"
            className="ml-auto"
            href={`/cm/send?alloc=${chosen.map((r) => r.allocationId).join(',')}`}
          >
            Send to lab
          </LinkButton>
          <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
            Clear
          </Button>
        </div>
      ) : null}
      <Table caption={caption}>
        <thead>
          <tr>
            <Th className="w-9 pr-0">
              <input
                type="checkbox"
                aria-label="Select all items at the central store on this page"
                disabled={!selectable.length}
                checked={allChosen}
                onChange={() =>
                  setSelected(
                    allChosen ? new Set() : new Set(selectable.map((r) => r.allocationId)),
                  )
                }
                className="size-4 accent-accent"
              />
            </Th>
            <Th>Item</Th>
            <Th align="right">Qty</Th>
            <Th>Status</Th>
            <Th>Lab</Th>
            <Th>Responsible</Th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <Tr key={r.allocationId}>
              <Td className="w-9 pr-0">
                {canSendToLab(r) ? (
                  <input
                    type="checkbox"
                    aria-label={`Select ${r.name}${r.serialOrTag ? ` ${r.serialOrTag}` : ''}`}
                    checked={selected.has(r.allocationId)}
                    onChange={() => toggle(r.allocationId)}
                    className="size-4 accent-accent"
                  />
                ) : null}
              </Td>
              <Td>
                <Link href={`/cm/items/${r.itemId}`} className="text-accent hover:underline">
                  {r.name}
                </Link>
                {r.serialOrTag ? <Sub mono>{r.serialOrTag}</Sub> : null}
              </Td>
              <Td align="right">{formatCount(r.quantity)}</Td>
              <Td>
                <StatusBadge status={r.status} />
              </Td>
              <Td>
                {r.lab ? (
                  <>
                    {r.status === 'IN_TRANSIT' && r.responsible.role === 'CENTRAL_MANAGER' ? (
                      <span className="text-ink-3">To </span>
                    ) : null}
                    {r.lab.name}
                  </>
                ) : (
                  <span className="text-ink-2">Central store</span>
                )}
              </Td>
              <Td>
                <Responsible person={r.responsible} status={r.status} />
              </Td>
            </Tr>
          ))}
        </tbody>
      </Table>
    </>
  );
}
