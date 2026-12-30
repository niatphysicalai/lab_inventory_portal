import type { Metadata } from 'next';
import { getDataSource, requireCentralManager } from '@/data-access/server';
import { first, type RawSearchParams } from '@/client/search-params';
import { CampusRequestForm } from '@/app/(cm)/cm/requests/campus/new/CampusRequestForm';
import { PageHeader } from '@/components/ui/PageHeader';

export const metadata: Metadata = { title: 'Ask a campus for items' };

/**
 * D-030: the Central Manager asks one campus for items to come to the Central Store. Choosing a campus shows its
 * In lab stock (read-only); asking moves nothing — the campus Lab Manager prepares and ships the items.
 */
export default async function NewCampusRequestPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const sp = await searchParams;
  const [user, data] = [await requireCentralManager(), getDataSource()];
  const labs = (await data.listLabOptions()).filter((l) => l.lifecycle === 'ACTIVE');
  const chosen = labs.find((l) => l.id === first(sp.lab)) ?? null;
  const stock = chosen && chosen.labAssociate ? await data.listLabInLabStock(chosen.id) : [];
  return (
    <>
      <PageHeader
        crumbs={[
          { label: 'Requests', href: '/cm/requests' },
          { label: 'Requests to campuses', href: '/cm/requests?tab=campus' },
          { label: 'Ask a campus' },
        ]}
        title="Ask a campus for items"
        description="Choose a campus, the items and quantities you need at the Central Store, and say why. Nothing moves until the campus Lab Manager prepares the items."
      />
      <CampusRequestForm
        key={chosen?.id ?? 'none'}
        labs={labs.map((l) => ({
          id: l.id,
          name: l.name,
          collegeName: l.collegeName,
          labManager: l.labAssociate?.name ?? null,
        }))}
        lab={
          chosen
            ? { id: chosen.id, name: chosen.name, labManager: chosen.labAssociate?.name ?? null }
            : null
        }
        stock={stock}
        initialPhone={user.phone}
        initialEmail={user.email}
      />
    </>
  );
}
