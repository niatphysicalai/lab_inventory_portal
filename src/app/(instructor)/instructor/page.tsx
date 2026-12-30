import { Boxes, Building2, CheckCircle2, ClipboardList, Clock, TriangleAlert } from 'lucide-react';
import type { Metadata } from 'next';
import { getInstructorHome, groupPendingRequests } from '@/data-access/instructor/queries';
import { addDays, formatCount, istDay, plural } from '@/client/format';
import { first, type RawSearchParams } from '@/client/search-params';
import { CampusFilter } from '@/app/(instructor)/instructor/_components/CampusFilter';
import { InstructorBoard } from '@/app/(instructor)/instructor/_components/InstructorBoard';
import { Badge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';

export const metadata: Metadata = { title: 'Home' };

async function loadInstructorHome(labId?: string) {
  const data = await getInstructorHome(labId);
  // Oldest first: the longest wait is decided first.
  const groups = groupPendingRequests(data.pendingRequests);
  return { data, groups: groups.reverse(), today: istDay(new Date().toISOString()) };
}

/**
 * Instructor Home: request board with the pending approval queue, scoped strictly to assigned campuses.
 */
export default async function InstructorHomePage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const sp = await searchParams;
  const labId = first(sp.labId);
  const { data, groups, today } = await loadInstructorHome(labId);

  const selectedLab = data.selectedLabId
    ? (data.assignedLabs.find((l) => l.id === data.selectedLabId) ?? null)
    : null;
  const campusPath = (path: string) =>
    data.selectedLabId
      ? `${path}${path.includes('?') ? '&' : '?'}labId=${data.selectedLabId}`
      : path;
  const showCampusFilter = data.assignedLabs.length > 1;

  const pendingSummaryText = `${plural(groups.length, 'request')} waiting ${
    selectedLab
      ? `in ${selectedLab.name}`
      : `across ${plural(data.assignedLabs.length, 'assigned campus', 'assigned campuses')}`
  }`;

  return (
    <div className="min-w-0">
      <PageHeader
        title="Home"
        badge={
          groups.length > 0 ? (
            <Badge tone="warning" icon={Clock} className="tabular">
              {plural(groups.length, 'request')} waiting
            </Badge>
          ) : (
            <Badge tone="success" icon={CheckCircle2}>
              All caught up
            </Badge>
          )
        }
        description={
          <div className="flex min-w-0 flex-col gap-3">
            <p className="text-sm text-ink-2">
              Review student equipment requests across your assigned campuses.
            </p>
            {data.assignedLabs.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5" aria-label="Assigned campuses">
                {data.assignedLabs.map((lab) => {
                  const isSelected = data.selectedLabId === lab.id;
                  return (
                    <Badge
                      key={lab.id}
                      tone={isSelected ? 'info' : 'neutral'}
                      icon={lab.lifecycle === 'CLOSING' ? TriangleAlert : Building2}
                    >
                      {lab.name}
                      {lab.lifecycle === 'CLOSING' ? ' (Closing)' : ''}
                    </Badge>
                  );
                })}
              </div>
            ) : null}
          </div>
        }
      />

      {showCampusFilter ? (
        <div className="mb-5 flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface py-3.5 pr-4 pl-5 shadow-card">
          <CampusFilter labs={data.assignedLabs} selectedLabId={data.selectedLabId} />
          <p
            aria-live="polite"
            className="tabular rounded-full bg-neutral-bg px-3 py-1 text-xs font-medium text-ink"
          >
            {pendingSummaryText}
          </p>
        </div>
      ) : null}

      {groups.length > 0 ? (
        <InstructorBoard
          groups={groups}
          queueHref={campusPath('/instructor/requests')}
          minDue={today}
          defaultDue={addDays(today, 7)}
        />
      ) : (
        <EmptyState
          icon={CheckCircle2}
          title="You're all caught up. There are no student requests waiting for approval."
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              {selectedLab && data.totalPendingAcrossLabs > 0 ? (
                <LinkButton variant="primary" size="sm" href="/instructor">
                  Show all assigned campuses ({formatCount(data.totalPendingAcrossLabs)} waiting)
                </LinkButton>
              ) : null}
              <LinkButton
                variant="secondary"
                size="sm"
                icon={Boxes}
                href={campusPath('/instructor/stock')}
              >
                Browse campus stock
              </LinkButton>
              <LinkButton
                variant="ghost"
                size="sm"
                icon={ClipboardList}
                href={campusPath('/instructor/requests?status=HISTORY')}
              >
                View past requests
              </LinkButton>
            </div>
          }
        >
          {selectedLab && data.totalPendingAcrossLabs > 0
            ? `No student requests are waiting in ${selectedLab.name}. ${plural(data.totalPendingAcrossLabs, 'request')} waiting across your other assigned campuses.`
            : 'New requests submitted by students at your assigned campuses will appear here for review.'}
        </EmptyState>
      )}
    </div>
  );
}
