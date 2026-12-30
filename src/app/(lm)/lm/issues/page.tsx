import type { Metadata } from 'next';
import { PageHeader } from '@/components/ui/PageHeader';
import { ReportIssueClient } from '@/components/domain/ReportIssueClient';

export const metadata: Metadata = { title: 'Report issue' };

/** Student page to escalate Lab Manager, Instructor, or Lab Facility issues directly to the Central Manager. */
export default async function StaffIssuesPage() {
  return (
    <div className="min-w-0">
      <PageHeader
        title="Report an issue to Central Manager"
        description="Raise concerns about a Lab Manager, Instructor, or lab facilities directly with the Central Lab Manager."
      />
      <ReportIssueClient labName={null} />
    </div>
  );
}
