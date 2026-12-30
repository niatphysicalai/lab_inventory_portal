import {
  ArrowUpRight,
  Building2,
  Camera,
  CheckCircle2,
  GraduationCap,
  Lock,
  TriangleAlert,
} from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { AuditLineView } from '@/contracts';
import { getDataSource } from '@/data-access/server';
import { formatCount, formatDate, formatDateTime } from '@/client/format';
import { PhotoThumb } from '@/components/domain/PhotoThumb';
import { MarkBadge } from '@/components/domain/StatusBadge';
import { Badge } from '@/components/ui/Badge';
import { buttonClass } from '@/components/ui/Button';
import { cn } from '@/components/ui/cn';
import { PageHeader } from '@/components/ui/PageHeader';
import { Table, Td, Th, Tr } from '@/components/ui/Table';

export const metadata: Metadata = { title: 'Audit' };

/** S-10 audit detail (FR-16): read-only compliance record with In lab and With student groups. */
export default async function AuditPage({ params }: { params: Promise<{ auditId: string }> }) {
  const { auditId } = await params;
  const audit = await getDataSource().getAudit(auditId);
  if (!audit) notFound();

  const inLab = audit.lines.filter((l) => l.group === 'IN_LAB');
  const withStudents = audit.lines.filter((l) => l.group === 'WITH_STUDENT');
  const title = `${audit.lab.name} · Audit for ${formatDate(audit.auditDate)}`;
  const problemsHref = `/cm/problems?labId=${audit.lab.id}&source=AUDIT_MISSING`;

  const renderGroupTable = (lines: AuditLineView[], withStudentCol: boolean) => (
    <Table
      caption={withStudentCol ? 'Items with students' : 'Items in the lab'}
      className="rounded-none! border-x-0! border-b-0! shadow-none!"
    >
      <thead>
        <tr>
          <Th>Item</Th>
          <Th align="right" className="whitespace-nowrap">
            Qty
          </Th>
          {withStudentCol ? <Th>Student</Th> : null}
          <Th className="whitespace-nowrap">Result</Th>
          <Th className="whitespace-nowrap">Photo</Th>
        </tr>
      </thead>
      <tbody>
        {lines.map((l) => {
          const isMissing = l.mark === 'MISSING';
          return (
            <Tr
              key={l.id}
              className={isMissing ? 'bg-coral/15 hover:[&>td]:bg-coral/15!' : undefined}
            >
              <Td className="min-w-[160px] font-medium">
                <Link
                  href={`/cm/items/${l.itemId}`}
                  className="cursor-pointer text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
                >
                  {l.itemName}
                </Link>
              </Td>
              <Td align="right" className="tabular font-medium whitespace-nowrap">
                {formatCount(l.quantity)}
              </Td>
              {withStudentCol ? (
                <Td className="min-w-[130px]">
                  {l.student ? (
                    <Link
                      href={`/cm/students/${l.student.id}`}
                      className="cursor-pointer text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
                    >
                      {l.student.name}
                    </Link>
                  ) : (
                    <span className="text-ink-3">—</span>
                  )}
                </Td>
              ) : null}
              <Td className="whitespace-nowrap">
                <div className="flex flex-wrap items-center gap-2">
                  <MarkBadge mark={l.mark} />
                  {isMissing ? (
                    <Link
                      href={problemsHref}
                      className="inline-flex cursor-pointer items-center gap-0.5 text-xs font-medium text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
                    >
                      In Problems
                      <ArrowUpRight aria-hidden size={12} strokeWidth={1.75} />
                    </Link>
                  ) : null}
                </div>
              </Td>
              <Td className="py-1.5 whitespace-nowrap">
                {l.photoUrl ? (
                  <PhotoThumb
                    small
                    url={l.photoUrl}
                    label="Audit"
                    description={`${l.itemName} · audit for ${formatDate(audit.auditDate)} by ${audit.submittedBy?.name ?? 'Lab Manager'}.`}
                  />
                ) : (
                  <span className="text-xs text-ink-3">
                    <span aria-hidden>—</span>
                    <span className="sr-only">No photo</span>
                  </span>
                )}
              </Td>
            </Tr>
          );
        })}
      </tbody>
    </Table>
  );

  const renderGroupSection = ({
    id,
    heading,
    subtitle,
    emptyText,
    lines,
    withStudentCol,
    icon,
    iconClassName,
  }: {
    id: string;
    heading: string;
    subtitle: string;
    emptyText: string;
    lines: AuditLineView[];
    withStudentCol: boolean;
    icon: React.ReactNode;
    iconClassName: string;
  }) => {
    const presentCount = lines.filter((l) => l.mark === 'PRESENT').length;
    const missingCount = lines.filter((l) => l.mark === 'MISSING').length;

    return (
      <section
        aria-labelledby={id}
        className="min-w-0 overflow-hidden rounded-lg border border-line bg-surface shadow-card"
      >
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-6 gap-y-3 p-5">
          <div className="flex min-w-0 flex-1 items-center gap-3.5">
            <span
              className={`grid size-11 shrink-0 place-items-center rounded-2xl text-ink ${iconClassName}`}
            >
              {icon}
            </span>
            <div className="min-w-0">
              <h2 id={id} className="text-lg font-semibold tracking-[-0.025em] text-ink">
                {heading}
              </h2>
              <p className="mt-0.5 text-sm text-ink-2">{subtitle}</p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <span className="tabular inline-flex h-6 items-center rounded-full bg-neutral-bg px-2.5 text-xs font-semibold text-ink">
              {formatCount(lines.length)} {lines.length === 1 ? 'item' : 'items'}
            </span>
            {lines.length > 0 ? (
              <Badge tone="success" icon={CheckCircle2} className="tabular">
                {formatCount(presentCount)} present
              </Badge>
            ) : null}
            {missingCount > 0 ? (
              <Badge tone="danger" icon={TriangleAlert} className="tabular">
                {formatCount(missingCount)} missing
              </Badge>
            ) : null}
          </div>
        </div>
        {lines.length ? (
          renderGroupTable(lines, withStudentCol)
        ) : (
          <div className="mx-5 mb-5 rounded-2xl bg-[#f4f5f1] px-4 py-8 text-center text-sm text-ink-2">
            {emptyText}
          </div>
        )}
      </section>
    );
  };

  return (
    <div className="min-w-0">
      <PageHeader
        crumbs={[
          { label: 'Audits', href: '/cm/audits' },
          { label: `${audit.lab.name} · ${formatDate(audit.auditDate)}` },
        ]}
        title={title}
        badge={
          audit.missingCount > 0 ? (
            <Badge tone="danger" icon={TriangleAlert} className="tabular tracking-normal">
              {formatCount(audit.missingCount)} missing
            </Badge>
          ) : audit.submittedAt ? (
            <Badge tone="success" icon={CheckCircle2} className="tracking-normal">
              All present
            </Badge>
          ) : (
            <Badge tone="neutral" className="tracking-normal">
              Not submitted
            </Badge>
          )
        }
        description="Read-only audit record submitted by a Lab Manager. Results and evidence photos cannot be edited."
        actions={
          audit.missingCount > 0 ? (
            <Link href={problemsHref} className={buttonClass('secondary')}>
              View missing in Problems
              <ArrowUpRight aria-hidden size={14} strokeWidth={1.75} className="text-ink-2" />
            </Link>
          ) : undefined
        }
      />

      <section
        aria-label="Audit compliance summary"
        className="dot-board mb-6 min-w-0 rounded-[24px] p-4"
      >
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center h-8 gap-2 rounded-full border border-line bg-surface px-3.5 text-xs font-semibold text-ink">
            <Lock aria-hidden size={13} strokeWidth={1.75} className="text-ink-2" />
            Read-only compliance record
          </span>
          <span className="inline-flex h-8 items-center rounded-full border border-line bg-surface px-3.5 text-xs font-medium text-ink-2">
            {audit.submittedAt ? 'Submitted · Times in IST' : 'Not yet submitted'}
          </span>
        </div>
        <dl className="grid min-w-0 grid-cols-2 gap-3 pt-4 sm:grid-cols-3 min-[87.5rem]:grid-cols-[repeat(3,minmax(0,1fr))_minmax(0,1.15fr)_minmax(0,0.75fr)_minmax(0,1.1fr)]">
          <div className="min-w-0 rounded-2xl border border-line bg-surface p-4 shadow-card">
            <dt className="text-xs font-medium text-ink-2">Campus</dt>
            <dd className="mt-2 min-w-0 truncate text-base font-semibold text-ink">
              <Link
                href={`/cm/labs/${audit.lab.id}`}
                className="cursor-pointer text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
              >
                {audit.lab.name}
              </Link>
            </dd>
          </div>
          <div className="min-w-0 rounded-2xl border border-line bg-surface p-4 shadow-card">
            <dt className="text-xs font-medium text-ink-2">Audit date</dt>
            <dd className="tabular mt-2 text-base font-semibold whitespace-nowrap text-ink">
              {formatDate(audit.auditDate)}
            </dd>
          </div>
          <div className="min-w-0 rounded-2xl border border-line bg-surface p-4 shadow-card">
            <dt className="text-xs font-medium text-ink-2">Submitted by</dt>
            <dd className="mt-2 min-w-0 truncate text-base font-semibold text-ink">
              {audit.submittedBy?.name ?? <span className="font-normal text-ink-3">—</span>}
            </dd>
          </div>
          <div className="min-w-0 rounded-2xl border border-line bg-surface p-4 shadow-card">
            <dt className="text-xs font-medium text-ink-2">Submitted at (IST)</dt>
            <dd className="tabular mt-2 text-base font-semibold text-ink">
              {audit.submittedAt ? (
                formatDateTime(audit.submittedAt)
              ) : (
                <span className="text-ink-3">Not submitted</span>
              )}
            </dd>
          </div>
          <div className="min-w-0 rounded-2xl border border-line bg-surface p-4 shadow-card">
            <dt className="text-xs font-medium text-ink-2">Items checked</dt>
            <dd className="tabular mt-2 text-2xl font-semibold tracking-[-0.03em] text-ink">
              {formatCount(audit.lineCount)}
            </dd>
          </div>
          <div
            className={cn(
              'min-w-0 rounded-2xl border border-line p-4 shadow-card',
              audit.missingCount > 0 ? 'bg-coral' : audit.submittedAt ? 'bg-sage' : 'bg-surface',
            )}
          >
            <dt className="text-xs font-medium text-ink">Missing items</dt>
            <dd className="mt-2">
              {audit.missingCount > 0 ? (
                <Badge
                  tone="danger"
                  icon={TriangleAlert}
                  className="tabular h-auto! border-transparent! bg-transparent! p-0! text-2xl! tracking-[-0.03em] text-ink! [&_svg]:size-5!"
                >
                  {formatCount(audit.missingCount)} missing
                </Badge>
              ) : audit.submittedAt ? (
                <Badge
                  tone="success"
                  icon={CheckCircle2}
                  className="h-auto! border-transparent! bg-transparent! p-0! text-2xl! tracking-[-0.03em] text-ink! [&_svg]:size-5!"
                >
                  None
                </Badge>
              ) : (
                <span className="text-2xl font-semibold tracking-[-0.03em] text-ink-3">None</span>
              )}
            </dd>
          </div>
        </dl>
      </section>

      <div className="grid min-w-0 items-start gap-6">
        {renderGroupSection({
          id: 'group-in-lab',
          heading: 'In lab',
          subtitle: 'Equipment physically verified inside the lab.',
          emptyText: 'No in-lab items were recorded in this audit.',
          lines: inLab,
          withStudentCol: false,
          icon: <Building2 aria-hidden size={20} strokeWidth={1.75} />,
          iconClassName: 'bg-sage',
        })}

        {renderGroupSection({
          id: 'group-with-student',
          heading: 'With student',
          subtitle:
            'Equipment issued to students — Present means the Lab Manager confirmed with the student that they still hold it.',
          emptyText: 'No items were held by students during this audit.',
          lines: withStudents,
          withStudentCol: true,
          icon: <GraduationCap aria-hidden size={20} strokeWidth={1.75} />,
          iconClassName: 'bg-sky-soft',
        })}
      </div>

      <p className="mt-6 flex items-center gap-3.5 rounded-lg border border-line bg-surface p-4 text-sm text-ink-2 shadow-card">
        <span
          aria-hidden
          className="grid size-10 shrink-0 place-items-center rounded-2xl bg-lilac text-ink"
        >
          <Camera size={18} strokeWidth={1.75} />
        </span>
        <span>
          Photo evidence is required for items valued above ₹5,000 when marked Present. Photos are
          read-only and cannot be edited, replaced, or deleted.
        </span>
      </p>
    </div>
  );
}
