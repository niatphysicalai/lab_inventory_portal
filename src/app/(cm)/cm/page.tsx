import type { Metadata } from 'next';
import Link from 'next/link';
import { getDataSource } from '@/data-access/server';
import { formatDate, plural } from '@/client/format';
import { PageHeader } from '@/components/ui/PageHeader';
import { LabOperationsCard } from './_home/OperationCards';
import { CampusRequestsCard, StockRequestsCard, TransferRequestsCard } from './_home/RequestCards';
import { isDemoStudentPreviewEnabled } from '@/server/auth/dev-student-preview';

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
      {isDemoStudentPreviewEnabled() ? (
        <section className="mb-5 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-warning-line bg-warning-bg/45 p-4">
          <div>
            <h2 className="font-semibold text-ink">Test the student interface</h2>
            <p className="mt-1 text-sm text-ink-2">
              Open a development-only preview using one of the Demo Campus accounts.
            </p>
          </div>
          <Link
            href="/cm/student-preview"
            className="inline-flex min-h-10 items-center justify-center rounded-md border border-line bg-surface px-3 py-2 text-sm font-medium text-brand-navy transition-colors hover:bg-brand-surface"
          >
            Choose a student
          </Link>
        </section>
      ) : null}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="flex min-w-0 flex-col gap-5">
          <StockRequestsCard total={d.stockRequests.total} items={d.stockRequests.items} />
          <TransferRequestsCard total={d.transferRequests.total} items={d.transferRequests.items} />
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          <CampusRequestsCard total={d.campusRequests.total} items={d.campusRequests.items} />
          <LabOperationsCard ops={d.labOperations} />
        </div>
      </div>
    </div>
  );
}
