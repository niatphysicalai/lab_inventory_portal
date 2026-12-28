'use client';

import { ChevronDown, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { Fragment, useState } from 'react';
import type { LabStockAllocationView, LabStockGroupView } from '@/data-access/lm/stock-views';
import { formatCount, formatMoney } from '@/client/format';
import { ItemThumbnail } from '@/components/domain/ItemThumbnail';
import { Responsible } from '@/components/domain/Responsible';
import { StatusBadge } from '@/components/domain/StatusBadge';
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
    <div id={id} className="min-w-0 bg-canvas px-3 py-3 pl-10">
      <Table caption={`Where ${group.name} is and who is responsible`}>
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
              <Td align="right">{formatCount(a.quantity)}</Td>
              <Td>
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
                  <span className="font-mono text-xs">{a.serialOrTag}</span>
                ) : (
                  <span className="text-ink-3">None</span>
                )}
              </Td>
              <Td align="right" className="whitespace-nowrap">
                <Link
                  href={`/lm/items/${a.itemId}#history`}
                  className="text-sm text-accent hover:underline"
                >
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
              <Tr>
                <Td className="min-w-[240px]">
                  <button
                    type="button"
                    aria-expanded={expanded}
                    aria-controls={expanded ? panelId : undefined}
                    onClick={() => toggle(g.key)}
                    className="flex items-start gap-1.5 text-left font-medium hover:text-accent"
                  >
                    {expanded ? (
                      <ChevronDown aria-hidden size={16} strokeWidth={1.5} className="mt-0.5" />
                    ) : (
                      <ChevronRight aria-hidden size={16} strokeWidth={1.5} className="mt-0.5" />
                    )}
                    <ItemThumbnail src={g.imageUrl} alt={g.name} size="sm" />
                    <span>
                      {g.name}
                      <span className="sr-only">
                        {expanded ? ', hide where it is' : ', show where it is'}
                      </span>
                    </span>
                  </button>
                  <span className="block pl-[22px]">
                    <Sub>
                      {formatMoney(g.unitCostPaise)} each
                      {g.serialized
                        ? ` · ${formatCount(g.allocationCount)} serialized ${g.allocationCount === 1 ? 'unit' : 'units'}`
                        : ''}
                    </Sub>
                  </span>
                </Td>
                <Td align="right">
                  {formatCount(g.totalQuantity)}
                  {partial ? (
                    <Sub>
                      matching {formatCount(g.matchingQuantity)} of {formatCount(g.totalQuantity)}
                    </Sub>
                  ) : null}
                </Td>
                <Td align="right">{formatCount(g.availableQuantity)}</Td>
                <Td align="right" className="whitespace-nowrap">
                  {g.itemId ? (
                    <Link
                      href={`/lm/items/${g.itemId}`}
                      className="text-sm text-accent hover:underline"
                    >
                      Item details
                    </Link>
                  ) : null}
                </Td>
              </Tr>
              {expanded ? (
                <tr>
                  <td colSpan={4} className="border-b border-line p-0">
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
