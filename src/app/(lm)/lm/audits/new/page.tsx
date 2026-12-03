import type { Metadata } from 'next';
import { requireLabManager } from '@/data-access/lm-server';
import { PageHeader } from '@/components/ui/PageHeader';
import { NewAuditForm } from '@/app/(lm)/lm/audits/new/NewAuditForm';

export const metadata: Metadata = { title: 'Start an audit' };

export default async function NewAuditPage() {
  const { today, lab } = await requireLabManager();
  return (
    <>
      <PageHeader
        title="Start an audit"
        crumbs={[{ label: 'Audits', href: '/lm/audits' }, { label: 'Start an audit' }]}
        description={`Choose the day you are checking ${lab.name}. The audit lists the items in your lab and the items students are holding.`}
      />
      <NewAuditForm today={today} />
    </>
  );
}
