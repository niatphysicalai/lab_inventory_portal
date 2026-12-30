import { Building2, CheckCircle2, GraduationCap, TriangleAlert } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { lmAudit } from '@/data-access/lm/audits';
import type { LmAuditLineView } from '@/data-access/views-lm-audits';
import { formatCount, formatDate, formatDateTime } from '@/client/format';
import { PhotoThumb } from '@/components/domain/PhotoThumb';
import { cn } from '@/components/ui/cn';
import { CARD, EMPTY_NOTE, FLUSH_TABLE, IconTile } from '@/components/lm/parts';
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
          <Badge tone="success" icon={CheckCircle2}>
            Submitted
          </Badge>
        }
        description={`Submitted by ${audit.submittedByName ?? ''}${audit.submittedAt ? ` on ${formatDateTime(audit.submittedAt)}` : ''}. A submitted audit can’t be changed.`}
      />
      {missing ? (
        <Banner tone="warning" title={`${formatCount(missing)} missing`} className="mb-6">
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
    <section className={cn(CARD, 'mb-6 overflow-hidden')}>
      <div className="flex items-center gap-3.5 px-5 pt-5 pb-4">
        <IconTile className={withStudent ? 'bg-sky-soft' : 'bg-sage'}>
          {withStudent ? <GraduationCap strokeWidth={1.75} /> : <Building2 strokeWidth={1.75} />}
        </IconTile>
        <h2 className="text-lg font-semibold tracking-[-0.02em] text-ink">
          {title}{' '}
          <span className="tabular font-normal text-ink-2">({formatCount(lines.length)})</span>
        </h2>
      </div>
      {lines.length ? (
        <Table caption={`${title} items in this audit`} className={FLUSH_TABLE}>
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
                <Td className="min-w-[180px] font-medium">{l.itemName}</Td>
                <Td align="right" className="text-base font-semibold">
                  {formatCount(l.quantity)}
                </Td>
                {withStudent ? <Td>{l.student?.name}</Td> : null}
                <Td>
                  {l.mark === 'MISSING' ? (
                    <Badge tone="danger" icon={TriangleAlert}>
                      Missing
                    </Badge>
                  ) : (
                    <Badge tone="success" icon={CheckCircle2}>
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
        <p className={EMPTY_NOTE}>Nothing in this group.</p>
      )}
    </section>
  );
}
