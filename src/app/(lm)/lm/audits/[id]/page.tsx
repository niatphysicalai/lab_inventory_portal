import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { lmAudit } from '@/data-access/lm/audits';
import type { LmAuditLineView } from '@/data-access/views-lm-audits';
import { formatCount, formatDate, formatDateTime } from '@/client/format';
import { PhotoThumb } from '@/components/domain/PhotoThumb';
import { Badge } from '@/components/ui/Badge';
import { Banner } from '@/components/ui/Banner';
import { PageHeader } from '@/components/ui/PageHeader';
import { Table, Td, Th, Tr } from '@/components/ui/Table';
import { AuditRunner } from '@/app/(lm)/lm/audits/[id]/AuditRunner';

export const metadata: Metadata = { title: 'Audit' };

const GROUPS = [
  { key: 'IN_LAB', title: 'In lab' },
  { key: 'WITH_STUDENT', title: 'With student' },
] as const;

/** An audit of this lab: mark it while in progress; a submitted audit is final and read-only. */
export default async function LmAuditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const audit = await lmAudit(id);
  if (!audit) notFound();
  const crumbs = [{ label: 'Audits', href: '/lm/audits' }, { label: formatDate(audit.auditDate) }];

  if (audit.state === 'IN_PROGRESS') {
    return (
      <>
        <PageHeader
          title={`Audit for ${formatDate(audit.auditDate)}`}
          crumbs={crumbs}
          description="Mark every item Present or Missing. Your marks are kept if you leave and come back."
        />
        <AuditRunner audit={audit} />
      </>
    );
  }

  const missing = audit.lines.filter((l) => l.mark === 'MISSING').length;
  return (
    <>
      <PageHeader
        title={`Audit for ${formatDate(audit.auditDate)}`}
        crumbs={crumbs}
        badge={
          <Badge tone="success" marker="●">
            Submitted
          </Badge>
        }
        description={`Submitted by ${audit.submittedByName ?? ''}${audit.submittedAt ? ` on ${formatDateTime(audit.submittedAt)}` : ''}. A submitted audit can’t be changed.`}
      />
      {missing ? (
        <Banner tone="warning" title={`${formatCount(missing)} missing`} className="mb-4">
          Missing items were sent to the Central Manager’s Problems list.
        </Banner>
      ) : null}
      {GROUPS.map((g) => (
        <SubmittedGroup
          key={g.key}
          title={g.title}
          lines={audit.lines.filter((l) => l.group === g.key)}
          withStudent={g.key === 'WITH_STUDENT'}
          date={audit.auditDate}
        />
      ))}
    </>
  );
}

function SubmittedGroup({
  title,
  lines,
  withStudent,
  date,
}: {
  title: string;
  lines: LmAuditLineView[];
  withStudent: boolean;
  date: string;
}) {
  return (
    <section className="mb-6">
      <h2 className="mb-2 text-base font-semibold">
        {title} <span className="font-normal text-ink-2">({formatCount(lines.length)})</span>
      </h2>
      {lines.length ? (
        <Table caption={`${title} items in this audit`}>
          <thead>
            <tr>
              <Th>Item</Th>
              <Th align="right">Quantity</Th>
              {withStudent ? <Th>Student</Th> : null}
              <Th>Result</Th>
              <Th>Photo</Th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <Tr key={l.id}>
                <Td>{l.itemName}</Td>
                <Td align="right">{formatCount(l.quantity)}</Td>
                {withStudent ? <Td>{l.student?.name}</Td> : null}
                <Td>
                  {l.mark === 'MISSING' ? (
                    <Badge tone="danger" marker="▲">
                      Missing
                    </Badge>
                  ) : (
                    <Badge tone="success" marker="●">
                      Present
                    </Badge>
                  )}
                </Td>
                <Td className="py-1.5">
                  {l.photoId ? (
                    <PhotoThumb
                      small
                      url={`/api/v1/photos/${l.photoId}`}
                      label="Audit"
                      description={`${l.itemName}, audit for ${formatDate(date)}.`}
                    />
                  ) : (
                    <span className="text-ink-3">—</span>
                  )}
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <p className="rounded-md border border-line bg-surface px-4 py-3 text-sm text-ink-2">
          Nothing in this group.
        </p>
      )}
    </section>
  );
}
