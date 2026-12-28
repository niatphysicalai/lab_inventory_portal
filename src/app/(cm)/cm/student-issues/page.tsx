import { MessageSquareWarning, RotateCcw } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import {
  STUDENT_ISSUE_CATEGORIES,
  STUDENT_ISSUE_CATEGORY_LABELS,
  STUDENT_ISSUE_STATUS_LABELS,
  type StudentIssueCategory,
  type StudentIssueStatus,
} from '@/contracts/student-issues';
import { getDataSource, requireCentralManagerContext } from '@/data-access/server';
import { getHttpRuntime } from '@/server/http/runtime';
import { listAllStudentIssues } from '@/server/services/overview/student-issues-service';
import { formatDateTime } from '@/client/format';
import { first, type RawSearchParams } from '@/client/search-params';
import { VerifyIssueButton } from '@/app/(cm)/cm/student-issues/_components/VerifyIssueButton';
import { Badge, type Tone } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterSelect, Toolbar } from '@/components/ui/ListToolbar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Sub, Table, Td, Th, Tr } from '@/components/ui/Table';
import { Tabs } from '@/components/ui/Tabs';

export const metadata: Metadata = { title: 'Student issues' };

const STATUS_TONE: Record<StudentIssueStatus, Tone> = {
  OPEN: 'warning',
  VERIFIED: 'info',
  RESOLVED: 'success',
};

const CATEGORY_TONE: Record<StudentIssueCategory, Tone> = {
  LAB_MANAGER: 'warning',
  INSTRUCTOR: 'info',
  LAB_FACILITIES: 'neutral',
};

/** Central Manager view to review, verify, and resolve issues escalated directly by students. */
export default async function CentralManagerStudentIssuesPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  await requireCentralManagerContext();
  const sp = await searchParams;
  const tabParam = first(sp.tab);
  const status: StudentIssueStatus =
    tabParam === 'verified' ? 'VERIFIED' : tabParam === 'resolved' ? 'RESOLVED' : 'OPEN';
  const catParam = first(sp.category);
  const category = (STUDENT_ISSUE_CATEGORIES as readonly string[]).includes(catParam ?? '')
    ? (catParam as StudentIssueCategory)
    : undefined;
  const labId = first(sp.labId) || undefined;

  const data = getDataSource();
  const runtime = await getHttpRuntime();
  const [{ rows, counts }, labs] = await Promise.all([
    listAllStudentIssues(runtime.deps.db, { status, category, labId }),
    data.listLabOptions(),
  ]);

  const tabHref = (t: string) => {
    const p = new URLSearchParams();
    p.set('tab', t);
    if (category) p.set('category', category);
    if (labId) p.set('labId', labId);
    return `/cm/student-issues?${p.toString()}`;
  };

  const hasFilters = Boolean(category || labId);

  return (
    <div className="min-w-0">
      <PageHeader
        title="Student issues"
        description="Issues escalated directly by students regarding Lab Managers, Instructors, or lab facilities. Review and verify each report."
      />

      <div className="mb-4">
        <Tabs
          label="Student issue status"
          current={status}
          tabs={[
            { key: 'OPEN', label: `Open (${counts.open})`, href: tabHref('open') },
            { key: 'VERIFIED', label: `Verified (${counts.verified})`, href: tabHref('verified') },
            { key: 'RESOLVED', label: `Resolved (${counts.resolved})`, href: tabHref('resolved') },
          ]}
        />
      </div>

      <Toolbar>
        <FilterSelect
          param="category"
          label="Category"
          allLabel="All categories"
          options={STUDENT_ISSUE_CATEGORIES.map((c) => ({
            value: c,
            label: STUDENT_ISSUE_CATEGORY_LABELS[c],
          }))}
        />
        <FilterSelect
          param="labId"
          label="Campus"
          allLabel="All campuses"
          options={labs.map((l) => ({ value: l.id, label: l.name }))}
        />
        {hasFilters ? (
          <LinkButton
            href={`/cm/student-issues?tab=${tabParam ?? 'open'}`}
            size="sm"
            icon={RotateCcw}
          >
            Reset
          </LinkButton>
        ) : null}
      </Toolbar>

      {rows.length === 0 ? (
        <EmptyState
          icon={MessageSquareWarning}
          title={
            status === 'OPEN'
              ? 'No open student issues'
              : status === 'VERIFIED'
                ? 'No verified student issues'
                : 'No resolved student issues'
          }
        >
          {hasFilters
            ? 'No student issue reports match your current filters.'
            : status === 'OPEN'
              ? 'All student-reported issues have been verified.'
              : 'Verified or resolved student issues will appear here.'}
        </EmptyState>
      ) : (
        <Table caption="Student issue reports escalated to the Central Manager">
          <thead>
            <tr>
              <Th>Student &amp; campus</Th>
              <Th>Category</Th>
              <Th>Issue</Th>
              <Th>Submitted</Th>
              <Th>Status</Th>
              <Th align="right">
                <span className="sr-only">Actions</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((issue) => (
              <Tr key={issue.id}>
                <Td className="min-w-[180px]">
                  <Link
                    href={`/cm/students/${issue.student.id}`}
                    className="font-medium text-accent hover:underline"
                  >
                    {issue.student.name}
                  </Link>
                  <Sub>
                    {issue.student.niatId ?? issue.student.studentId ?? 'Student'}
                    {issue.lab ? ` · ${issue.lab.name}` : ''}
                  </Sub>
                  {issue.lab && (issue.lab.labManagerName || issue.lab.instructorName) ? (
                    <Sub>
                      {issue.lab.labManagerName ? `LM: ${issue.lab.labManagerName}` : ''}
                      {issue.lab.labManagerName && issue.lab.instructorName ? ' · ' : ''}
                      {issue.lab.instructorName ? `Inst: ${issue.lab.instructorName}` : ''}
                    </Sub>
                  ) : null}
                </Td>
                <Td className="whitespace-nowrap">
                  <Badge tone={CATEGORY_TONE[issue.category]}>
                    {STUDENT_ISSUE_CATEGORY_LABELS[issue.category]}
                  </Badge>
                </Td>
                <Td className="min-w-[280px] max-w-[440px]">
                  <span className="block font-semibold text-ink">{issue.subject}</span>
                  <p className="mt-1 whitespace-pre-wrap text-xs text-ink-2">{issue.description}</p>
                  {issue.verificationNote ? (
                    <div className="mt-2 rounded border border-line bg-subtle/60 px-2.5 py-1.5 text-xs text-ink-2">
                      <span className="font-medium text-brand-navy">
                        Note{issue.verifiedBy ? ` (${issue.verifiedBy.name})` : ''}:{' '}
                      </span>
                      {issue.verificationNote}
                    </div>
                  ) : null}
                </Td>
                <Td className="whitespace-nowrap text-xs text-ink-2">
                  {formatDateTime(issue.createdAt)}
                </Td>
                <Td className="whitespace-nowrap">
                  <Badge tone={STATUS_TONE[issue.status]} marker="●">
                    {STUDENT_ISSUE_STATUS_LABELS[issue.status]}
                  </Badge>
                  {issue.verifiedAt ? <Sub>{formatDateTime(issue.verifiedAt)}</Sub> : null}
                </Td>
                <Td align="right" className="whitespace-nowrap">
                  <VerifyIssueButton issue={issue} />
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </div>
  );
}
