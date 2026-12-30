import { istDay } from '@/domain/time';
import { CalendarDays, CheckCircle2, ClipboardCheck, Clock, TriangleAlert } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { lmAudits } from '@/data-access/lm/audits';
import { formatCount, formatDate, formatDateTime } from '@/client/format';
import { cn } from '@/components/ui/cn';
import { ACTION_TABLE, CARD, IconTile } from '@/components/lm/parts';
import { Badge } from '@/components/ui/Badge';
import { LinkButton, buttonClass } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { Table, Td, Th, Tr } from '@/components/ui/Table';

export const metadata: Metadata = { title: 'Audits' };

/** Audits of this lab (FR-16). Audits in progress come first so they are easy to finish. */
export default async function LmAuditsPage() {
  const audits = await lmAudits();
  const month = istDay(new Date()).slice(0, 7);
  const current = audits.filter((a) => a.auditDate.startsWith(month));
  const submitted = current.find((a) => a.state === 'SUBMITTED');
  const draft = current.find((a) => a.state !== 'SUBMITTED');
  return (
    <>
      <PageHeader
        title="Audits"
        description="Check that everything in your lab, and everything students are holding, is accounted for."
        actions={
          <LinkButton variant="primary" href="/lm/audits/new">
            Start an audit
          </LinkButton>
        }
      />
      <section className={cn(CARD, 'mb-6 flex flex-wrap items-center justify-between gap-4 p-5')}>
        <IconTile className="size-11 bg-lilac">
          <CalendarDays strokeWidth={1.75} />
        </IconTile>
        <div className="min-w-0 flex-1 basis-72">
          <h2 className="text-lg font-semibold tracking-[-0.02em] text-ink">
            Monthly inventory audit ·{' '}
            {new Date(month + '-01').toLocaleDateString('en-IN', {
              month: 'long',
              year: 'numeric',
              timeZone: 'Asia/Kolkata',
            })}
          </h2>
          <p className="mt-1 text-sm text-ink-2">
            {submitted
              ? `Submitted · ${submitted.lineCount} lines checked · ${submitted.missingCount} missing`
              : draft
                ? `${draft.markedCount} of ${draft.lineCount} lines checked`
                : 'No audit submitted this month. Compare physical counts with the recorded quantities.'}
          </p>
          <p className="mt-0.5 text-xs text-ink-3">Optional. The day-end checklist is separate.</p>
        </div>
        <LinkButton
          href={draft || submitted ? `/lm/audits/${(draft ?? submitted)!.id}` : '/lm/audits/new'}
        >
          {draft ? 'Continue audit' : submitted ? 'View audit' : 'Start monthly audit'}
        </LinkButton>
      </section>
      {audits.length ? (
        <Table caption="Audits of your lab" className={ACTION_TABLE}>
          <thead>
            <tr>
              <Th className="whitespace-nowrap">Audit date</Th>
              <Th>Status</Th>
              <Th align="right">Items marked</Th>
              <Th align="right">Missing</Th>
              <Th>Submitted by</Th>
              <Th>
                <span className="sr-only">Actions</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {audits.map((a) => (
              <Tr key={a.id}>
                <Td className="whitespace-nowrap">
                  <span className="flex items-center gap-3 font-semibold text-ink">
                    <IconTile
                      className={
                        a.state !== 'SUBMITTED'
                          ? 'bg-apricot'
                          : a.missingCount
                            ? 'bg-coral'
                            : 'bg-sage'
                      }
                    >
                      <ClipboardCheck strokeWidth={1.75} />
                    </IconTile>
                    {formatDate(a.auditDate)}
                  </span>
                </Td>
                <Td>
                  {a.state === 'SUBMITTED' ? (
                    <Badge tone="success" icon={CheckCircle2}>
                      Submitted
                    </Badge>
                  ) : (
                    <Badge tone="warning" icon={Clock}>
                      In progress
                    </Badge>
                  )}
                </Td>
                <Td align="right">
                  <span className="text-base font-semibold text-ink">
                    {formatCount(a.markedCount)}
                  </span>{' '}
                  of {formatCount(a.lineCount)}
                </Td>
                <Td align="right">
                  {a.state === 'SUBMITTED' ? (
                    a.missingCount ? (
                      <Badge tone="danger" icon={TriangleAlert} className="tabular">
                        {a.missingCount}
                      </Badge>
                    ) : (
                      <span className="text-ink-3">None</span>
                    )
                  ) : (
                    ''
                  )}
                </Td>
                <Td>
                  {a.submittedByName}
                  {a.submittedAt ? (
                    <span className="tabular mt-0.5 block text-xs text-ink-3">
                      {formatDateTime(a.submittedAt)}
                    </span>
                  ) : null}
                </Td>
                <Td align="right">
                  <Link href={`/lm/audits/${a.id}`} className={buttonClass('secondary', 'sm')}>
                    {a.state === 'SUBMITTED' ? 'View' : 'Continue'}
                  </Link>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <EmptyState icon={ClipboardCheck} title="No audits yet">
          Start an audit to check your lab. You can choose today or an earlier date.
        </EmptyState>
      )}
    </>
  );
}
