import type { Metadata } from 'next';
import { requireStudent } from '@/data-access/student-server';
import { listOwnStudentIssues } from '@/server/services/overview/student-issues-service';
import { PageHeader } from '@/components/ui/PageHeader';
import { ReportIssueClient } from '@/app/(student)/student/issues/_components/ReportIssueClient';

export const metadata: Metadata = { title: 'Report issue' };

/** Student page to escalate Lab Manager, Instructor, or Lab Facility issues directly to the Central Manager. */
export default async function StudentIssuesPage() {
  const { deps, user, lab } = await requireStudent();
  const issues = await listOwnStudentIssues(deps.db, user.id);

  return (
    <div className="min-w-0">
      <PageHeader
        title="Report an issue to Central Manager"
        description="Raise concerns about your Lab Manager, Instructor, or lab facilities directly with the Central Lab Manager."
      />
      <ReportIssueClient labName={lab?.name ?? null} issues={issues} />
    </div>
  );
}
