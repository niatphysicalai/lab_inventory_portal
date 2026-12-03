import { ClipboardCheck } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { lmAudits } from '@/data-access/lm/audits';
import { formatCount, formatDate, formatDateTime } from '@/client/format';
import { Badge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { Table, Td, Th, Tr } from '@/components/ui/Table';

export const metadata: Metadata = { title: 'Audits' };

/** Audits of this lab (FR-16). Audits in progress come first so they are easy to finish. */
export default async function LmAuditsPage() {
  const audits = await lmAudits();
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
      {audits.length ? (
        <Table caption="Audits of your lab">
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
                <Td className="whitespace-nowrap">{formatDate(a.auditDate)}</Td>
                <Td>
                  {a.state === 'SUBMITTED' ? (
                    <Badge tone="success" marker="●">
                      Submitted
                    </Badge>
                  ) : (
                    <Badge tone="warning" marker="◐">
                      In progress
                    </Badge>
                  )}
                </Td>
                <Td align="right">
                  {formatCount(a.markedCount)} of {formatCount(a.lineCount)}
                </Td>
                <Td align="right">
                  {a.state === 'SUBMITTED' ? (
                    a.missingCount ? (
                      <span className="font-medium text-danger-fg">▲ {a.missingCount}</span>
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
                    <span className="block text-xs text-ink-3">
                      {formatDateTime(a.submittedAt)}
                    </span>
                  ) : null}
                </Td>
                <Td align="right">
                  <Link href={`/lm/audits/${a.id}`} className="text-accent hover:underline">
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
