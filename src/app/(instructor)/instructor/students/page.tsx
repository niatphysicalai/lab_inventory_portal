import { ChevronRight, Clock, GraduationCap, UserCheck, Users } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { InstructorStudentsFilter } from '@/app/(instructor)/instructor/students/_components/InstructorStudentsFilter';
import { formatCount, plural, units } from '@/client/format';
import { first, type RawSearchParams } from '@/client/search-params';
import { Badge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { SearchField, Toolbar } from '@/components/ui/ListToolbar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Sub, Table, Td, Th, Tr } from '@/components/ui/Table';
import { listInstructorStudents } from '@/data-access/instructor/queries';

export const metadata: Metadata = { title: 'Student records' };

export default async function InstructorStudentsPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const raw = await searchParams;
  const labId = first(raw.labId);
  const q = first(raw.q);

  const { assignedLabs, students } = await listInstructorStudents({ labId, q });
  const hasActiveFilter = Boolean(q?.trim() || (labId && assignedLabs.some((l) => l.id === labId)));

  return (
    <div className="min-w-0">
      <PageHeader
        title="Student records"
        description="Inspect equipment currently held and previously borrowed by students at your assigned campuses."
      />

      <Toolbar count={plural(students.length, 'student')}>
        <SearchField label="Search student name or ID" placeholder="Search student name or ID" />
        {assignedLabs.length > 1 ? <InstructorStudentsFilter labs={assignedLabs} /> : null}
      </Toolbar>

      {students.length > 0 ? (
        <Table
          caption="Students at your assigned campuses"
          className="max-xl:[&_td]:px-2.5 max-xl:[&_th]:px-2.5 max-lg:[&_th]:whitespace-normal [&_td:first-child]:pl-5! [&_td:last-child]:pr-5! [&_th:first-child]:pl-5 [&_th:last-child]:pr-5"
        >
          <thead>
            <tr>
              <Th>Student</Th>
              <Th>Student ID</Th>
              <Th>Campus</Th>
              <Th align="right">Currently held</Th>
              <Th align="right">Pending requests</Th>
              <Th align="right">
                <span className="sr-only">Actions</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {students.map((s) => {
              const transitNotes: string[] = [];
              if (s.awaitingAcceptanceUnits > 0) {
                transitNotes.push(`${units(s.awaitingAcceptanceUnits)} awaiting acceptance`);
              }
              if (s.returningUnits > 0) {
                transitNotes.push(`${units(s.returningUnits)} returning`);
              }

              return (
                <Tr key={s.id}>
                  <Td>
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="hidden size-10 shrink-0 place-items-center rounded-2xl bg-[#f4f5f1] text-ink lg:grid">
                        <GraduationCap aria-hidden="true" size={18} strokeWidth={1.75} />
                      </span>
                      <Link
                        href={`/instructor/students/${s.id}`}
                        className="min-w-0 cursor-pointer font-semibold text-brand-navy transition-colors duration-150 hover:text-accent hover:underline"
                      >
                        {s.name}
                      </Link>
                    </div>
                  </Td>
                  <Td>
                    {s.studentNumber ? (
                      <span className="font-mono text-[13px] text-ink-2">{s.studentNumber}</span>
                    ) : (
                      <span className="text-ink-3">—</span>
                    )}
                  </Td>
                  <Td className="text-ink-2">{s.lab.name}</Td>
                  <Td align="right">
                    <div className="flex flex-col items-end">
                      {s.currentlyHeldUnits > 0 ? (
                        <Badge tone="info" icon={UserCheck} className="tabular">
                          {units(s.currentlyHeldUnits)}
                        </Badge>
                      ) : (
                        <span className="tabular text-ink-3">0</span>
                      )}
                      {transitNotes.length > 0 ? (
                        <Sub>
                          <span className="tabular text-warning-fg">
                            {transitNotes.join(' · ')}
                          </span>
                        </Sub>
                      ) : null}
                    </div>
                  </Td>
                  <Td align="right">
                    {s.pendingRequestCount > 0 ? (
                      <Badge tone="warning" icon={Clock} className="tabular">
                        {formatCount(s.pendingRequestCount)}
                      </Badge>
                    ) : (
                      <span className="tabular text-ink-3">0</span>
                    )}
                  </Td>
                  <Td align="right" className="whitespace-nowrap">
                    <Link
                      href={`/instructor/students/${s.id}`}
                      className="inline-flex cursor-pointer items-center gap-1 font-medium text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
                    >
                      View records
                      <ChevronRight aria-hidden="true" size={14} strokeWidth={1.75} />
                    </Link>
                  </Td>
                </Tr>
              );
            })}
          </tbody>
        </Table>
      ) : (
        <EmptyState
          icon={Users}
          title={hasActiveFilter ? 'No matching students' : 'No student records yet'}
          action={
            hasActiveFilter ? (
              <LinkButton variant="secondary" size="sm" href="/instructor/students">
                Clear filters
              </LinkButton>
            ) : undefined
          }
        >
          {hasActiveFilter
            ? 'No students match your current search or campus filter.'
            : 'Students from your assigned campuses will appear here once they sign in through NxtWave SSO.'}
        </EmptyState>
      )}
    </div>
  );
}
