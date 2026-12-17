import { RotateCcw, Users } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { StaffListQuery } from '@/contracts';
import { getDataSource, requireCentralManagerContext } from '@/data-access/server';
import { getHttpRuntime } from '@/server/http/runtime';
import { StudentListQuery, studentsService } from '@/server/services/people/students-service';
import { formatCount } from '@/client/format';
import { first, parseQuery, type RawSearchParams } from '@/client/search-params';
import { DeactivatePersonButton } from '@/app/(cm)/cm/people/_components/DeactivatePersonButton';
import { ImportStudentsDrawer } from '@/app/(cm)/cm/people/_components/ImportStudentsDrawer';
import { PersonFormDrawer } from '@/app/(cm)/cm/people/_components/PersonFormDrawer';
import { StudentFormDrawer } from '@/app/(cm)/cm/people/_components/StudentFormDrawer';
import { StudentRowActions } from '@/app/(cm)/cm/people/_components/StudentRowActions';
import { displayRole } from '@/components/copy/labels';
import { AccountBadge } from '@/components/domain/StatusBadge';
import { Badge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterSelect, SearchField, Toolbar } from '@/components/ui/ListToolbar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { Table, Td, Th, Tr } from '@/components/ui/Table';
import { Tabs } from '@/components/ui/Tabs';
import { Tooltip } from '@/components/ui/Tooltip';

export const metadata: Metadata = { title: 'People' };

function LabsCell({
  labs,
  tooltipSide = 'top',
}: {
  labs: { id: string; name: string }[];
  tooltipSide?: 'top' | 'bottom';
}) {
  if (!labs.length) return <span className="text-ink-3">Not assigned</span>;

  const firstLab = labs[0]!.name;
  if (labs.length === 1) {
    return (
      <span title={firstLab} className="block truncate text-ink">
        {firstLab}
      </span>
    );
  }

  const all = labs.map((l) => l.name);
  const moreCount = labs.length - 1;

  return (
    <Tooltip text={all.join('\n')} side={tooltipSide} className="flex w-full min-w-0 items-center">
      <span className="flex min-w-0 items-center gap-1.5">
        <span className="truncate text-ink">{firstLab}</span>
        <button
          type="button"
          aria-label={`All ${labs.length} assigned labs: ${all.join(', ')}`}
          className="tabular inline-flex h-5 shrink-0 cursor-pointer items-center rounded-md border border-accent-line bg-accent-subtle px-1.5 text-xs font-medium text-accent transition-colors duration-150 hover:border-accent hover:bg-selected"
        >
          +{moreCount}
        </button>
      </span>
    </Tooltip>
  );
}

