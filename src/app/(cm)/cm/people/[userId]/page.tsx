import { ArrowLeftRight, Building2, IdCard, Mail, Package } from 'lucide-react';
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
          <span className="inline-flex flex-wrap items-center gap-1.5 tracking-normal">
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
        <Banner tone="info" title="Before this account is deactivated" className="mb-6">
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

      <dl className="dot-board mb-8 grid min-w-0 grid-cols-3 gap-4 rounded-[24px] p-4 xl:gap-5 xl:p-5">
        <Card className="p-5">
          <dt className="flex min-h-11 items-center gap-3 text-sm font-medium text-ink-2">
            <span
              aria-hidden
              className="grid size-11 shrink-0 place-items-center rounded-2xl bg-lilac text-ink"
            >
              <IdCard size={19} strokeWidth={1.75} />
            </span>
            Role &amp; sign-in
          </dt>
          <dd className="mt-4 min-w-0">
            <p className="text-lg font-semibold text-ink">{displayRole(person.role)}</p>
            <p title={person.niatId} className="mt-1 truncate font-mono text-xs text-ink-2">
              NIAT ID: {person.niatId || '—'}
            </p>
            {person.email ? (
              <p title={person.email} className="mt-1 truncate text-xs text-ink-2">
                {person.email}
              </p>
            ) : null}
          </dd>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between gap-2">
            <dt className="flex min-h-11 min-w-0 items-center gap-3 text-sm font-medium text-ink-2">
              <span
                aria-hidden
                className="grid size-11 shrink-0 place-items-center rounded-2xl bg-sky-soft text-ink"
              >
                <Building2 size={19} strokeWidth={1.75} />
              </span>
              Assigned {person.labs.length === 1 ? 'lab' : 'labs'}
            </dt>
            {handOverHref ? (
              <Link
                href={handOverHref}
                className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-line px-3 text-xs font-semibold text-ink transition-colors duration-150 hover:border-line-strong hover:bg-brand-surface"
              >
                <ArrowLeftRight aria-hidden size={12} strokeWidth={1.75} />
                Replace
              </Link>
            ) : null}
          </div>
          <dd className="mt-4 min-w-0">
            {person.labs.length ? (
              <div className="flex flex-wrap gap-1.5">
                {person.labs.map((l) => (
                  <Link
                    key={l.id}
                    href={`/cm/labs/${l.id}`}
                    className="inline-flex max-w-full cursor-pointer items-center rounded-full bg-neutral-bg px-3 py-1 text-[13px] font-medium text-ink transition-colors duration-150 hover:bg-sky-soft"
                  >
                    <span className="truncate">{l.name}</span>
                  </Link>
                ))}
              </div>
            ) : (
              <span className="text-lg text-ink-3">Not assigned</span>
            )}
          </dd>
        </Card>

        <Card className="p-5">
          <dt className="flex min-h-11 min-w-0 items-center gap-3 text-sm font-medium text-ink-2">
            <span
              aria-hidden
              className="grid size-11 shrink-0 place-items-center rounded-2xl bg-apricot text-ink"
            >
              <Package size={19} strokeWidth={1.75} />
            </span>
            Responsible for
          </dt>
          <dd className="mt-4">
            <p className="tabular text-2xl font-semibold tracking-[-0.03em] text-ink">
              {units(person.responsibleUnits)}
            </p>
            <p className="tabular mt-1 text-xs text-ink-2">
              {formatCount(items.page.total)}{' '}
              {items.page.total === 1 ? 'stock allocation' : 'stock allocations'}
            </p>
          </dd>
        </Card>
      </dl>

      <section className="min-w-0">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-ink">Items this person is responsible for</h2>
          {items.data.length ? (
            <span className="tabular rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-ink-2">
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
                      className="cursor-pointer font-semibold text-ink transition-colors duration-150 hover:text-accent hover:underline"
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
