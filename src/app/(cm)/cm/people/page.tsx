import { RotateCcw, Users } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { StaffListQuery } from '@/contracts';
import { getDataSource } from '@/data-access/server';
import { formatCount } from '@/client/format';
import { parseQuery, type RawSearchParams } from '@/client/search-params';
import { DeactivatePersonButton } from '@/app/(cm)/cm/people/_components/DeactivatePersonButton';
import { PersonFormDrawer } from '@/app/(cm)/cm/people/_components/PersonFormDrawer';
import { displayRole } from '@/components/copy/labels';
import { AccountBadge } from '@/components/domain/StatusBadge';
import { Badge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterSelect, SearchField, Toolbar } from '@/components/ui/ListToolbar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { Table, Td, Th, Tr } from '@/components/ui/Table';
import { Tooltip } from '@/components/ui/Tooltip';

export const metadata: Metadata = { title: 'People' };

/**
 * Compact lab assignment cell: shows the primary lab plus an interactive focusable "+N" pill
 * with an accessible tooltip listing all assigned labs on hover or keyboard focus.
 */
function LabsCell({
  labs,
  tooltipSide = 'top',
}: {
  labs: { id: string; name: string }[];
  tooltipSide?: 'top' | 'bottom';
}) {
  if (!labs.length) return <span className="text-ink-3">Not assigned</span>;

  const first = labs[0]!.name;
  if (labs.length === 1) {
    return (
      <span title={first} className="block truncate text-ink">
        {first}
      </span>
    );
  }

  const all = labs.map((l) => l.name);
  const moreCount = labs.length - 1;

  return (
    <Tooltip text={all.join('\n')} side={tooltipSide} className="flex w-full min-w-0 items-center">
      <span className="flex min-w-0 items-center gap-1.5">
        <span className="truncate text-ink">{first}</span>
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

/** S-03 People: Lab Manager and Instructor accounts (FR-04). */
export default async function PeoplePage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const sp = await searchParams;
  const query = parseQuery(StaffListQuery, sp);
  const data = getDataSource();
  const [people, labs] = await Promise.all([
    data.listStaff(query),
    data.listLabs({ page: 1, pageSize: 100 }),
  ]);
  const labOptions = labs.data.map((l) => ({ ...l, collegeName: l.collegeName }));
  const hasFilters = Boolean(query.q || query.role || query.status);

  return (
    <>
      <PageHeader
        title="People"
        description="Lab Manager and Instructor accounts."
        actions={<PersonFormDrawer mode="create" labs={labOptions} />}
      />

      <Toolbar
        count={`${formatCount(people.page.total)} ${people.page.total === 1 ? 'person' : 'people'}`}
      >
        <SearchField label="Search people" placeholder="Search name or email" />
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
              <Th className="w-[26%]">Email</Th>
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
                <Td truncate className="text-ink-2">
                  <span title={p.email}>{p.email}</span>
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