/** S-03 People: Staff (Lab Managers & Instructors) and Students management. */
export default async function PeoplePage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const sp = await searchParams;
  const tab = first(sp.tab) === 'students' ? 'students' : 'staff';
  const data = getDataSource();
  const labs = await data.listLabs({ page: 1, pageSize: 100 });
  const labOptions = labs.data.map((l) => ({ ...l, collegeName: l.collegeName }));

  if (tab === 'students') {
    const [{ ctx }, runtime] = await Promise.all([
      requireCentralManagerContext(),
      getHttpRuntime(),
    ]);
    const query = parseQuery(StudentListQuery, sp);
    const students = await studentsService.list(runtime.deps, ctx, query);
    const hasFilters = Boolean(query.q || query.labId || query.status);

    return (
      <>
        <PageHeader
          title="People"
          description="Lab Manager, Instructor, and Student accounts."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <ImportStudentsDrawer />
              <StudentFormDrawer labs={labOptions} />
            </div>
          }
        />

        <Tabs
          label="Account group"
          current="students"
          tabs={[
            { key: 'staff', href: '/cm/people', label: 'Staff' },
            { key: 'students', href: '/cm/people?tab=students', label: 'Students' },
          ]}
        />

        <Toolbar
          count={`${formatCount(students.page.total)} ${students.page.total === 1 ? 'student' : 'students'}`}
        >
          <SearchField label="Search students" placeholder="Search name, NIAT ID, or campus" />
          <FilterSelect
            label="Campus"
            param="labId"
            allLabel="All campuses"
            options={labs.data.map((l) => ({ value: l.id, label: l.name }))}
          />
          <FilterSelect
            label="Account"
            param="status"
            allLabel="All accounts"
            options={[
              { value: 'ACTIVE', label: 'Active' },
              { value: 'DEACTIVATED', label: 'Deactivated' },
            ]}
          />
          {hasFilters ? (
            <Link
              href="/cm/people?tab=students"
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-ink-2 transition-colors duration-150 hover:bg-subtle hover:text-brand-navy"
            >
              <RotateCcw aria-hidden size={13} strokeWidth={1.75} />
              Reset filters
            </Link>
          ) : null}
        </Toolbar>

        {students.data.length ? (
          <Table caption="Students" fixed>
            <thead>
              <tr>
                <Th className="w-[24%]">Name</Th>
                <Th className="w-[20%]">NIAT ID</Th>
                <Th className="w-[24%]">Campus</Th>
                <Th className="w-[110px]">Account</Th>
                <Th className="w-[180px]">
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {students.data.map((s) => (
                <Tr key={s.id}>
                  <Td truncate>
                    <Link
                      href={`/cm/students/${s.id}`}
                      title={s.name}
                      className="block cursor-pointer truncate font-medium text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
                    >
                      {s.name}
                    </Link>
                  </Td>
                  <Td truncate className="font-mono text-ink-2">
                    <span title={s.niatId}>{s.niatId || '—'}</span>
                  </Td>
                  <Td truncate className="text-ink-2">
                    <span title={s.lab?.name ?? s.collegeName ?? ''}>
                      {s.lab?.name ?? s.collegeName ?? (
                        <span className="text-ink-3">Unassigned</span>
                      )}
                    </span>
                  </Td>
                  <Td className="whitespace-nowrap">
                    <AccountBadge status={s.status} />
                  </Td>
                  <Td className="text-right whitespace-nowrap">
                    {s.status === 'ACTIVE' ? (
                      <StudentRowActions
                        student={{
                          id: s.id,
                          name: s.name,
                          niatId: s.niatId,
                          version: s.version,
                        }}
                      />
                    ) : null}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <EmptyState
            icon={Users}
            title={hasFilters ? 'No students match these filters' : 'No students yet'}
            action={
              hasFilters ? (
                <LinkButton href="/cm/people?tab=students" size="sm">
                  Reset filters
                </LinkButton>
              ) : undefined
            }
          >
            {hasFilters
              ? 'Clear the search or choose another campus or account status.'
              : 'Add students individually or import a CSV list with their NIAT IDs.'}
          </EmptyState>
        )}

        <Pagination page={students.page} path="/cm/people" params={{ ...sp, tab: 'students' }} />
      </>
    );
  }

  const query = parseQuery(StaffListQuery, sp);
  const people = await data.listStaff(query);
  const hasFilters = Boolean(query.q || query.role || query.status);

  return (
    <>
      <PageHeader
        title="People"
        description="Lab Manager, Instructor, and Student accounts."
        actions={<PersonFormDrawer mode="create" labs={labOptions} />}
      />

      <Tabs
        label="Account group"
        current="staff"
        tabs={[
          { key: 'staff', href: '/cm/people', label: 'Staff' },
          { key: 'students', href: '/cm/people?tab=students', label: 'Students' },
        ]}
      />

      <Toolbar
        count={`${formatCount(people.page.total)} ${people.page.total === 1 ? 'person' : 'people'}`}
      >
        <SearchField label="Search people" placeholder="Search name, NIAT ID, or email" />
        <FilterSelect
          label="Role"
          param="role"
          allLabel="All roles"
          options={[
            { value: 'LAB_ASSOCIATE', label: displayRole('LAB_ASSOCIATE') },
            { value: 'INSTRUCTOR', label: displayRole('INSTRUCTOR') },
          ]}
        />
        <FilterSelect
          label="Account"
          param="status"
          allLabel="All accounts"
          options={[
            { value: 'ACTIVE', label: 'Active' },
            { value: 'DEACTIVATED', label: 'Deactivated' },
          ]}
        />
        {hasFilters ? (
          <Link
            href="/cm/people"
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-ink-2 transition-colors duration-150 hover:bg-subtle hover:text-brand-navy"
          >
            <RotateCcw aria-hidden size={13} strokeWidth={1.75} />
            Reset filters
          </Link>
        ) : null}
      </Toolbar>

      {people.data.length ? (
        <Table caption="People" fixed>
          <thead>
            <tr>
              <Th className="w-[20%]">Name</Th>
              <Th className="w-[26%]">NIAT ID</Th>
              <Th className="w-[126px]">Role</Th>
              <Th className="w-[22%]">Labs</Th>
              <Th className="w-[112px]">Account</Th>
              <Th className="w-[104px]">
                <span className="sr-only">Actions</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {people.data.map((p, index) => (
              <Tr key={p.id}>
                <Td truncate>
                  <Link
                    href={`/cm/people/${p.id}`}
                    title={p.name}
                    className="block cursor-pointer truncate font-medium text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
                  >
                    {p.name}
                  </Link>
                </Td>
                <Td truncate className="font-mono text-ink-2">
                  <span title={p.niatId}>{p.niatId || '—'}</span>
                </Td>
                <Td className="whitespace-nowrap">
                  <Badge tone={p.role === 'LAB_ASSOCIATE' ? 'info' : 'neutral'}>
                    {displayRole(p.role)}
                  </Badge>
                </Td>
                <Td>
                  <LabsCell
                    labs={p.labs}
                    tooltipSide={index === 0 && people.data.length > 1 ? 'bottom' : 'top'}
                  />
                </Td>
                <Td className="whitespace-nowrap">
                  <AccountBadge status={p.status} />
                </Td>
                <Td className="text-right whitespace-nowrap">
                  {p.status === 'ACTIVE' ? (
                    <DeactivatePersonButton
                      size="sm"
                      person={{
                        id: p.id,
                        name: p.name,
                        version: p.version,
                        labs: p.labs.map((l) => l.name),
                      }}
                      handOverHref={
                        p.role === 'LAB_ASSOCIATE' && p.labs.length
                          ? `/cm/people/${p.id}/replace`
                          : undefined
                      }
                    />
                  ) : null}
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <EmptyState
          icon={Users}
          title={hasFilters ? 'No people match these filters' : 'No people yet'}
          action={
            hasFilters ? (
              <LinkButton href="/cm/people" size="sm">
                Reset filters
              </LinkButton>
            ) : undefined
          }
        >
          {hasFilters
            ? 'Clear the search or choose another role or account status.'
            : 'Add Lab Manager and Instructor accounts to assign campus labs.'}
        </EmptyState>
      )}

      <Pagination page={people.page} path="/cm/people" params={sp} />
    </>
  );
}
