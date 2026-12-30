import type { Metadata } from 'next';
import { Undo2 } from 'lucide-react';
import { formatDateTime } from '@/client/format';
import { Badge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { ACTION_TABLE, EMPTY_IN_PANEL, FLUSH_TABLE, Panel } from '@/components/lm/parts';
import { cn } from '@/components/ui/cn';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { Sub, Table, Td, Th, Tr } from '@/components/ui/Table';
import { lmPendingReturns } from '@/data-access/lm/borrowing';
import { studentLabel } from '@/app/(lm)/lm/handover/_parts/RequestFacts';

export const metadata: Metadata = { title: 'Returns' };

/** FR-15: items students returned (Returned). The student stays responsible until the Lab Manager accepts. */
export default async function ReturnsPage() {
  const returns = await lmPendingReturns();
  return (
    <>
      <PageHeader
        title="Returns"
        description="Items students have returned. Check each one, take four photos and accept the return."
      />
      <Panel
        icon={Undo2}
        iconClassName="bg-coral"
        title={`Waiting for your check (${returns.count})`}
        flush
      >
        {returns.count === 0 ? (
          <div className={EMPTY_IN_PANEL}>
            <EmptyState icon={Undo2} title="No returns to check">
              When a student returns an item, it appears here.
            </EmptyState>
          </div>
        ) : (
          <Table
            caption="Returned items waiting for a check"
            className={cn(FLUSH_TABLE, ACTION_TABLE)}
          >
            <thead>
              <tr>
                <Th>Student</Th>
                <Th>Item</Th>
                <Th align="right">Quantity</Th>
                <Th>Handed over</Th>
                <Th>Returned</Th>
                <Th>
                  <span className="sr-only">Check</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {returns.items.map((r) => (
                <Tr key={r.id}>
                  <Td className="lg:min-w-[150px] font-semibold">{studentLabel(r)}</Td>
                  <Td className="lg:min-w-[150px]">
                    {r.item.name}
                    {r.item.serialOrTag ? <Sub mono>{r.item.serialOrTag}</Sub> : null}
                    {r.problemRecorded ? (
                      <span className="mt-1 block">
                        <Badge tone="danger">Problem recorded</Badge>
                      </span>
                    ) : null}
                  </Td>
                  <Td align="right" className="text-base font-semibold">
                    {r.units.RETURNED ?? r.quantity}
                  </Td>
                  <Td className="tabular lg:min-w-[120px] text-ink-2!">
                    {r.handedOverAt ? formatDateTime(r.handedOverAt) : '—'}
                  </Td>
                  <Td className="tabular lg:min-w-[120px] text-ink-2!">
                    {r.returnStartedAt ? formatDateTime(r.returnStartedAt) : '—'}
                  </Td>
                  <Td align="right">
                    <LinkButton size="sm" variant="primary" href={`/lm/returns/${r.id}`}>
                      Check
                    </LinkButton>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Panel>
    </>
  );
}
