import type { Metadata } from 'next';
import { requireLabManager } from '@/data-access/lm-server';
import { lmRequestCatalogue } from '@/data-access/lm/movement';
import { NewRequestForm } from '@/app/(lm)/lm/requests/new/NewRequestForm';
import { Banner } from '@/components/ui/Banner';
import { PageHeader } from '@/components/ui/PageHeader';

export const metadata: Metadata = { title: 'Ask for items' };

/**
 * FR-10: the Lab Manager asks the Central Manager for items. The items come to the Lab Manager's own campus
 * (never chosen on screen). Asking moves nothing; the Central Manager decides.
 */
export default async function LmNewRequestPage() {
  const { user, lab } = await requireLabManager();
  const catalogue = await lmRequestCatalogue();
  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Requests', href: '/lm/requests?tab=mine' }, { label: 'Ask for items' }]}
        title="Ask for items"
        description={`Ask the Central Manager for items for ${lab.name}. Choose items from the list, or describe them if they are not listed.`}
      />
      {lab.lifecycle === 'ACTIVE' ? (
        <NewRequestForm
          labName={lab.name}
          catalogue={catalogue}
          initialPhone={user.phone}
          initialEmail={user.email}
        />
      ) : (
        <Banner tone="warning" title={`${lab.name} is closing, so it can't ask for items.`}>
          Talk to the Central Manager if you need something.
        </Banner>
      )}
    </>
  );
}
