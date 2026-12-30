import type { Metadata } from 'next';
import { HandHelping, Hourglass } from 'lucide-react';
import { formatDateTime } from '@/client/format';
import { LinkButton } from '@/components/ui/Button';
import { ACTION_TABLE, EMPTY_IN_PANEL, FLUSH_TABLE, Panel } from '@/components/lm/parts';
import { cn } from '@/components/ui/cn';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { Sub, Table, Td, Th, Tr } from '@/components/ui/Table';
import { lmAwaitingStudentAcceptance, lmPendingHandovers } from '@/data-access/lm/borrowing';
import { studentLabel } from '@/app/(lm)/lm/handover/_parts/RequestFacts';

export const metadata: Metadata = { title: 'Hand over to students' };

/**
 * FR-14 "Ready to hand over": requests the Instructor approved, with the units set aside (Reserved for student).
 * Below, items already handed over and waiting for the student to accept: they are not tasks, but stay visible
 * because the Lab Manager is still responsible for them.
 */
export default async function HandoverQueuePage() {
  const [ready, waiting] = await Promise.all([lmPendingHandovers(), lmAwaitingStudentAcceptance()]);
  return (
    <>
      <PageHeader
        title="Hand over to students"
        description="Requests the Instructor approved. Open one, take four photos of the item and hand it over."
      />
      <Panel
        icon={HandHelping}
        iconClassName="bg-apricot"
        title={`Ready to hand over (${ready.count})`}
        description="Oldest approval first."
        flush
      >
        {ready.count === 0 ? (
          <div className={EMPTY_IN_PANEL}>
            <EmptyState icon={HandHelping} title="Nothing to hand over">
              Approved requests appear here.
            </EmptyState>
          </div>
        ) : (
          <Table caption="Requests ready to hand over" className={cn(FLUSH_TABLE, ACTION_TABLE)}>
            <thead>
              <tr>
                <Th>Student</Th>
                <Th>Item</Th>
                <Th align="right">Quantity</Th>
                <Th>Approved</Th>
                <Th className="w-[28%]">Reason</Th>
                <Th>
                  <span className="sr-only">Open</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {ready.items.map((r) => (
                <Tr key={r.id}>
                  <Td className="lg:min-w-[150px] font-semibold">{studentLabel(r)}</Td>
                  <Td className="lg:min-w-[150px]">
                    {r.item.name}
                    {r.item.serialOrTag ? <Sub mono>{r.item.serialOrTag}</Sub> : null}
                  </Td>
                  <Td align="right" className="text-base font-semibold">
                    {r.quantity}
                  </Td>
                  <Td className="tabular lg:min-w-[130px]">
                    {r.approvedAt ? formatDateTime(r.approvedAt) : '—'}
                    {r.instructor ? <Sub>by {r.instructor.name}</Sub> : null}
                  </Td>
                  <Td truncate title={r.reason}>
                    {r.reason}
                  </Td>
                  <Td align="right">
                    <LinkButton size="sm" variant="primary" href={`/lm/handover/${r.id}`}>
                      Open
                    </LinkButton>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Panel>

      <Panel
        icon={Hourglass}
        iconClassName="bg-lilac"
        title={`Waiting for the student to accept (${waiting.count})`}
        description="Handed over. You stay responsible until the student accepts in the portal."
        flush
      >
        {waiting.count === 0 ? (
          <div className={EMPTY_IN_PANEL}>
            <EmptyState icon={Hourglass} title="Nothing is waiting for a student">
              Items you hand over appear here until the student accepts them.
            </EmptyState>
          </div>
        ) : (
          <Table
            caption="Items handed over and waiting for the student to accept"
            className={cn(FLUSH_TABLE, ACTION_TABLE)}
          >
            <thead>
              <tr>
                <Th>Student</Th>
                <Th>Item</Th>
                <Th align="right">Quantity</Th>
                <Th>Handed over</Th>
                <Th>
                  <span className="sr-only">Details</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {waiting.items.map((r) => (
                <Tr key={r.id}>
                  <Td className="lg:min-w-[150px] font-semibold">{studentLabel(r)}</Td>
                  <Td className="lg:min-w-[150px]">
                    {r.item.name}
                    {r.item.serialOrTag ? <Sub mono>{r.item.serialOrTag}</Sub> : null}
                  </Td>
                  <Td align="right" className="text-base font-semibold">
                    {r.quantity}
                  </Td>
                  <Td className="tabular lg:min-w-[130px] text-ink-2!">
                    {r.handedOverAt ? formatDateTime(r.handedOverAt) : '—'}
                  </Td>
                  <Td align="right">
                    <LinkButton size="sm" variant="ghost" href={`/lm/handover/${r.id}`}>
                      Details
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
