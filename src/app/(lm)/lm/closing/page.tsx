import {
  CheckCircle2,
  GraduationCap,
  PackageCheck,
  TriangleAlert,
  Truck,
  Undo2,
} from 'lucide-react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { lmClosing } from '@/data-access/lm/audits';
import { formatCount, formatDateTime } from '@/client/format';
import { cn } from '@/components/ui/cn';
import { CARD, EMPTY_NOTE, FLUSH_TABLE, IconTile } from '@/components/lm/parts';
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
        <Banner tone="warning" title="Before the lab can close" className="mb-6">
          <ul className="mt-1 list-disc pl-5">
            {view.blockers.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </Banner>
      ) : (
        <Banner tone="success" title="Nothing is left to do" className="mb-6">
          The lab becomes deactivated as soon as everything has been settled.
        </Banner>
      )}

      <section className={cn(CARD, 'mb-6 overflow-hidden')}>
        <div className="flex items-center gap-3.5 px-5 pt-5 pb-4">
          <IconTile className="bg-sky-soft">
            <GraduationCap strokeWidth={1.75} />
          </IconTile>
          <div className="min-w-0">
            <h2 className="text-lg font-semibold tracking-[-0.02em] text-ink">
              Items students still have{' '}
              <span className="tabular font-normal text-ink-2">
                ({formatCount(studentUnits)} units)
              </span>
            </h2>
            <p className="mt-0.5 text-sm text-ink-2">
              Students must return these to the lab. Accept each return when the student brings it
              back.
            </p>
          </div>
        </div>
        {view.studentItems.length ? (
          <Table caption="Items students still have" className={FLUSH_TABLE}>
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
                  <Td className="font-medium">{s.itemName}</Td>
                  <Td align="right" className="text-base font-semibold">
                    {formatCount(s.quantity)}
                  </Td>
                  <Td>{s.studentName}</Td>
                  <Td>{STATUS_TEXT[s.status] ?? s.status}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <p className={EMPTY_NOTE}>No student holds anything from this lab.</p>
        )}
      </section>

      <section className={cn(CARD, 'mb-6 overflow-hidden')}>
        <div className="flex items-center gap-3.5 px-5 pt-5 pb-4">
          <IconTile className="bg-apricot">
            <Undo2 strokeWidth={1.75} />
          </IconTile>
          <h2 className="text-lg font-semibold tracking-[-0.02em] text-ink">Items to send back</h2>
        </div>
        <HandbackForm lines={view.stockToSend} />
      </section>

      <section className={cn(CARD, 'mb-6 overflow-hidden')}>
        <div className="flex items-center gap-3.5 px-5 pt-5 pb-4">
          <IconTile className="bg-sage">
            <PackageCheck strokeWidth={1.75} />
          </IconTile>
          <h2 className="text-lg font-semibold tracking-[-0.02em] text-ink">Sent back</h2>
        </div>
        {view.handbacks.length ? (
          <Table caption="Items you sent back" className={FLUSH_TABLE}>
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
                  <Td className="min-w-[200px] font-medium">{h.itemsSummary}</Td>
                  <Td align="right" className="text-base font-semibold">
                    {formatCount(h.units)}
                  </Td>
                  <Td>
                    {h.state === 'IN_TRANSIT' ? (
                      <Badge tone="info" icon={Truck}>
                        In transit
                      </Badge>
                    ) : h.unitsFlagged ? (
                      <Badge tone="danger" icon={TriangleAlert}>
                        {h.unitsFlagged} flagged
                      </Badge>
                    ) : (
                      <Badge tone="success" icon={CheckCircle2}>
                        Accepted
                      </Badge>
                    )}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <p className={EMPTY_NOTE}>You have not sent anything back yet.</p>
        )}
      </section>
    </>
  );
}
