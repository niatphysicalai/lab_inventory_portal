import { redirect } from 'next/navigation';
import { first, type RawSearchParams } from '@/client/search-params';

/** "Transfer requests" was renamed "Requests" (D-029). Old links keep working, including their tab. */
export default async function TransfersRedirect({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const tab = first((await searchParams).tab);
  const target =
    tab === 'decided'
      ? '/cm/requests?tab=decided'
      : tab === 'progress' || tab === 'movements'
        ? '/cm/requests?tab=movements'
        : '/cm/requests';
  redirect(target);
}
