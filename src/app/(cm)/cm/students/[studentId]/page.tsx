import { Building2, GraduationCap, IdCard, Phone } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDataSource } from '@/data-access/server';
import { formatCount } from '@/client/format';
import { HistoryTimeline } from '@/components/domain/HistoryTimeline';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { Card } from '@/components/ui/Card';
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
      <dl className="dot-board mb-8 grid min-w-0 grid-cols-1 gap-4 rounded-[24px] p-4 sm:grid-cols-2 lg:grid-cols-4 xl:gap-5 xl:p-5">
        <Card className="p-5">
          <dt className="flex items-center gap-3 text-sm font-medium text-ink-2">
            <span
              aria-hidden
              className="grid size-11 shrink-0 place-items-center rounded-2xl bg-lilac text-ink"
            >
              <IdCard size={19} strokeWidth={1.75} />
            </span>
            Student ID
          </dt>
          <dd className="mt-4 text-lg font-semibold break-words">{log.student.studentId ?? '—'}</dd>
        </Card>
        <Card className="p-5">
          <dt className="flex items-center gap-3 text-sm font-medium text-ink-2">
            <span
              aria-hidden
              className="grid size-11 shrink-0 place-items-center rounded-2xl bg-apricot text-ink"
            >
              <Phone size={19} strokeWidth={1.75} />
            </span>
            Phone
          </dt>
          <dd className="mt-4 font-mono text-lg font-semibold break-words">
            {log.student.phone ?? '—'}
          </dd>
        </Card>
        <Card className="p-5">
          <dt className="flex items-center gap-3 text-sm font-medium text-ink-2">
            <span
              aria-hidden
              className="grid size-11 shrink-0 place-items-center rounded-2xl bg-sage/65 text-ink"
            >
              <GraduationCap size={19} strokeWidth={1.75} />
            </span>
            College
          </dt>
          <dd className="mt-4 text-lg font-semibold break-words">
            {log.student.collegeName ?? '—'}
          </dd>
        </Card>
        <Card className="p-5">
          <dt className="flex items-center gap-3 text-sm font-medium text-ink-2">
            <span
              aria-hidden
              className="grid size-11 shrink-0 place-items-center rounded-2xl bg-sky-soft text-ink"
            >
              <Building2 size={19} strokeWidth={1.75} />
            </span>
            Lab
          </dt>
          <dd className="mt-4 text-lg font-semibold break-words">
            {log.student.lab ? (
              <Link
                className="text-accent transition-colors hover:text-accent-hover hover:underline"
                href={`/cm/labs/${log.student.lab.id}`}
              >
                {log.student.lab.name}
              </Link>
            ) : (
              'No lab for this college'
            )}
          </dd>
        </Card>
      </dl>
      <div className="grid min-w-0 items-start gap-8 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] xl:gap-6">
        <section className="min-w-0">
          <h2 className="mb-3.5 text-lg font-semibold">Holding now</h2>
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
                      <Link
                        className="font-semibold text-ink transition-colors hover:text-accent hover:underline"
                        href={`/cm/items/${r.itemId}`}
                      >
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
            <Card className="px-6 py-8 text-center text-sm text-ink-2">
              <p>Not holding any items.</p>
            </Card>
          )}
        </section>
        <section className="min-w-0">
          <h2 className="mb-3.5 text-lg font-semibold">Borrowing history</h2>
          {log.history.length ? (
            <Card className="overflow-hidden px-2 pb-2 [&_li:last-child>div]:border-b-0">
              <HistoryTimeline
                lines={log.history}
                labNames={Object.fromEntries(labs.map((l) => [l.id, l.name]))}
              />
            </Card>
          ) : (
            <Card className="px-6 py-8 text-center text-sm text-ink-2">
              <p>No borrowing history yet.</p>
            </Card>
          )}
        </section>
      </div>
    </>
  );
}
