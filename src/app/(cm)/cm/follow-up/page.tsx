import Link from 'next/link';
import { requireCentralManagerContext } from '@/data-access/server';
import { getHttpRuntime } from '@/server/http/runtime';
import { studentFollowUp } from '@/server/services/overview/follow-up';
import { PageHeader } from '@/components/ui/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Table, Tr, Td, Th, Sub } from '@/components/ui/Table';
import { FilterSelect, Toolbar } from '@/components/ui/ListToolbar';
import { formatDate } from '@/client/format';
import { first, type RawSearchParams } from '@/client/search-params';
export default async function FollowUp({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const { ctx } = await requireCentralManagerContext();
  const rows = await studentFollowUp((await getHttpRuntime()).deps, ctx);
  const status = first((await searchParams).status);
  const visible = rows.filter((r) => !status || r.label === status);
  return (
    <>
      <PageHeader
        title="Student follow-up"
        description="Current loans and unresolved incidents across campuses. An incident and an open loan may refer to the same equipment."
      />
      <Toolbar count={`${visible.length} records`}>
        <FilterSelect
          label="Status"
          param="status"
          allLabel="All records"
          options={[
            'Overdue',
            'Missing',
            'Damaged',
            'With student',
            'Awaiting inspection',
            'Awaiting acceptance',
          ].map((label) => ({ label, value: label }))}
        />
      </Toolbar>
      {visible.length ? (
        <Table caption="Student follow-up">
          <thead>
            <tr>
              <Th>Student</Th>
              <Th>Equipment</Th>
              <Th>Status</Th>
              <Th>Due date</Th>
              <Th>Contact</Th>
            </tr>
          </thead>
          <tbody>
            {visible.map((r) => (
              <Tr key={r.id}>
                <Td>
                  <Link className="text-accent" href={`/cm/students/${r.studentId}`}>
                    {r.name}
                  </Link>
                  <Sub>
                    {r.lab} · {r.niatId}
                  </Sub>
                </Td>
                <Td>
                  {r.item} × {r.quantity}
                  <Sub>{r.serial}</Sub>
                </Td>
                <Td>
                  <Badge
                    tone={
                      ['Overdue', 'Missing', 'Damaged'].includes(r.label) ? 'danger' : 'neutral'
                    }
                  >
                    {r.label}
                  </Badge>
                </Td>
                <Td>{r.due ? formatDate(r.due.toISOString()) : '—'}</Td>
                <Td>
                  {r.email ? (
                    <a
                      className="text-accent"
                      href={`mailto:${encodeURIComponent(r.email).replace('%40', '@')}?subject=${encodeURIComponent('Lab equipment • ' + r.item)}`}
                    >
                      {r.email}
                    </a>
                  ) : (
                    <Link className="text-accent" href={`/cm/students/${r.studentId}`}>
                      View student record
                    </Link>
                  )}
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <p>No records to follow up.</p>
      )}
    </>
  );
}
