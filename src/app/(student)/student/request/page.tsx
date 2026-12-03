import { PackageSearch } from 'lucide-react';
import type { Metadata } from 'next';
import { first, type RawSearchParams } from '@/client/search-params';
import { Banner } from '@/components/ui/Banner';
import { LinkButton } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/PageHeader';
import { getStudentRequestPageData } from '@/data-access/student/queries';
import { StudentRequestForm } from '@/app/(student)/student/request/_components/StudentRequestForm';
import { StudentRequestsList } from '@/app/(student)/student/request/_components/StudentRequestsList';

export const metadata: Metadata = { title: 'Request equipment' };

/**
 * Student Request Equipment page: allows borrowing requests from the student's own active campus lab
 * and displays all of the student's own requests with cancellation for WAITING requests.
 */
export default async function StudentRequestPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const sp = await searchParams;
  const itemId = first(sp.itemId);
  const data = await getStudentRequestPageData(itemId);

  return (
    <div className="min-w-0 space-y-5">
      <PageHeader
        title="Request equipment"
        description="Submit a request to borrow equipment from your campus lab. Your Instructor reviews each request before equipment is reserved."
        actions={
          data.lab && data.labActive ? (
            <LinkButton href="/student/stock" variant="secondary" icon={PackageSearch}>
              Browse available stock
            </LinkButton>
          ) : undefined
        }
      />

      {!data.lab ? (
        <Banner tone="info" title="No campus lab is linked to your college yet">
          Your college does not have an active campus lab in the portal yet, so new equipment
          requests cannot be submitted right now. You can still review any past or active requests
          below.
        </Banner>
      ) : !data.labActive ? (
        <Banner
          tone="info"
          title={
            data.lab.lifecycle === 'CLOSING'
              ? `${data.lab.name} is closing`
              : `${data.lab.name} is currently inactive`
          }
        >
          {data.lab.lifecycle === 'CLOSING'
            ? 'New borrowing requests are paused while this campus lab closes. You can still review your existing requests below.'
            : 'New borrowing requests cannot be submitted while this campus lab is inactive. You can still review your existing requests below.'}
        </Banner>
      ) : (
        <StudentRequestForm
          availableItems={data.availableItems}
          preselectedItemId={data.preselectedItemId}
          labName={data.lab.name}
        />
      )}

      <StudentRequestsList requests={data.requests} />
    </div>
  );
}
