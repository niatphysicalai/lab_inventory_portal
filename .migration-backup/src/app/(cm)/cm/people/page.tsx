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
import { LinkButton } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterSelect, SearchField, Toolbar } from '@/components/ui/ListToolbar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { Table, Td, Th, Tr } from '@/components/ui/Table';

export const metadata: Metadata = { title: 'People' };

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
        <Table caption="People">
          <thead>
            <tr>
              <Th>Name</Th>
              <Th>Email</Th>
              <Th>Role</Th>
              <Th>Labs</Th>
              <Th>Account</Th>
              <Th>
                <span className="sr-only">Actions</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {people.data.map((p) => (
              <Tr key={p.id}>
                <Td className="whitespace-nowrap">
                  <Link href={`/cm/people/${p.id}`} className="text-accent hover:underline">
                    {p.name}
                  </Link>
                </Td>
                <Td className="whitespace-nowrap text-ink-2">{p.email}</Td>
                <Td className="whitespace-nowrap">
                  <Badge>{ROLE_LABEL[p.role]}</Badge>
                </Td>
                <Td>
                  {p.labs.length ? (
                    p.labs.map((l) => l.name).join(', ')
                  ) : (
                    <span className="text-ink-3">Not assigned</span>
                  )}
                </Td>
                <Td>
                  <AccountBadge status={p.status} />
                </Td>
                <Td className="text-right whitespace-nowrap">
                  {p.status === 'ACTIVE' ? (
                    <>
                      {p.role === 'LAB_ASSOCIATE' && p.labs.length ? (
                        <LinkButton size="sm" variant="ghost" href={`/cm/people/${p.id}/replace`}>
                          Replace…
                        </LinkButton>
                      ) : null}
                      <DeactivatePersonButton
                        size="sm"
                        person={{
                          id: p.id,
                          name: p.name,
                          version: p.version,
                          labs: p.labs.map((l) => l.name),
                        }}
                      />
                    </>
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
