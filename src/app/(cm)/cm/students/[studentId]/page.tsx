import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDataSource } from '@/data-access/server';
import { formatCount } from '@/client/format';
import { HistoryTimeline } from '@/components/domain/HistoryTimeline';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { PageHeader } from '@/components/ui/PageHeader';
import { Table, Td, Th, Tr } from '@/components/ui/Table';

export const metadata: Metadata = { title: 'Student log' };

/** S-12 Student log, read-only for the CM (FR-21). No scores, no penalties, no editing. */
export default async function StudentLogPage({
  params,
}: {
  params: Promise<{ studentId: string }>;
}) {
  const { studentId } = await params;
  const data = getDataSource();
  const log = await data.getStudentLog(studentId);
  if (!log) notFound();
  const labs = await data.listLabOptions();
  return (
    <>
      <PageHeader
        title={log.student.name}
        description="Student log · details come from NxtWave SSO and can't be edited."
      />
      <dl className="mb-6 grid max-w-[640px] grid-cols-[160px_1fr] gap-x-4 gap-y-2 rounded-md border border-line bg-surface p-4 text-sm">
        <dt className="text-ink-2">Student ID</dt>
        <dd>{log.student.studentId ?? '—'}</dd>
        <dt className="text-ink-2">College</dt>
        <dd>{log.student.collegeName ?? '—'}</dd>
        <dt className="text-ink-2">Lab</dt>
        <dd>
          {log.student.lab ? (
            <Link className="text-accent hover:underline" href={`/cm/labs/${log.student.lab.id}`}>
              {log.student.lab.name}
            </Link>
          ) : (
            'No lab for this college'
          )}
        </dd>
      </dl>
      <h2 className="mb-2 text-lg font-semibold">Holding now</h2>
      {log.holding.length ? (
        <Table caption="Items the student holds now">
          <thead>
            <tr>
              <Th>Item</Th>
              <Th align="right">Qty</Th>
              <Th>Status</Th>
            </tr>
          </thead>
          <tbody>
            {log.holding.map((r) => (
              <Tr key={r.allocationId}>
                <Td>
                  <Link className="text-accent hover:underline" href={`/cm/items/${r.itemId}`}>
                    {r.name}
                  </Link>
                </Td>
                <Td align="right">{formatCount(r.quantity)}</Td>
                <Td>
                  <StatusBadge status={r.status} />
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <p className="rounded-md border border-line bg-surface px-4 py-3 text-sm text-ink-2">
          Not holding any items.
        </p>
      )}
      <h2 className="mt-6 mb-2 text-lg font-semibold">Borrowing history</h2>
      {log.history.length ? (
        <div className="rounded-md border border-line bg-surface">
          <HistoryTimeline
            lines={log.history}
            labNames={Object.fromEntries(labs.map((l) => [l.id, l.name]))}
          />
        </div>
      ) : (
        <p className="rounded-md border border-line bg-surface px-4 py-3 text-sm text-ink-2">
          No borrowing history yet.
        </p>
      )}
    </>
  );
}
