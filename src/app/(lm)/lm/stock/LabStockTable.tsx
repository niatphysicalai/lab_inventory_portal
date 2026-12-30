'use client';

import { ChevronDown, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { Fragment, useState } from 'react';
import type { LabStockAllocationView, LabStockGroupView } from '@/data-access/lm/stock-views';
import { formatCount, formatMoney } from '@/client/format';
import { ItemThumbnail } from '@/components/domain/ItemThumbnail';
import { Responsible } from '@/components/domain/Responsible';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { cn } from '@/components/ui/cn';
import { TEXT_LINK } from '@/components/lm/parts';
import { Sub, Table, Td, Th, Tr } from '@/components/ui/Table';

function Movement({ a }: { a: LabStockAllocationView }) {
  if (!a.movement) return <span className="text-ink-3">At this lab</span>;
  return (
    <span className="block">
      <span className="text-ink-3">{a.movement.direction === 'FROM' ? 'From ' : 'To '}</span>
      {a.movement.place}
    </span>
  );
}

function Breakdown({ group, id }: { group: LabStockGroupView; id: string }) {
  return (
    <div id={id} className="dot-board m-1 max-w-full min-w-0 rounded-[24px] p-3 xl:m-2 xl:p-4">
      <Table
        caption={`Where ${group.name} is and who is responsible`}
        className="max-xl:[&_td]:px-3 max-xl:[&_th]:px-3"
      >
        <thead>
          <tr>
            <Th align="right">Qty</Th>
            <Th>Status</Th>
            <Th>Place</Th>
            <Th>Responsible</Th>
            <Th>Student</Th>
            <Th>Serial or tag</Th>
            <Th>
              <span className="sr-only">Item details</span>
            </Th>
          </tr>
        </thead>
        <tbody>
          {group.allocations.map((a) => (
            <Tr key={a.allocationId}>
              <Td align="right" className="text-base font-semibold">
                {formatCount(a.quantity)}
              </Td>
              <Td className="whitespace-nowrap">
                <StatusBadge status={a.status} />
              </Td>
              <Td className="min-w-[120px]">
                <Movement a={a} />
              </Td>
              <Td className="min-w-[160px]">
                <Responsible person={a.responsible} status={a.status} />
              </Td>
              <Td>{a.student ? a.student.name : <span className="text-ink-3">None</span>}</Td>
              <Td>
                {a.serialOrTag ? (
                  <span className="inline-block rounded-full bg-neutral-bg px-2.5 py-1 font-mono text-xs whitespace-nowrap text-ink">
                    {a.serialOrTag}
                  </span>
                ) : (
                  <span className="text-ink-3">None</span>
                )}
              </Td>
              <Td align="right" className="whitespace-nowrap">
                <Link href={`/lm/items/${a.itemId}#history`} className={cn(TEXT_LINK, 'text-sm')}>
                  Details and history
                </Link>
              </Td>
            </Tr>
          ))}
        </tbody>
      </Table>
    </div>
  );
}

/**
 * Stock at this lab grouped by product. The product row shows totals only; each allocation (one quantity, one
 * status, one responsible person) is in the expandable breakdown. Read-only: stock changes only through the
 * hand-over, return, receiving and shipping pages.
 */
export function LabStockTable({
  groups,
  filtered,
  caption,
}: {
  groups: LabStockGroupView[];
  filtered: boolean;
  caption: string;
}) {
  const [open, setOpen] = useState<Set<string>>(
    () => new Set(groups.filter((g) => g.matchedBySerial).map((g) => g.key)),
  );
  const toggle = (key: string) =>
    setOpen((s) => {
      const next = new Set(s);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  return (
    <Table caption={caption} className="min-w-0">
      <thead>
        <tr>
          <Th>Item</Th>
          <Th align="right">Total</Th>
          <Th align="right">Available</Th>
          <Th>
            <span className="sr-only">Item details</span>
          </Th>
        </tr>
      </thead>
      <tbody>
        {groups.map((g, i) => {
          const expanded = open.has(g.key);
          const panelId = `lm-stock-group-${i}`;
          const partial = filtered && g.matchingQuantity !== g.totalQuantity;
          return (
            <Fragment key={g.key}>
              <Tr
                className={cn(
                  '[&>td]:py-4',
                  expanded && '[&>td]:border-b-0! [&>td]:bg-brand-surface',
                )}
              >
                <Td className="min-w-[240px]">
                  <div className="flex min-w-0 items-center gap-3">
                    <ItemThumbnail src={g.imageUrl} alt={g.name} size="md" />
                    <button
                      type="button"
                      aria-expanded={expanded}
                      aria-controls={expanded ? panelId : undefined}
                      onClick={() => toggle(g.key)}
                      className="group/toggle flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left transition-colors duration-150"
                    >
                      <span
                        className={cn(
                          'grid size-8 shrink-0 place-items-center rounded-full text-ink transition-colors duration-150',
                          expanded ? 'bg-apricot' : 'bg-[#f4f5f1] group-hover/toggle:bg-sky-soft',
                        )}
                      >
                        {expanded ? (
                          <ChevronDown aria-hidden size={16} strokeWidth={1.75} />
                        ) : (
                          <ChevronRight aria-hidden size={16} strokeWidth={1.75} />
                        )}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-base font-semibold break-words text-ink transition-colors duration-150 group-hover/toggle:text-accent">
                          {g.name}
                          <span className="sr-only">
                            {expanded ? ', hide where it is' : ', show where it is'}
                          </span>
                        </span>
                        <span className="mt-0.5 block text-xs font-normal text-ink-2">
                          <span className="tabular">{formatMoney(g.unitCostPaise)} each</span>
                          {g.serialized
                            ? ` · ${formatCount(g.allocationCount)} serialized ${g.allocationCount === 1 ? 'unit' : 'units'}`
                            : ''}
                        </span>
                      </span>
                    </button>
                  </div>
                </Td>
                <Td align="right">
                  <span className="text-lg font-semibold tracking-[-0.03em] text-ink">
                    {formatCount(g.totalQuantity)}
                  </span>
                  {partial ? (
                    <Sub>
                      matching {formatCount(g.matchingQuantity)} of {formatCount(g.totalQuantity)}
                    </Sub>
                  ) : null}
                </Td>
                <Td align="right">
                  <span
                    className={cn(
                      'inline-block min-w-11 rounded-full px-3 py-1 text-center text-sm font-semibold',
                      g.availableQuantity > 0 ? 'bg-sage/65 text-ink' : 'bg-neutral-bg text-ink-2',
                    )}
                  >
                    {formatCount(g.availableQuantity)}
                  </span>
                </Td>
                <Td align="right" className="whitespace-nowrap">
                  {g.itemId ? (
                    <Link href={`/lm/items/${g.itemId}`} className={cn(TEXT_LINK, 'text-sm')}>
                      Item details
                    </Link>
                  ) : null}
                </Td>
              </Tr>
              {expanded ? (
                <tr className="last:[&>td]:border-b-0">
                  <td colSpan={4} className="border-b border-line bg-brand-surface p-0 pb-1">
                    <Breakdown group={g} id={panelId} />
                  </td>
                </tr>
              ) : null}
            </Fragment>
          );
        })}
      </tbody>
    </Table>
  );
}
