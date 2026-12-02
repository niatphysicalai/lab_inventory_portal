import { Users } from 'lucide-react';

import type { Metadata } from 'next';

import Link from 'next/link';

import { ROLE_LABEL, StaffListQuery } from '@/contracts';

import { getDataSource } from '@/data-access/server';

import { formatCount } from '@/client/format';

import { parseQuery, type RawSearchParams } from '@/client/search-params';

import { DeactivatePersonButton } from '@/app/(cm)/cm/people/_components/DeactivatePersonButton';

import { PersonFormDrawer } from '@/app/(cm)/cm/people/_components/PersonFormDrawer';

import { AccountBadge } from '@/components/domain/StatusBadge';

import { Badge } from '@/components/ui/Badge';

import { EmptyState } from '@/components/ui/EmptyState';

import { FilterSelect, SearchField, Toolbar } from '@/components/ui/ListToolbar';

import { PageHeader } from '@/components/ui/PageHeader';

import { Pagination } from '@/components/ui/Pagination';

import { Table, Td, Th, Tr } from '@/components/ui/Table';

export const metadata: Metadata = { title: 'People' };

/** Compact lab list: the first lab, then "+N"; the full list is the hover text and is read out. */

function LabsCell({ labs }: { labs: { id: string; name: string }[] }) {
  if (!labs.length) return <span className="text-ink-3">Not assigned</span>;

  const first = labs[0]!.name;

  if (labs.length === 1)
    return (
      <span title={first} className="block truncate">
        {first}
      </span>
    );

  const all = labs.map((l) => l.name);

  return (
    <span title={all.join('\n')} className="block min-w-0">
      <span className="flex min-w-0 items-center gap-1.5">
        <span className="truncate">{first}</span>

        <span className="shrink-0 rounded-sm bg-subtle px-1 text-xs font-medium text-ink-2">
          +{labs.length - 1}
        </span>

        <span className="sr-only">{`. All labs: ${all.join(', ')}`}</span>
      </span>
    </span>
  );
}

/** S-03 People: Lab Associate and Instructor accounts (FR-04). */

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

  return (
    <>
      <PageHeader
        title="People"

        description="Lab Associate and Instructor accounts."

        actions={<PersonFormDrawer mode="create" labs={labOptions} />}
      />

      <Toolbar
        count={`${formatCount(people.page.total)} ${people.page.total === 1 ? 'person' : 'people'}`}
      >
        <SearchField label="Search people" placeholder="Search name or email" />

        <FilterSelect
          label="Role"

          param="role"

          options={[
            { value: 'LAB_ASSOCIATE', label: 'Lab Associate' },

            { value: 'INSTRUCTOR', label: 'Instructor' },
          ]}
        />

        <FilterSelect
          label="Account"

          param="status"

          options={[
            { value: 'ACTIVE', label: 'Active' },

            { value: 'DEACTIVATED', label: 'Deactivated' },
          ]}
        />
      </Toolbar>

      {people.data.length ? (
        <Table caption="People" fixed>
          <thead>
            <tr>
              <Th className="w-[18%]">Name</Th>

              <Th className="w-[26%]">Email</Th>

              <Th className="w-[130px]">Role</Th>

              <Th className="w-[20%]">Labs</Th>

              <Th className="w-[110px]">Account</Th>

              <Th className="w-[110px]">
                <span className="sr-only">Actions</span>
              </Th>
            </tr>
          </thead>

          <tbody>
            {people.data.map((p) => (
              <Tr key={p.id}>
                <Td truncate>
                  <Link
                    href={`/cm/people/${p.id}`}

                    title={p.name}

                    className="block truncate text-accent hover:underline"
                  >
                    {p.name}
                  </Link>
                </Td>

                <Td truncate className="text-ink-2">
                  <span title={p.email}>{p.email}</span>
                </Td>

                <Td className="whitespace-nowrap">
                  <Badge>{ROLE_LABEL[p.role]}</Badge>
                </Td>

                <Td>
                  <LabsCell labs={p.labs} />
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
        <EmptyState icon={Users} title="No people match these filters">
          Clear the search or choose another role or account status.
        </EmptyState>
      )}

      <Pagination page={people.page} path="/cm/people" params={sp} />
    </>
  );
}
