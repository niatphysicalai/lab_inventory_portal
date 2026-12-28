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
import { ItemThumbnail } from '@/components/domain/ItemThumbnail';
import { Responsible } from '@/components/domain/Responsible';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { LinkButton } from '@/components/ui/Button';
import { cn } from '@/components/ui/cn';
import { Sub, Table, Td, Th, Tr } from '@/components/ui/Table';

const placeName = (p: StockPlaceView) => (p.kind === 'CENTRAL' ? 'Central Store' : p.name);

function Place({ a }: { a: StockAllocationView }) {
  if (a.status === 'IN_TRANSIT' && a.from)
    return (
      <>
        <span className="block font-medium text-ink">
          <span className="font-normal text-ink-3">To </span>
          {placeName(a.place)}
        </span>
        <Sub>From {placeName(a.from)}</Sub>
      </>
    );
  return (
    <>
      <span className="block font-medium text-ink">{placeName(a.place)}</span>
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
  const entryCount = group.allocations.length;
  return (
    <div
      id={id}
      className="max-w-full min-w-0 border-l-2 border-accent-bright bg-brand-surface px-3 py-3 sm:px-4 sm:pl-9"
    >
      <div className="mb-2 flex min-w-0 flex-wrap items-center justify-between gap-2 text-xs text-ink-3">
        <span className="tabular font-medium text-ink-2">
          Allocation breakdown · {formatCount(entryCount)} {entryCount === 1 ? 'entry' : 'entries'}{' '}
          across {formatCount(group.locationCount)}{' '}
          {group.locationCount === 1 ? 'location' : 'locations'}
        </span>
      </div>
      <Table caption={`Where ${group.name} is and who is responsible`} className="shadow-none">
        <thead>
          <tr>
            <Th align="right" className="h-9">
              Qty
            </Th>
            <Th className="h-9">Location</Th>
            <Th className="h-9">Status</Th>
            <Th className="h-9">Responsible</Th>
            <Th className="h-9">Serial or tag</Th>
            <Th className="h-9">
              <span className="sr-only">Actions</span>
            </Th>
          </tr>
        </thead>
        <tbody>
          {group.allocations.map((a) => (
            <Tr key={a.allocationId}>
              <Td align="right" className="h-10 py-2 font-medium">
                {formatCount(a.quantity)}
              </Td>
              <Td className="h-10 min-w-[150px] py-2">
                <Place a={a} />
              </Td>
              <Td className="h-10 py-2 whitespace-nowrap">
                <StatusBadge status={a.status} />
              </Td>
              <Td className="h-10 min-w-[150px] py-2">
                {a.responsible.role === 'STUDENT' ? (
                  <Link
                    href={`/cm/students/${a.responsible.id}`}
                    className="inline-block cursor-pointer text-accent transition-colors duration-150 hover:underline [&>span:first-child]:text-accent [&>span:first-child]:hover:text-accent-hover"
                  >
                    <Responsible person={a.responsible} status={a.status} />
                  </Link>
                ) : (
                  <Responsible person={a.responsible} status={a.status} />
                )}
              </Td>
              <Td className="h-10 py-2 whitespace-nowrap">
                {a.serialOrTag ? (
                  <span className="inline-block rounded-sm border border-line bg-subtle px-1.5 py-0.5 font-mono text-xs text-ink">
                    {a.serialOrTag}
                  </span>
                ) : (
                  <span className="text-xs text-ink-3">None</span>
                )}
              </Td>
              <Td align="right" className="h-10 py-2 whitespace-nowrap">
                <span className="inline-flex items-center gap-3">
                  <MoveAction a={a} />
                  <Link
                    href={`/cm/items/${a.itemId}#history`}
                    className="cursor-pointer text-sm font-medium text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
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
          const isLastGroup = i === groups.length - 1;
          return (
            <Fragment key={g.key}>
              <Tr className={cn(expanded && '[&>td]:bg-brand-surface/70')}>
                <Td
                  className={cn('min-w-[240px]', expanded && isLastGroup && 'border-b border-line')}
                >
                  <button
                    type="button"
                    aria-expanded={expanded}
                    aria-controls={expanded ? panelId : undefined}
                    onClick={() => toggle(g.key)}
                    className="group/toggle flex min-w-0 cursor-pointer items-start gap-2 text-left transition-colors duration-150"
                  >
                    <span
                      className={cn(
                        'mt-0.5 grid size-5 shrink-0 place-items-center rounded-sm transition-colors duration-150',
                        expanded
                          ? 'bg-accent-subtle text-accent'
                          : 'text-ink-3 group-hover/toggle:bg-accent-subtle group-hover/toggle:text-accent',
                      )}
                    >
                      {expanded ? (
                        <ChevronDown aria-hidden size={15} strokeWidth={1.75} />
                      ) : (
                        <ChevronRight aria-hidden size={15} strokeWidth={1.75} />
                      )}
                    </span>
                    <ItemThumbnail src={g.imageUrl} alt={g.name} size="sm" />
                    <span className="font-semibold text-brand-navy transition-colors duration-150 group-hover/toggle:text-accent">
                      {g.name}
                      <span className="sr-only">
                        {expanded ? ', hide where it is' : ', show where it is'}
                      </span>
                    </span>
                  </button>
                  <span className="block pl-7">
                    <Sub>
                      <span className="tabular">{formatMoney(g.unitCostPaise)} each</span>
                      {g.serialized
                        ? ` · ${formatCount(g.allocationCount)} serialized ${g.allocationCount === 1 ? 'unit' : 'units'}`
                        : ''}
                    </Sub>
                  </span>
                </Td>
                <Td align="right" className={cn(expanded && isLastGroup && 'border-b border-line')}>
                  <span className="font-semibold text-ink">{formatCount(g.totalQuantity)}</span>
                  {partial ? (
                    <Sub>
                      matching {formatCount(g.matchingQuantity)} of {formatCount(g.totalQuantity)}
                    </Sub>
                  ) : null}
                </Td>
                <Td align="right" className={cn(expanded && isLastGroup && 'border-b border-line')}>
                  <span className={g.availableQuantity > 0 ? 'font-medium text-ink' : 'text-ink-3'}>
                    {formatCount(g.availableQuantity)}
                  </span>
                </Td>
                <Td align="right" className={cn(expanded && isLastGroup && 'border-b border-line')}>
                  <span className="text-ink-2">{formatCount(g.locationCount)}</span>
                </Td>
                <Td
                  align="right"
                  className={cn(
                    'whitespace-nowrap',
                    expanded && isLastGroup && 'border-b border-line',
                  )}
                >
                  {g.itemId ? (
                    <Link
                      href={`/cm/items/${g.itemId}`}
                      className="cursor-pointer text-sm font-medium text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
                    >
                      Item details
                    </Link>
                  ) : null}
                </Td>
              </Tr>
              {expanded ? (
                <tr className="last:[&>td]:border-b-0">
                  <td colSpan={5} className="border-b border-line bg-brand-surface p-0">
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
