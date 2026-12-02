import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ROLE_LABEL } from '@/contracts';
import { getDataSource } from '@/data-access/server';
import { formatCount, units } from '@/client/format';
import { DeactivatePersonButton } from '@/app/(cm)/cm/people/_components/DeactivatePersonButton';
import { ResetPasswordButton } from '@/app/(cm)/cm/people/_components/ResetPasswordButton';
import { PersonFormDrawer } from '@/app/(cm)/cm/people/_components/PersonFormDrawer';
import { AccountBadge, StatusBadge } from '@/components/domain/StatusBadge';
import { Banner } from '@/components/ui/Banner';
import { PageHeader } from '@/components/ui/PageHeader';
import { Sub, Table, Td, Th, Tr } from '@/components/ui/Table';

export const metadata: Metadata = { title: 'Person' };

/** Person detail (design S-03): profile, labs, and the items this person is responsible for. */
export default async function PersonPage({ params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  const data = getDataSource();
  const person = await data.getStaff(userId);
  if (!person) notFound();
  const [items, labs] = await Promise.all([
    data.listStock({ holderId: person.id, page: 1, pageSize: 100 }),
    data.listLabs({ page: 1, pageSize: 100 }),
  ]);
  const needsHandOver =
    person.status === 'ACTIVE' && (person.labs.length > 0 || person.responsibleUnits > 0);
  // The reassignment wizard hands a Lab Associate's lab, items and tasks to a new person.
  const handOverHref =
    person.role === 'LAB_ASSOCIATE' && person.labs.length
      ? `/cm/people/${person.id}/replace`
      : undefined;
  return (
    <>
      <PageHeader
        crumbs={[{ label: 'People', href: '/cm/people' }, { label: person.name }]}
        title={person.name}
        badge={<AccountBadge status={person.status} />}
        description={`${ROLE_LABEL[person.role]} · ${person.email}`}
        actions={
          person.status === 'ACTIVE' ? (
            <>
              <PersonFormDrawer
                mode="edit"
                person={{
                  id: person.id,
                  name: person.name,
                  email: person.email,
                  role: person.role,
                  version: person.version,
                }}
                labs={labs.data}
              />
              <ResetPasswordButton
                person={{ id: person.id, name: person.name, email: person.email }}
              />
              <DeactivatePersonButton
                person={{
                  id: person.id,
                  name: person.name,
                  version: person.version,
                  labs: person.labs.map((l) => l.name),
                  responsibleUnits: person.responsibleUnits,
                }}
                handOverHref={handOverHref}
              />
            </>
          ) : null
        }
      />
      {needsHandOver ? (
        <Banner tone="info" title="Before this account is deactivated" className="mb-4">
          {person.name} still looks after {person.labs.length ? 'a lab' : 'items'}
          {person.responsibleUnits
            ? ` and is responsible for ${units(person.responsibleUnits)}`
            : ''}
          .
          {handOverHref ? (
            <>
              {' '}
              <Link href={handOverHref} className="font-medium text-accent underline">
                Hand over to someone else first
              </Link>{' '}
              so everything keeps a responsible person.
            </>
          ) : (
            ' Hand the items over before deactivating.'
          )}
        </Banner>
      ) : null}
      <dl className="mb-6 grid max-w-[640px] grid-cols-[160px_1fr] gap-x-4 gap-y-2 rounded-md border border-line bg-surface p-4 text-sm">
        <dt className="text-ink-2">Labs</dt>
        <dd>
          {person.labs.length
            ? person.labs.map((l, i) => (
                <span key={l.id}>
                  {i > 0 ? ', ' : ''}
                  <Link className="text-accent hover:underline" href={`/cm/labs/${l.id}`}>
                    {l.name}
                  </Link>
                </span>
              ))
            : 'Not assigned'}
        </dd>
        <dt className="text-ink-2">Responsible for</dt>
        <dd>{units(person.responsibleUnits)}</dd>
      </dl>
      <h2 className="mb-2 text-lg font-semibold">Items this person is responsible for</h2>
      {items.data.length ? (
        <Table caption={`Items ${person.name} is responsible for`}>
          <thead>
            <tr>
              <Th>Item</Th>
              <Th align="right">Qty</Th>
              <Th>Status</Th>
              <Th>Lab</Th>
            </tr>
          </thead>
          <tbody>
            {items.data.map((r) => (
              <Tr key={r.allocationId}>
                <Td>
                  <Link href={`/cm/items/${r.itemId}`} className="text-accent hover:underline">
                    {r.name}
                  </Link>
                  {r.serialOrTag ? <Sub mono>{r.serialOrTag}</Sub> : null}
                </Td>
                <Td align="right">{formatCount(r.quantity)}</Td>
                <Td>
                  <StatusBadge status={r.status} />
                </Td>
                <Td>{r.lab?.name ?? 'Central store'}</Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <p className="rounded-md border border-line bg-surface px-4 py-3 text-sm text-ink-2">
          Not responsible for any items.
        </p>
      )}
    </>
  );
}
