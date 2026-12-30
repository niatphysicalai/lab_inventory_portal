import type { Metadata } from 'next';
import { getDataSource } from '@/data-access/server';
import { formatDate, plural } from '@/client/format';
import { PageHeader } from '@/components/ui/PageHeader';
import { LabOperationsCard } from './_home/OperationCards';
import { CampusRequestsCard, StockRequestsCard, TransferRequestsCard } from './_home/RequestCards';

export const metadata: Metadata = { title: 'Home' };

/**
 * S-01 Home (D-030 §2 + NxtWave UI redesign): decision-oriented dashboard containing only pending requests
 * (Stock requests, Transfer requests, Requests to campuses) and compact operational exceptions.
 * No Recent Activity, Incoming, Problems, or routine student borrowing feeds on Home.
 */
export default async function HomePage() {
  const data = getDataSource();
  const d = await data.getDashboard();
  const { requestsWaiting, campusRequests } = d.overview;
  const overview = [
    requestsWaiting > 0
      ? `${plural(requestsWaiting, 'request')} waiting`
      : 'No pending campus requests',
    campusRequests > 0
      ? `${plural(campusRequests, 'request')} to campuses open`
      : 'No open requests to campuses',
  ].join(' · ');

  return (
    <div className="min-w-0">
      <PageHeader
        title="Home"
        description={
          <span className="tabular">
            {formatDate(d.today)} · IST · {overview}
          </span>
        }
      />
      <div className="dot-board grid grid-cols-1 items-start gap-5 rounded-[24px] border border-line p-5 xl:grid-cols-[minmax(0,5fr)_minmax(0,4fr)] 2xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] xl:gap-6 xl:p-6">
        <div className="flex min-w-0 flex-col gap-5 xl:gap-6">
          <StockRequestsCard total={d.stockRequests.total} items={d.stockRequests.items} />
          <TransferRequestsCard total={d.transferRequests.total} items={d.transferRequests.items} />
        </div>
        <div className="flex min-w-0 flex-col gap-5 xl:gap-6">
          <CampusRequestsCard total={d.campusRequests.total} items={d.campusRequests.items} />
          <LabOperationsCard ops={d.labOperations} />
        </div>
      </div>
    </div>
  );
}
