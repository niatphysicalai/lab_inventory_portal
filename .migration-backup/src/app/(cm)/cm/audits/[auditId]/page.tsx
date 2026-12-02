import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { AuditLineView } from '@/contracts';
import { getDataSource } from '@/data-access/server';
import { formatCount, formatDate, formatDateTime } from '@/client/format';
import { PhotoThumb } from '@/components/domain/PhotoThumb';
import { MarkBadge } from '@/components/domain/StatusBadge';
import { PageHeader } from '@/components/ui/PageHeader';
import { Table, Td, Th, Tr } from '@/components/ui/Table';

export const metadata: Metadata = { title: 'Audit' };

/** S-10 audit detail (FR-16): the two groups — items in the lab and items with students. */
export default async function AuditPage({ params }: { params: Promise<{ auditId: string }> }) {
  const { auditId } = await params;
  const audit = await getDataSource().getAudit(auditId);
  if (!audit) notFound();
  const inLab = audit.lines.filter((l) => l.group === 'IN_LAB');
  const withStudents = audit.lines.filter((l) => l.group === 'WITH_STUDENT');
  const title = `${audit.lab.name} · audit for ${formatDate(audit.auditDate)}`;

  const rows = (lines: AuditLineView[], students: boolean) => (
    <Table caption={students ? 'Items with students' : 'Items in the lab'}>
      <thead>
        <tr>
          <Th>Item</Th>
          <Th align="right">Qty</Th>
          {students ? <Th>Student</Th> : null}
          <Th>Result</Th>
          <Th>
            Photo{' '}
            <span className="font-normal text-ink-3">(required above ₹5,000 when Present)</span>
          </Th>
        </tr>
      </thead>
      <tbody>
        {lines.map((l) => (
          <Tr key={l.id}>
            <Td>
              <Link href={`/cm/items/${l.itemId}`} className="text-accent hover:underline">
                {l.itemName}
              </Link>
            </Td>
            <Td align="right">{formatCount(l.quantity)}</Td>
            {students ? (
              <Td>
                {l.student ? (
                  <Link
                    href={`/cm/students/${l.student.id}`}
                    className="text-accent hover:underline"
                  >
                    {l.student.name}
                  </Link>
                ) : null}
              </Td>
            ) : null}
            <Td>
              <MarkBadge mark={l.mark} />
              {l.mark === 'MISSING' ? (
                <Link
                  href={`/cm/problems?labId=${audit.lab.id}&source=AUDIT_MISSING`}
                  className="ml-2 text-xs text-accent hover:underline"
                >
                  In Problems
                </Link>
              ) : null}
            </Td>
            <Td className="py-1.5">
              {l.photoUrl ? (
                <PhotoThumb
                  small
                  url={l.photoUrl}
                  label="Audit"
                  description={`${l.itemName} · audit for ${formatDate(audit.auditDate)} by ${audit.submittedBy?.name ?? ''}.`}
                />
              ) : (
                <span className="text-ink-3">—</span>
              )}
            </Td>
          </Tr>
        ))}
      </tbody>
    </Table>
  );

  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Audits and day-end', href: '/cm/audits' }, { label: title }]}
        title={title}
        description={
          audit.submittedAt
            ? `Submitted by ${audit.submittedBy?.name} on ${formatDateTime(audit.submittedAt)} IST · ${formatCount(audit.missingCount)} missing`
            : 'Not submitted'
        }
      />
      <section aria-labelledby="g1">
        <h2 id="g1" className="mb-2 text-lg font-semibold">
          Items in the lab
        </h2>
        {inLab.length ? (
          rows(inLab, false)
        ) : (
          <p className="text-sm text-ink-2">No items in this group.</p>
        )}
      </section>
      <section aria-labelledby="g2" className="mt-6">
        <h2 id="g2" className="mb-2 text-lg font-semibold">
          Items with students
        </h2>
        {withStudents.length ? (
          rows(withStudents, true)
        ) : (
          <p className="text-sm text-ink-2">No items were with students.</p>
        )}
        <p className="mt-2 text-sm text-ink-3">
          For items with students, Present means the Lab Associate confirmed with the student that
          they still hold it.
        </p>
      </section>
    </>
  );
}
