import type { Metadata } from 'next';
import { getDataSource } from '@/data-access/server';
import { formatDate, plural } from '@/client/format';
import { PageHeader } from '@/components/ui/PageHeader';
import { ExceptionLinks } from './_home/Exceptions';
import { CampusRequestsCard, StockRequestsCard, TransferRequestsCard } from './_home/RequestCards';

export const metadata: Metadata = { title: 'Home' };

/**
 * S-01 Home (D-030 §2): only what needs a decision. Stock requests, transfer requests, the Central Manager's
 * own requests to campuses, and compact exception links. No activity feed, incoming or problems lists.
 */
export default async function HomePage() {
  const data = getDataSource();
  const d = await data.getDashboard();
  const { requestsWaiting, campusRequests } = d.overview;
  const overview = `${plural(requestsWaiting, 'request')} waiting · ${plural(campusRequests, 'request')} to campuses open`;
  return (
    <>
      <PageHeader title="Home" description={`${formatDate(d.today)} · IST · ${overview}`} />
      <div className="flex max-w-[1100px] flex-col gap-6">
        <StockRequestsCard total={d.stockRequests.total} items={d.stockRequests.items} />
        <TransferRequestsCard total={d.transferRequests.total} items={d.transferRequests.items} />
        <CampusRequestsCard total={d.campusRequests.total} items={d.campusRequests.items} />
        <ExceptionLinks ops={d.labOperations} />
      </div>
    </>
  );
}
