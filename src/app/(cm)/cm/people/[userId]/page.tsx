import { ArrowLeftRight, Building2, Mail, Package } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDataSource } from '@/data-access/server';
import { formatCount, units } from '@/client/format';
import { DeactivatePersonButton } from '@/app/(cm)/cm/people/_components/DeactivatePersonButton';
import { PersonFormDrawer } from '@/app/(cm)/cm/people/_components/PersonFormDrawer';
import { ResetPasswordButton } from '@/app/(cm)/cm/people/_components/ResetPasswordButton';
import { displayRole } from '@/components/copy/labels';
import { AccountBadge, StatusBadge } from '@/components/domain/StatusBadge';
import { Badge } from '@/components/ui/Badge';
import { Banner } from '@/components/ui/Banner';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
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
  // The reassignment wizard hands a Lab Manager's lab, items and tasks to a new person.
  const handOverHref =
    person.status === 'ACTIVE' && person.role === 'LAB_ASSOCIATE' && person.labs.length
      ? `/cm/people/${person.id}/replace`
      : undefined;

  return (
    <>
      <PageHeader
        crumbs={[{ label: 'People', href: '/cm/people' }, { label: person.name }]}
        title={person.name}
        badge={
          <span className="inline-flex flex-wrap items-center gap-1.5">
            <Badge tone={person.role === 'LAB_ASSOCIATE' ? 'info' : 'neutral'}>
              {displayRole(person.role)}
            </Badge>
            <AccountBadge status={person.status} />
          </span>
        }
        description={
          <span className="inline-flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-ink-2">
            <span className="font-mono font-medium text-ink">{person.niatId}</span>
            {person.email ? (
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <Mail aria-hidden size={14} strokeWidth={1.75} className="shrink-0 text-ink-3" />
                <span className="truncate">{person.email}</span>
              </span>
            ) : null}
          </span>
        }
        actions={
          person.status === 'ACTIVE' ? (
            <>
              <PersonFormDrawer
                mode="edit"
                person={{
                  id: person.id,
                  name: person.name,
                  niatId: person.niatId,
                  email: person.email,
                  role: person.role,
                  version: person.version,
                }}
                labs={labs.data}
              />
              <ResetPasswordButton
                person={{ id: person.id, name: person.name, niatId: person.niatId }}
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
        <Banner tone="info" title="Before this account is deactivated" className="mb-5">
          {person.name} still looks after{' '}
          {person.labs.length
            ? person.labs.length === 1
              ? 'a lab'
              : `${person.labs.length} labs`
            : 'items'}
          {person.responsibleUnits
            ? ` and is responsible for ${units(person.responsibleUnits)}`
            : ''}
          .
          {handOverHref ? (
            <>
              {' '}
              <Link
                href={handOverHref}
                className="cursor-pointer font-medium text-accent underline transition-colors duration-150 hover:text-accent-hover"
              >
                Hand over to someone else first
              </Link>{' '}
              so everything keeps a responsible person.
            </>
          ) : (
            ' Hand the items over before deactivating.'
          )}
        </Banner>
      ) : null}

      <Card className="mb-5">
        <dl className="grid min-w-0 grid-cols-1 divide-y divide-line md:grid-cols-3 md:divide-x md:divide-y-0">
          <div className="min-w-0 p-4">
            <dt className="text-xs font-medium text-ink-3">Role &amp; sign-in</dt>
            <dd className="mt-1.5 min-w-0">
              <p className="text-sm font-medium text-brand-navy">{displayRole(person.role)}</p>
              <p title={person.niatId} className="mt-0.5 truncate font-mono text-xs text-ink-2">
                NIAT ID: {person.niatId || '—'}
              </p>
              {person.email ? (
                <p title={person.email} className="mt-0.5 truncate text-xs text-ink-3">
                  {person.email}
                </p>
              ) : null}
            </dd>
          </div>

          <div className="min-w-0 p-4">
            <div className="flex items-center justify-between gap-2">
              <dt className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-3">
                <Building2 aria-hidden size={13} strokeWidth={1.75} className="text-ink-3" />
                Assigned {person.labs.length === 1 ? 'lab' : 'labs'}
              </dt>
              {handOverHref ? (
                <Link
                  href={handOverHref}
                  className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
                >
                  <ArrowLeftRight aria-hidden size={12} strokeWidth={1.75} />
                  Replace
                </Link>
              ) : null}
            </div>
            <dd className="mt-1.5 min-w-0">
              {person.labs.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {person.labs.map((l) => (
                    <Link
                      key={l.id}
                      href={`/cm/labs/${l.id}`}
                      className="inline-flex max-w-full cursor-pointer items-center rounded-md border border-line bg-brand-surface px-2 py-0.5 text-xs font-medium text-accent transition-colors duration-150 hover:border-accent-line hover:bg-accent-subtle hover:text-accent-hover"
                    >
                      <span className="truncate">{l.name}</span>
                    </Link>
                  ))}
                </div>
              ) : (
                <span className="text-sm text-ink-3">Not assigned</span>
              )}
            </dd>
          </div>

          <div className="min-w-0 p-4">
            <dt className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-3">
              <Package aria-hidden size={13} strokeWidth={1.75} className="text-ink-3" />
              Responsible for
            </dt>
            <dd className="mt-1.5">
              <p className="tabular text-lg font-semibold text-brand-navy">
                {units(person.responsibleUnits)}
              </p>
              <p className="tabular mt-0.5 text-xs text-ink-3">
                {formatCount(items.page.total)}{' '}
                {items.page.total === 1 ? 'stock allocation' : 'stock allocations'}
              </p>
            </dd>
          </div>
        </dl>
      </Card>

      <section className="min-w-0">
        <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-base font-semibold tracking-[-0.01em] text-brand-navy">
            Items this person is responsible for
          </h2>
          {items.data.length ? (
            <span className="tabular text-xs font-medium text-ink-3">
              {formatCount(items.page.total)} {items.page.total === 1 ? 'item line' : 'item lines'}
            </span>
          ) : null}
        </div>

        {items.data.length ? (
          <Table caption={`Items ${person.name} is responsible for`}>
            <thead>
              <tr>
                <Th>Item</Th>
                <Th align="right" className="w-[96px]">
                  Qty
                </Th>
                <Th className="w-[190px]">Status</Th>
                <Th>Lab</Th>
              </tr>
            </thead>
            <tbody>
              {items.data.map((r) => (
                <Tr key={r.allocationId}>
                  <Td>
                    <Link
                      href={`/cm/items/${r.itemId}`}
                      className="cursor-pointer font-medium text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
                    >
                      {r.name}
                    </Link>
                    {r.serialOrTag ? <Sub mono>{r.serialOrTag}</Sub> : null}
                  </Td>
                  <Td align="right" className="font-medium">
                    {formatCount(r.quantity)}
                  </Td>
                  <Td className="whitespace-nowrap">
                    <StatusBadge status={r.status} />
                  </Td>
                  <Td>
                    {r.lab ? (
                      <Link
                        href={`/cm/labs/${r.lab.id}`}
                        className="cursor-pointer text-ink transition-colors duration-150 hover:text-accent hover:underline"
                      >
                        {r.lab.name}
                      </Link>
                    ) : (
                      <span className="text-ink-2">Central store</span>
                    )}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <EmptyState icon={Package} title="Not responsible for any items">
            This account does not currently hold any lab or central store stock.
          </EmptyState>
        )}
      </section>
    </>
  );
}
