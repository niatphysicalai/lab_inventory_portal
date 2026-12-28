'use client';

import { ChevronDown, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { Fragment, useState } from 'react';
import type {
  InstructorStockAllocationView,
  InstructorStockGroupView,
} from '@/data-access/instructor/views';
import { formatCount } from '@/client/format';
import { ItemThumbnail } from '@/components/domain/ItemThumbnail';
import { Responsible } from '@/components/domain/Responsible';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { cn } from '@/components/ui/cn';
import { Sub, Table, Td, Th, Tr } from '@/components/ui/Table';

function CampusesSummary({ labNames }: { labNames: string[] }) {
  if (labNames.length === 0) return <span className="text-ink-3">—</span>;
  if (labNames.length <= 2) {
    return <span className="text-ink-2">{labNames.join(', ')}</span>;
  }
  const visible = labNames.slice(0, 2).join(', ');
  const remaining = labNames.length - 2;
  return (
    <span className="text-ink-2" title={labNames.join(', ')}>
      {visible}{' '}
      <span className="tabular text-xs font-medium text-ink-3">+{formatCount(remaining)} more</span>
    </span>
  );
}

function AllocationResponsible({ alloc }: { alloc: InstructorStockAllocationView }) {
  const responsibleIsStudent = alloc.responsible.role === 'STUDENT';
  const linkedStudentId = alloc.student?.id ?? (responsibleIsStudent ? alloc.responsible.id : null);
  const showSeparateStudent = Boolean(alloc.student && alloc.student.id !== alloc.responsible.id);

  return (
    <div className="min-w-0">
      {responsibleIsStudent && linkedStudentId ? (
        <Link
          href={`/instructor/students/${linkedStudentId}`}
          className="inline-block cursor-pointer text-accent transition-colors duration-150 hover:underline [&>span:first-child]:text-accent [&>span:first-child]:hover:text-accent-hover"
        >
          <Responsible person={alloc.responsible} status={alloc.status} />
        </Link>
      ) : (
        <Responsible person={alloc.responsible} status={alloc.status} />
      )}
      {showSeparateStudent && alloc.student ? (
        <span className="mt-1 block text-xs text-ink-2">
          Student:{' '}
          <Link
            href={`/instructor/students/${alloc.student.id}`}
            className="cursor-pointer font-medium text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
          >
            {alloc.student.name}
          </Link>
        </span>
      ) : null}
    </div>
  );
}

function Breakdown({ group, id }: { group: InstructorStockGroupView; id: string }) {
  const entryCount = group.allocations.length;
  const campusCount = group.labNames.length;

  return (
    <div
      id={id}
      className="max-w-full min-w-0 border-l-2 border-accent-bright bg-brand-surface px-3 py-3 sm:px-4 sm:pl-9"
    >
      <div className="mb-2 flex min-w-0 flex-wrap items-center justify-between gap-2 text-xs text-ink-3">
        <span className="tabular font-medium text-ink-2">
          Allocation breakdown · {formatCount(entryCount)} {entryCount === 1 ? 'entry' : 'entries'}{' '}
          across {formatCount(campusCount)} {campusCount === 1 ? 'campus' : 'campuses'}
        </span>
      </div>
      <Table
        caption={`Where ${group.name} is across your assigned campuses`}
        className="shadow-none"
      >
        <thead>
          <tr>
            <Th className="h-9">Campus</Th>
            {group.serialized ? <Th className="h-9">Serial or tag</Th> : null}
            <Th align="right" className="h-9">
              Quantity
            </Th>
            <Th className="h-9">Status</Th>
            <Th className="h-9">Responsible</Th>
            <Th align="right" className="h-9">
              <span className="sr-only">Item details</span>
            </Th>
          </tr>
        </thead>
        <tbody>
          {group.allocations.map((alloc) => (
            <Tr key={alloc.allocationId}>
              <Td className="h-10 min-w-[140px] py-2 font-medium text-ink">{alloc.lab.name}</Td>
              {group.serialized ? (
                <Td className="h-10 py-2 whitespace-nowrap">
                  {alloc.serialOrTag ? (
                    <span className="inline-block rounded-sm border border-line bg-subtle px-1.5 py-0.5 font-mono text-xs text-ink">
                      {alloc.serialOrTag}
                    </span>
                  ) : (
                    <span className="text-xs text-ink-3">None</span>
                  )}
                </Td>
              ) : null}
              <Td align="right" className="h-10 py-2 font-medium">
                {formatCount(alloc.quantity)}
              </Td>
              <Td className="h-10 min-w-[160px] py-2">
                <StatusBadge status={alloc.status} />
                {alloc.movement ? (
                  <Sub>
                    {alloc.movement.direction === 'FROM' ? 'From ' : 'To '}
                    {alloc.movement.place}
                  </Sub>
                ) : null}
              </Td>
              <Td className="h-10 min-w-[170px] py-2">
                <AllocationResponsible alloc={alloc} />
              </Td>
              <Td align="right" className="h-10 py-2 whitespace-nowrap">
                <Link
                  href={`/instructor/items/${alloc.itemId}`}
                  className="cursor-pointer text-sm font-medium text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
                >
                  Item details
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
 * Read-only grouped stock table across the Instructor's assigned campuses.
 * Product rows show availability and assigned-campus totals; expanding reveals individual allocations.
 */
export function InstructorStockTable({
  groups,
  filtered,
  searchQuery,
  caption,
}: {
  groups: InstructorStockGroupView[];
  filtered: boolean;
  searchQuery?: string;
  caption: string;
}) {
  const needle = searchQuery?.trim().toLowerCase() ?? '';

  const [open, setOpen] = useState<Set<string>>(() => {
    if (!needle) return new Set();
    const matched = groups
      .filter(
        (g) =>
          g.serialized &&
          g.allocations.some((a) => (a.serialOrTag ?? '').toLowerCase().includes(needle)),
      )
      .map((g) => g.key);
    return new Set(matched);
  });

  const toggle = (key: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  return (
    <Table caption={caption} className="min-w-0">
      <thead>
        <tr>
          <Th>Equipment</Th>
          <Th>Campuses</Th>
          <Th align="right">Available (In lab)</Th>
          <Th align="right">Total in assigned labs</Th>
          <Th align="right">
            <span className="sr-only">Allocations and details</span>
          </Th>
        </tr>
      </thead>
      <tbody>
        {groups.map((group, index) => {
          const expanded = open.has(group.key);
          const panelId = `instructor-stock-group-${index}`;
          const partial = filtered && group.matchingQuantity !== group.totalQuantity;
          const isLastGroup = index === groups.length - 1;
          const singleSerial =
            group.serialized && group.allocations.length === 1
              ? group.allocations[0]?.serialOrTag
              : null;

          return (
            <Fragment key={group.key}>
              <Tr className={cn(expanded && '[&>td]:bg-brand-surface/70')}>
                <Td
                  className={cn('min-w-[230px]', expanded && isLastGroup && 'border-b border-line')}
                >
                  <div className="min-w-0">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <ItemThumbnail src={group.imageUrl} alt={group.name} size="sm" />
                      <div className="min-w-0">
                        {group.itemId ? (
                          <Link
                            href={`/instructor/items/${group.itemId}`}
                            className="cursor-pointer font-semibold text-brand-navy transition-colors duration-150 hover:text-accent hover:underline"
                          >
                            {group.name}
                          </Link>
                        ) : (
                          <button
                            type="button"
                            aria-expanded={expanded}
                            aria-controls={expanded ? panelId : undefined}
                            onClick={() => toggle(group.key)}
                            className="cursor-pointer text-left font-semibold text-brand-navy transition-colors duration-150 hover:text-accent"
                          >
                            {group.name}
                          </button>
                        )}
                      </div>
                    </div>
                    <Sub>
                      {group.serialized ? (
                        <span className="inline-flex flex-wrap items-center gap-1.5">
                          <span>
                            Serialized · {formatCount(group.allocationCount)}{' '}
                            {group.allocationCount === 1 ? 'unit' : 'units'}
                          </span>
                          {singleSerial ? (
                            <span className="rounded-sm border border-line bg-subtle px-1.5 py-0.5 font-mono text-[11px] text-ink">
                              {singleSerial}
                            </span>
                          ) : null}
                        </span>
                      ) : (
                        'Quantity-tracked'
                      )}
                    </Sub>
                  </div>
                </Td>

                <Td
                  className={cn('min-w-[160px]', expanded && isLastGroup && 'border-b border-line')}
                >
                  <CampusesSummary labNames={group.labNames} />
                </Td>

                <Td align="right" className={cn(expanded && isLastGroup && 'border-b border-line')}>
                  <span
                    className={cn(
                      'tabular',
                      group.availableQuantity > 0 ? 'font-semibold text-success-fg' : 'text-ink-3',
                    )}
                  >
                    {formatCount(group.availableQuantity)}
                  </span>
                </Td>

                <Td align="right" className={cn(expanded && isLastGroup && 'border-b border-line')}>
                  <span className="tabular font-semibold text-ink">
                    {formatCount(group.totalQuantity)}
                  </span>
                  {partial ? (
                    <Sub>
                      matching {formatCount(group.matchingQuantity)} of{' '}
                      {formatCount(group.totalQuantity)}
                    </Sub>
                  ) : null}
                </Td>

                <Td
                  align="right"
                  className={cn(
                    'whitespace-nowrap',
                    expanded && isLastGroup && 'border-b border-line',
                  )}
                >
                  <div className="inline-flex items-center justify-end gap-3">
                    {group.itemId ? (
                      <Link
                        href={`/instructor/items/${group.itemId}`}
                        className="cursor-pointer text-sm font-medium text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
                      >
                        Item details
                      </Link>
                    ) : null}
                    <button
                      type="button"
                      aria-expanded={expanded}
                      aria-controls={expanded ? panelId : undefined}
                      onClick={() => toggle(group.key)}
                      className={cn(
                        'inline-flex h-8 cursor-pointer items-center gap-1 rounded-md border px-2.5 text-xs font-medium transition-colors duration-150',
                        expanded
                          ? 'border-accent-line bg-accent-subtle text-accent'
                          : 'border-line bg-surface text-ink-2 hover:border-line-strong hover:bg-subtle hover:text-brand-navy',
                      )}
                    >
                      {expanded ? (
                        <ChevronDown aria-hidden="true" size={14} strokeWidth={1.75} />
                      ) : (
                        <ChevronRight aria-hidden="true" size={14} strokeWidth={1.75} />
                      )}
                      <span>{expanded ? 'Hide' : 'Breakdown'}</span>
                      <span className="sr-only">
                        {expanded
                          ? ` allocations for ${group.name}`
                          : ` of allocations for ${group.name}`}
                      </span>
                    </button>
                  </div>
                </Td>
              </Tr>

              {expanded ? (
                <tr className="last:[&>td]:border-b-0">
                  <td colSpan={5} className="border-b border-line bg-brand-surface p-0">
                    <Breakdown group={group} id={panelId} />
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
