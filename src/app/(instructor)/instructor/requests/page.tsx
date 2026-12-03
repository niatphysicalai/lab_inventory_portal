import type { Metadata } from 'next';
import { listInstructorRequests } from '@/data-access/instructor/queries';
import { formatCount } from '@/client/format';
import { first, withParams, type RawSearchParams } from '@/client/search-params';
import { NotificationBadge } from '@/components/ui/NotificationBadge';
import { PageHeader } from '@/components/ui/PageHeader';
import { Tabs } from '@/components/ui/Tabs';
import { InstructorRequestsClient } from '@/app/(instructor)/instructor/requests/_components/InstructorRequestsClient';

export const metadata: Metadata = { title: 'Requests to approve' };

const ALLOWED_TABS = new Set(['WAITING', 'APPROVED', 'REJECTED', 'ALL']);

export default async function InstructorRequestsPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const sp = await searchParams;
  const labId = first(sp.labId)?.trim() || undefined;
  const rawStatus = (first(sp.status) ?? 'WAITING').trim().toUpperCase();
  const status = ALLOWED_TABS.has(rawStatus) ? rawStatus : 'WAITING';
  const q = first(sp.q)?.trim() || undefined;

  const data = await listInstructorRequests({ labId, status, q });

  const totalCount =
    data.countsByStatus.WAITING +
    data.countsByStatus.APPROVED +
    data.countsByStatus.REJECTED +
    data.countsByStatus.OTHER;

  const tabHref = (nextStatus: string) =>
    withParams('/instructor/requests', sp, {
      status: nextStatus === 'WAITING' ? null : nextStatus,
    });

  return (
    <div className="min-w-0">
      <PageHeader
        title="Requests to approve"
        description="Review student borrowing requests across your assigned campuses. Approving reserves stock for the Lab Manager to hand over."
      />

      <Tabs
        label="Request status"
        current={status}
        tabs={[
          {
            key: 'WAITING',
            href: tabHref('WAITING'),
            label: (
              <>
                <span>Waiting for approval</span>
                {data.countsByStatus.WAITING > 0 ? (
                  <NotificationBadge
                    count={data.countsByStatus.WAITING}
                    tone="warning"
                    label="waiting for approval"
                  />
                ) : (
                  <span className="tabular text-xs text-ink-3">0</span>
                )}
              </>
            ),
          },
          {
            key: 'APPROVED',
            href: tabHref('APPROVED'),
            label: (
              <>
                <span>Approved</span>
                <span className="tabular text-xs text-ink-3">
                  {formatCount(data.countsByStatus.APPROVED)}
                </span>
              </>
            ),
          },
          {
            key: 'REJECTED',
            href: tabHref('REJECTED'),
            label: (
              <>
                <span>Rejected</span>
                <span className="tabular text-xs text-ink-3">
                  {formatCount(data.countsByStatus.REJECTED)}
                </span>
              </>
            ),
          },
          {
            key: 'ALL',
            href: tabHref('ALL'),
            label: (
              <>
                <span>All requests</span>
                <span className="tabular text-xs text-ink-3">{formatCount(totalCount)}</span>
              </>
            ),
          },
        ]}
      />

      <InstructorRequestsClient
        assignedLabs={data.assignedLabs}
        requests={data.requests}
        currentStatus={status}
        currentLabId={labId}
        currentQuery={q}
      />
    </div>
  );
}
