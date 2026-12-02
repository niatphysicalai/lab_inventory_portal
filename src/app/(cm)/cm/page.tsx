import type { Metadata } from 'next';
import { getDataSource } from '@/data-access/server';
import { formatDate, plural } from '@/client/format';
import { PageHeader } from '@/components/ui/PageHeader';
import { RecentActivityCard, YesterdayCard } from './_home/ActivityCards';
import { IncomingCard, LabOperationsCard, ProblemsCard } from './_home/OperationCards';
import { StockRequestsCard, TransferRequestsCard } from './_home/RequestCards';

export const metadata: Metadata = { title: 'Home' };

/**
 * S-01 Home (D-029): a task-oriented operational dashboard. Every card is derived from real records and
 * links to the page where the work is done. Cards are independent and sized by their content.
 */
export default async function HomePage() {
  const data = getDataSource();
  const d = await data.getDashboard();
  const { requestsWaiting, incoming, problems } = d.overview;
  const overview = [
    plural(requestsWaiting, 'request') + ' waiting',
    plural(incoming, 'shipment') + ' to receive',
    plural(problems, 'problem'),
  ].join(' · ');
  return (
    <>
      <PageHeader title="Home" description={`${formatDate(d.today)} · IST · ${overview}`} />
      {/* Two independent columns so cards of different heights never leave gaps. Actionable work first. */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <TransferRequestsCard total={d.transferRequests.total} items={d.transferRequests.items} />
          <StockRequestsCard total={d.stockRequests.total} items={d.stockRequests.items} />
          <RecentActivityCard entries={d.recent} />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <ProblemsCard total={d.problems.total} items={d.problems.items} />
          <IncomingCard total={d.incoming.total} items={d.incoming.items} />
          <LabOperationsCard ops={d.labOperations} />
          <YesterdayCard data={d.yesterday} />
        </div>
      </div>
    </>
  );
}
