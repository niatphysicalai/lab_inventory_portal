import type { Metadata } from 'next';
import { HandHelping, Hourglass } from 'lucide-react';
import { formatDateTime } from '@/client/format';
import { LinkButton } from '@/components/ui/Button';
import { Section } from '@/components/ui/Card';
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
      <Section
        title={`Ready to hand over (${ready.count})`}
        description="Oldest approval first."
        flush
      >
        {ready.count === 0 ? (
          <EmptyState icon={HandHelping} title="Nothing to hand over">
            Approved requests appear here.
          </EmptyState>
        ) : (
          <Table caption="Requests ready to hand over">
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
                  <Td>{studentLabel(r)}</Td>
                  <Td>
                    {r.item.name}
                    {r.item.serialOrTag ? <Sub mono>{r.item.serialOrTag}</Sub> : null}
                  </Td>
                  <Td align="right">{r.quantity}</Td>
                  <Td>
                    {r.approvedAt ? formatDateTime(r.approvedAt) : '—'}
                    {r.instructor ? <Sub>by {r.instructor.name}</Sub> : null}
                  </Td>
                  <Td truncate title={r.reason}>
                    {r.reason}
                  </Td>
                  <Td align="right">
                    <LinkButton size="sm" href={`/lm/handover/${r.id}`}>
                      Open
                    </LinkButton>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Section>

      <Section
        title={`Waiting for the student to accept (${waiting.count})`}
        description="Handed over. You stay responsible until the student accepts in the portal."
        flush
      >
        {waiting.count === 0 ? (
          <EmptyState icon={Hourglass} title="Nothing is waiting for a student">
            Items you hand over appear here until the student accepts them.
          </EmptyState>
        ) : (
          <Table caption="Items handed over and waiting for the student to accept">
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
                  <Td>{studentLabel(r)}</Td>
                  <Td>
                    {r.item.name}
                    {r.item.serialOrTag ? <Sub mono>{r.item.serialOrTag}</Sub> : null}
                  </Td>
                  <Td align="right">{r.quantity}</Td>
                  <Td>{r.handedOverAt ? formatDateTime(r.handedOverAt) : '—'}</Td>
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
      </Section>
    </>
  );
}
