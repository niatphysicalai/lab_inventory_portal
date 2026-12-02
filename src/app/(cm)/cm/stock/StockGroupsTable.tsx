'use client';

import { ChevronDown, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { Fragment, useState } from 'react';
import type {
  StockAllocationView,
  StockGroupView,
  StockPlaceView,
} from '@/data-access/views-stock';
import { formatCount, formatMoney } from '@/client/format';
import { Responsible } from '@/components/domain/Responsible';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { LinkButton } from '@/components/ui/Button';
import { Sub, Table, Td, Th, Tr } from '@/components/ui/Table';

const placeName = (p: StockPlaceView) => (p.kind === 'CENTRAL' ? 'Central Store' : p.name);

function Place({ a }: { a: StockAllocationView }) {
  if (a.status === 'IN_TRANSIT' && a.from)
    return (
      <>
        <span className="block">
          <span className="text-ink-3">To </span>
          {placeName(a.place)}
        </span>
        <Sub>From {placeName(a.from)}</Sub>
      </>
    );
  return (
    <>
      <span className="block">{placeName(a.place)}</span>
      {a.status === 'RESERVED_FOR_TRANSFER' && a.to ? <Sub>For {placeName(a.to)}</Sub> : null}
    </>
  );
}

/** A move always starts from one specific allocation and place (Send is owned by the movement screens). */
function MoveAction({ a }: { a: StockAllocationView }) {
  if (a.status === 'WITH_CENTRAL_MANAGER')
    return (
      <LinkButton size="sm" href={`/cm/send?source=central&alloc=${a.allocationId}`}>
        Send to lab
      </LinkButton>
    );
  if (a.status === 'IN_LAB' && a.place.kind === 'LAB')
    return (
      <LinkButton size="sm" href={`/cm/send?type=transfer&from=${a.place.id}`}>
        Transfer
      </LinkButton>
    );
  return null;
}

function Breakdown({ group, id }: { group: StockGroupView; id: string }) {
  return (
    <div id={id} className="min-w-0 bg-canvas px-3 py-3 pl-10">
      <Table caption={`Where ${group.name} is and who is responsible`}>
        <thead>
          <tr>
            <Th align="right">Qty</Th>
            <Th>Location</Th>
            <Th>Status</Th>
            <Th>Responsible</Th>
            <Th>Serial or tag</Th>
            <Th>
              <span className="sr-only">Actions</span>
            </Th>
          </tr>
        </thead>
        <tbody>
          {group.allocations.map((a) => (
            <Tr key={a.allocationId}>
              <Td align="right">{formatCount(a.quantity)}</Td>
              <Td className="min-w-[160px]">
                <Place a={a} />
              </Td>
              <Td>
                <StatusBadge status={a.status} />
              </Td>
              <Td className="min-w-[160px]">
                {a.responsible.role === 'STUDENT' ? (
                  <Link
                    href={`/cm/students/${a.responsible.id}`}
                    className="text-accent hover:underline"
                  >
                    <Responsible person={a.responsible} status={a.status} />
                  </Link>
                ) : (
                  <Responsible person={a.responsible} status={a.status} />
                )}
              </Td>
              <Td>
                {a.serialOrTag ? (
                  <span className="font-mono text-xs">{a.serialOrTag}</span>
                ) : (
                  <span className="text-ink-3">None</span>
                )}
              </Td>
              <Td align="right" className="whitespace-nowrap">
                <span className="inline-flex items-center gap-3">
                  <MoveAction a={a} />
                  <Link
                    href={`/cm/items/${a.itemId}#history`}
                    className="text-sm text-accent hover:underline"
                  >
                    Details and history
                  </Link>
                </span>
              </Td>
            </Tr>
          ))}
        </tbody>
      </Table>
    </div>
  );
}

/**
 * Stock grouped by product (CM refinement). The product row shows totals only: no status or holder, because
 * a product can be in many places at once. Each allocation (one quantity, one status, one responsible person)
 * is listed in the expandable breakdown. Products whose serial or tag matched the search open automatically.
 */
export function StockGroupsTable({
  groups,
  filtered,
  caption,
}: {
  groups: StockGroupView[];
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
          <Th align="right">Locations</Th>
          <Th>
            <span className="sr-only">Item details</span>
          </Th>
        </tr>
      </thead>
      <tbody>
        {groups.map((g, i) => {
          const expanded = open.has(g.key);
          const panelId = `stock-group-${i}`;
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
                <Td align="right">{formatCount(g.locationCount)}</Td>
                <Td align="right" className="whitespace-nowrap">
                  {g.itemId ? (
                    <Link
                      href={`/cm/items/${g.itemId}`}
                      className="text-sm text-accent hover:underline"
                    >
                      Item details
                    </Link>
                  ) : null}
                </Td>
              </Tr>
              {expanded ? (
                <tr>
                  <td colSpan={5} className="border-b border-line p-0">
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
