import {
  Building2,
  CheckCircle2,
  Clock,
  GraduationCap,
  MessageSquareWarning,
  RotateCcw,
  ShieldCheck,
  UserCog,
  type LucideIcon,
} from 'lucide-react';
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
import { Pagination } from '@/components/ui/Pagination';
import { PageHeader } from '@/components/ui/PageHeader';
import { Sub, Table, Td, Th, Tr } from '@/components/ui/Table';
import { Tabs } from '@/components/ui/Tabs';
import { cn } from '@/components/ui/cn';

export const metadata: Metadata = { title: 'Private reports' };

const STATUS_STYLE: Record<StudentIssueStatus, [Tone, LucideIcon]> = {
  OPEN: ['warning', Clock],
  VERIFIED: ['info', ShieldCheck],
  RESOLVED: ['success', CheckCircle2],
};

const CATEGORY_TONE: Record<StudentIssueCategory, Tone> = {
  LAB_MANAGER: 'warning',
  INSTRUCTOR: 'info',
  LAB_FACILITIES: 'neutral',
};

/** Decorative tile per category; the category name stays in its own column. */
const CATEGORY_TILE: Record<StudentIssueCategory, { icon: LucideIcon; fill: string }> = {
  LAB_MANAGER: { icon: UserCog, fill: 'bg-apricot' },
  INSTRUCTOR: { icon: GraduationCap, fill: 'bg-sky-soft' },
  LAB_FACILITIES: { icon: Building2, fill: 'bg-sage' },
};

/** Central Manager view to review, verify, and resolve issues escalated directly by students. */
export default async function CentralManagerStudentIssuesPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const { ctx } = await requireCentralManagerContext();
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
  const [{ rows, counts, page }, labs] = await Promise.all([
    listAllStudentIssues(runtime.deps.db, ctx, {
      status,
      category,
      labId,
      page: Number(first(sp.page)),
    }),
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
        title="Private reports"
        description="Issues escalated directly by students and staff regarding Lab Managers, Instructors, or lab facilities. Review and verify each report."
      />

      <div className="mb-6 flex min-w-0 flex-wrap items-center justify-between gap-x-6 gap-y-3 [&>div]:mb-0! [&>div]:border-0! [&>div]:bg-transparent! [&>div]:p-0! [&>div]:shadow-none! [&>nav]:mb-0!">
        <Tabs
          label="Report status"
          current={status}
          tabs={[
            { key: 'OPEN', label: `Open (${counts.open})`, href: tabHref('open') },
            { key: 'VERIFIED', label: `Verified (${counts.verified})`, href: tabHref('verified') },
            { key: 'RESOLVED', label: `Resolved (${counts.resolved})`, href: tabHref('resolved') },
          ]}
        />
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
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={MessageSquareWarning}
          title={
            status === 'OPEN'
              ? 'No open reports'
              : status === 'VERIFIED'
                ? 'No verified reports'
                : 'No resolved reports'
          }
        >
          {hasFilters
            ? 'No reports match your current filters.'
            : status === 'OPEN'
              ? 'All reports have been verified.'
              : 'Verified or resolved reports will appear here.'}
        </EmptyState>
      ) : (
        <Table
          caption="Report reports escalated to the Central Manager"
          className="[&_td]:px-3 xl:[&_td]:px-4 [&_th]:px-3 xl:[&_th]:px-4"
        >
          <thead>
            <tr>
              <Th>Reporter &amp; campus</Th>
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
            {rows.map((issue) => {
              const tile = CATEGORY_TILE[issue.category];
              return (
                <Tr key={issue.id} className="[&>td]:py-5 [&>td]:align-top!">
                  <Td className="max-w-[240px] min-w-[150px] break-words">
                    <Link
                      href={`/cm/${issue.student.role === 'STUDENT' ? 'students' : 'people'}/${issue.student.id}`}
                      className="font-semibold text-accent hover:underline"
                    >
                      {issue.student.name}
                    </Link>
                    <Sub>
                      {issue.student.niatId ?? issue.student.studentId ?? '—'}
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
                  <Td className="max-w-[520px] min-w-[220px] xl:min-w-[280px]">
                    <div className="flex min-w-0 items-start gap-3">
                      <span
                        aria-hidden
                        className={cn(
                          'hidden size-10 shrink-0 place-items-center rounded-2xl text-ink xl:grid',
                          tile.fill,
                        )}
                      >
                        <tile.icon size={18} strokeWidth={1.75} />
                      </span>
                      <div className="min-w-0 flex-1 break-words">
                        <span className="block text-base font-semibold tracking-[-0.01em] text-ink">
                          {issue.subject}
                        </span>
                        <p className="mt-1 text-sm whitespace-pre-wrap text-ink-2">
                          {issue.description}
                        </p>
                        {issue.events.length > 1 ? (
                          <details className="mt-2 text-xs">
                            <summary className="cursor-pointer text-accent">Review history</summary>
                            {issue.events.map((e) => (
                              <p key={e.status} className="mt-2">
                                {formatDateTime(e.at)} · {e.status} {e.note}
                              </p>
                            ))}
                          </details>
                        ) : null}
                        {issue.verificationNote ? (
                          <div className="mt-3 rounded-2xl bg-[#f4f5f1] px-3.5 py-2.5 text-xs text-ink-2">
                            <span className="font-semibold text-ink">
                              Note{issue.verifiedBy ? ` (${issue.verifiedBy.name})` : ''}:{' '}
                            </span>
                            {issue.verificationNote}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </Td>
                  <Td className="tabular xl:whitespace-nowrap text-xs text-ink-2">
                    {formatDateTime(issue.createdAt)}
                  </Td>
                  <Td className="xl:whitespace-nowrap">
                    <Badge
                      tone={STATUS_STYLE[issue.status][0]}
                      icon={STATUS_STYLE[issue.status][1]}
                    >
                      {STUDENT_ISSUE_STATUS_LABELS[issue.status]}
                    </Badge>
                    {issue.verifiedAt ? <Sub>{formatDateTime(issue.verifiedAt)}</Sub> : null}
                  </Td>
                  <Td align="right">
                    <div className="flex justify-end text-left">
                      <VerifyIssueButton issue={issue} />
                    </div>
                  </Td>
                </Tr>
              );
            })}
          </tbody>
        </Table>
      )}
      <Pagination page={page} path="/cm/student-issues" params={sp} />
    </div>
  );
}
