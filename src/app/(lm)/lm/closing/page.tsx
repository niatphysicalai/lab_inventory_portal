import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { lmClosing } from '@/data-access/lm/audits';
import { formatCount, formatDateTime } from '@/client/format';
import { Badge } from '@/components/ui/Badge';
import { Banner } from '@/components/ui/Banner';
import { PageHeader } from '@/components/ui/PageHeader';
import { Table, Td, Th, Tr } from '@/components/ui/Table';
import { HandbackForm } from '@/app/(lm)/lm/closing/HandbackForm';

export const metadata: Metadata = { title: 'Closing your lab' };

const STATUS_TEXT: Record<string, string> = {
  RESERVED_FOR_STUDENT: 'Reserved for student',
  HANDED_OVER: 'Handed over',
  WITH_STUDENT: 'With student',
  RETURNED: 'Returned',
};

/** Only for a Closing lab (FR-03, W8): what still has to happen before the lab can be deactivated. */
export default async function LmClosingPage() {
  const view = await lmClosing();
  if (view.lab.lifecycle !== 'CLOSING') redirect('/lm');
  const studentUnits = view.studentItems.reduce((n, s) => n + s.quantity, 0);

  return (
    <>
      <PageHeader
        title="Closing your lab"
        description={`${view.lab.name} is being closed. Send the lab’s items back to the Central Manager. You stay responsible for them until the Central Manager accepts them.`}
      />
      {view.blockers.length ? (
        <Banner tone="warning" title="Before the lab can close" className="mb-5">
          <ul className="mt-1 list-disc pl-5">
            {view.blockers.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </Banner>
      ) : (
        <Banner tone="success" title="Nothing is left to do" className="mb-5">
          The lab becomes deactivated as soon as everything has been settled.
        </Banner>
      )}

      <section className="mb-6">
        <h2 className="mb-1 text-base font-semibold">
          Items students still have{' '}
          <span className="font-normal text-ink-2">({formatCount(studentUnits)} units)</span>
        </h2>
        <p className="mb-2 text-sm text-ink-2">
          Students must return these to the lab. Accept each return when the student brings it back.
        </p>
        {view.studentItems.length ? (
          <Table caption="Items students still have">
            <thead>
              <tr>
                <Th>Item</Th>
                <Th align="right">Quantity</Th>
                <Th>Student</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {view.studentItems.map((s) => (
                <Tr key={s.allocationId}>
                  <Td>{s.itemName}</Td>
                  <Td align="right">{formatCount(s.quantity)}</Td>
                  <Td>{s.studentName}</Td>
                  <Td>{STATUS_TEXT[s.status] ?? s.status}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <p className="rounded-md border border-line bg-surface px-4 py-3 text-sm text-ink-2">
            No student holds anything from this lab.
          </p>
        )}
      </section>

      <section className="mb-6">
        <h2 className="mb-1 text-base font-semibold">Items to send back</h2>
        <HandbackForm lines={view.stockToSend} />
      </section>

      <section className="mb-6">
        <h2 className="mb-2 text-base font-semibold">Sent back</h2>
        {view.handbacks.length ? (
          <Table caption="Items you sent back">
            <thead>
              <tr>
                <Th>Sent</Th>
                <Th>Items</Th>
                <Th align="right">Units</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {view.handbacks.map((h) => (
                <Tr key={h.id}>
                  <Td className="whitespace-nowrap">
                    {h.shippedAt ? formatDateTime(h.shippedAt) : ''}
                  </Td>
                  <Td>{h.itemsSummary}</Td>
                  <Td align="right">{formatCount(h.units)}</Td>
                  <Td>
                    {h.state === 'IN_TRANSIT' ? (
                      <Badge tone="info" marker="→">
                        In transit
                      </Badge>
                    ) : h.unitsFlagged ? (
                      <Badge tone="danger" marker="▲">
                        {h.unitsFlagged} flagged
                      </Badge>
                    ) : (
                      <Badge tone="success" marker="●">
                        Accepted
                      </Badge>
                    )}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <p className="rounded-md border border-line bg-surface px-4 py-3 text-sm text-ink-2">
            You have not sent anything back yet.
          </p>
        )}
      </section>
    </>
  );
}
