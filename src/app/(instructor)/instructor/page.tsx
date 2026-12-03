import { AlertTriangle, ArrowRight, Boxes, CheckCircle2, ClipboardList } from 'lucide-react';
import type { Metadata } from 'next';
import { getInstructorHome } from '@/data-access/instructor/queries';
import { formatCount, formatDateTime, plural, units } from '@/client/format';
import { first, type RawSearchParams } from '@/client/search-params';
import { CampusFilter } from '@/app/(instructor)/instructor/_components/CampusFilter';
import { Badge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { Sub, Table, Td, Th, Tr } from '@/components/ui/Table';

export const metadata: Metadata = { title: 'Home' };

function formatRelativeAge(iso: string, nowMs: number): string {
  const diffMs = Math.max(0, nowMs - Date.parse(iso));
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

async function loadInstructorHome(labId?: string) {
  const data = await getInstructorHome(labId);
  return { data, nowMs: Date.now() };
}

/**
 * Instructor Home: focused pending academic approval queue scoped strictly to assigned campuses.
 */
export default async function InstructorHomePage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const sp = await searchParams;
  const labId = first(sp.labId);
  const { data, nowMs } = await loadInstructorHome(labId);

  const selectedLab = data.selectedLabId
    ? (data.assignedLabs.find((l) => l.id === data.selectedLabId) ?? null)
    : null;
  const showCampusFilter = data.assignedLabs.length > 1;

  const pendingSummaryText = selectedLab
    ? `${plural(data.pendingCount, 'request')} waiting in ${selectedLab.name} · ${formatCount(data.totalPendingAcrossLabs)} total across assigned campuses`
    : `${plural(data.pendingCount, 'request')} waiting across ${plural(data.assignedLabs.length, 'assigned campus', 'assigned campuses')}`;

  return (
    <div className="min-w-0">
      <PageHeader
        title="Home"
        badge={
          data.pendingCount > 0 ? (
            <Badge tone="warning" marker="●" className="tabular">
              {plural(data.pendingCount, 'request')} waiting
            </Badge>
          ) : (
            <Badge tone="success" marker="●">
              All caught up
            </Badge>
          )
        }
        description={
          <div className="flex min-w-0 flex-col gap-2">
            <p className="text-sm text-ink-2">
              Review student equipment requests across your assigned campuses.
              <span aria-hidden="true"> · </span>
              <span className="font-medium text-ink">{data.instructor.name}</span>
            </p>
            {data.assignedLabs.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5" aria-label="Assigned campuses">
                {data.assignedLabs.map((lab) => {
                  const isSelected = data.selectedLabId === lab.id;
                  return (
                    <Badge
                      key={lab.id}
                      tone={isSelected ? 'info' : 'neutral'}
                      marker={lab.lifecycle === 'CLOSING' ? '▲' : '■'}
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
        <div className="mb-3.5 flex min-w-0 flex-wrap items-center justify-between gap-2.5">
          <CampusFilter labs={data.assignedLabs} selectedLabId={data.selectedLabId} />
          <p aria-live="polite" className="tabular text-xs font-medium text-ink-3">
            {pendingSummaryText}
          </p>
        </div>
      ) : null}

      {data.pendingRequests.length > 0 ? (
        <Card className="overflow-hidden">
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3.5 sm:px-5">
            <div className="min-w-0">
              <h2 className="text-base font-semibold tracking-[-0.01em] text-ink">
                Pending student requests
              </h2>
              {!showCampusFilter ? (
                <p className="tabular mt-0.5 text-xs text-ink-3">{pendingSummaryText}</p>
              ) : null}
            </div>
            <LinkButton variant="ghost" size="sm" href="/instructor/requests">
              View all requests
              <ArrowRight aria-hidden="true" size={14} strokeWidth={1.75} />
            </LinkButton>
          </div>

          <Table
            caption="Pending student equipment requests waiting for approval"
            className="rounded-none border-0 shadow-none"
          >
            <thead>
              <tr>
                <Th>Student</Th>
                <Th>Campus</Th>
                <Th>Equipment</Th>
                <Th align="right">Qty</Th>
                <Th className="hidden lg:table-cell">Reason</Th>
                <Th className="hidden xl:table-cell">Requested</Th>
                <Th align="right">
                  <span className="sr-only">Action</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {data.pendingRequests.map((r) => {
                const lowStock = r.availableInLab < r.quantity;
                return (
                  <Tr key={r.id}>
                    <Td className="py-3 align-top">
                      <span className="font-medium text-ink">{r.student.name}</span>
                      {r.student.studentNumber ? <Sub mono>{r.student.studentNumber}</Sub> : null}
                    </Td>
                    <Td className="py-3 align-top whitespace-nowrap text-ink-2">{r.lab.name}</Td>
                    <Td className="py-3 align-top">
                      <span className="font-medium text-ink">{r.item.name}</span>
                      {r.item.serialOrTag ? <Sub mono>{r.item.serialOrTag}</Sub> : null}
                    </Td>
                    <Td align="right" className="py-3 align-top whitespace-nowrap">
                      <span className="tabular font-medium text-ink">{units(r.quantity)}</span>
                      {lowStock ? (
                        <span className="tabular mt-0.5 flex items-center justify-end gap-1 text-xs font-medium text-warning-fg">
                          <AlertTriangle aria-hidden="true" size={12} strokeWidth={1.75} />
                          {formatCount(r.availableInLab)} In lab
                        </span>
                      ) : (
                        <span className="tabular mt-0.5 block text-xs text-ink-3">
                          {formatCount(r.availableInLab)} In lab
                        </span>
                      )}
                    </Td>
                    <Td className="hidden py-3 align-top lg:table-cell">
                      <p
                        className="line-clamp-2 max-w-[240px] break-words text-sm text-ink-2"
                        title={r.reason}
                      >
                        {r.reason}
                      </p>
                    </Td>
                    <Td className="hidden py-3 align-top whitespace-nowrap xl:table-cell">
                      <span className="tabular text-ink">{formatDateTime(r.requestedAt)}</span>
                      <Sub>{formatRelativeAge(r.requestedAt, nowMs)}</Sub>
                    </Td>
                    <Td align="right" className="py-3 align-top whitespace-nowrap">
                      <LinkButton variant="primary" size="sm" href={`/instructor/requests/${r.id}`}>
                        Review
                      </LinkButton>
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </Table>
        </Card>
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
              <LinkButton variant="secondary" size="sm" icon={Boxes} href="/instructor/stock">
                Browse campus stock
              </LinkButton>
              <LinkButton
                variant="ghost"
                size="sm"
                icon={ClipboardList}
                href="/instructor/requests?status=HISTORY"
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
