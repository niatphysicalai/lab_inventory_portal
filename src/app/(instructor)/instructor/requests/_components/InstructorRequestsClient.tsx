'use client';

import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  Inbox,
  MapPin,
  Package,
  User,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import type { AssignedLabRef, InstructorRequestSummary } from '@/data-access/instructor/views';
import {
  formatCount,
  formatDate,
  formatDateTime,
  formatTime,
  plural,
  units,
} from '@/client/format';
import { Banner } from '@/components/ui/Banner';
import { Button, LinkButton } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterSelect, SearchField, Toolbar } from '@/components/ui/ListToolbar';
import { Modal } from '@/components/ui/Modal';
import { Sub, Table, Td, Th, Tr } from '@/components/ui/Table';
import {
  RequestDecisionActions,
  RequestStatusBadge,
} from '@/app/(instructor)/instructor/requests/_components/RequestDecisionActions';

function studentLabel(student: InstructorRequestSummary['student']): string {
  return student.studentNumber ? `${student.name} (${student.studentNumber})` : student.name;
}

export function InstructorRequestsClient({
  assignedLabs,
  requests,
  currentStatus,
  currentLabId,
  currentQuery,
}: {
  assignedLabs: AssignedLabRef[];
  requests: InstructorRequestSummary[];
  currentStatus: string;
  currentLabId?: string;
  currentQuery?: string;
}) {
  const [reviewing, setReviewing] = useState<InstructorRequestSummary | null>(null);
  const hasFilters = Boolean(currentLabId || currentQuery);
  const clearHref =
    currentStatus && currentStatus !== 'WAITING'
      ? `/instructor/requests?status=${encodeURIComponent(currentStatus)}`
      : '/instructor/requests';

  return (
    <div className="min-w-0">
      <Toolbar count={plural(requests.length, 'request')}>
        <SearchField
          key={`q-${currentQuery ?? ''}`}
          label="Search requests"
          placeholder="Search student, equipment or reason"
          param="q"
        />
        {assignedLabs.length > 1 ? (
          <FilterSelect
            label="Campus"
            param="labId"
            allLabel="All campuses"
            options={assignedLabs.map((l) => ({ value: l.id, label: l.name }))}
          />
        ) : null}
      </Toolbar>

      {requests.length > 0 ? (
        <Table caption="Student borrowing requests">
          <thead>
            <tr>
              <Th>Student</Th>
              <Th>Campus</Th>
              <Th>Equipment</Th>
              <Th align="right">Qty</Th>
              <Th className="hidden lg:table-cell">Reason</Th>
              <Th className="hidden md:table-cell">Requested</Th>
              {currentStatus !== 'WAITING' ? <Th>Status</Th> : null}
              <Th align="right">Actions</Th>
            </tr>
          </thead>
          <tbody>
            {requests.map((r) => {
              const isWaiting = r.status === 'WAITING';
              const stockShort = isWaiting && r.availableInLab < r.quantity;
              return (
                <Tr key={r.id}>
                  <Td>
                    <Link
                      href={`/instructor/students/${r.student.id}`}
                      className="font-medium text-brand-navy transition-colors hover:text-accent hover:underline"
                    >
                      {r.student.name}
                    </Link>
                    {r.student.studentNumber ? <Sub mono>{r.student.studentNumber}</Sub> : null}
                  </Td>

                  <Td className="whitespace-nowrap text-ink-2">{r.lab.name}</Td>

                  <Td>
                    <Link
                      href={`/instructor/items/${r.item.id}`}
                      className="font-medium text-ink transition-colors hover:text-accent hover:underline"
                    >
                      {r.item.name}
                    </Link>
                    {r.item.serialOrTag ? <Sub mono>{r.item.serialOrTag}</Sub> : null}
                  </Td>

                  <Td align="right" className="whitespace-nowrap">
                    <span className="tabular font-medium text-ink">{formatCount(r.quantity)}</span>
                    {isWaiting ? (
                      <Sub>
                        <span
                          className={
                            stockShort
                              ? 'tabular font-medium text-warning-fg'
                              : 'tabular text-ink-3'
                          }
                        >
                          {formatCount(r.availableInLab)} In lab
                        </span>
                      </Sub>
                    ) : null}
                  </Td>

                  <Td className="hidden max-w-[220px] lg:table-cell">
                    <p title={r.reason} className="line-clamp-2 text-sm break-words text-ink-2">
                      {r.reason}
                    </p>
                  </Td>

                  <Td className="hidden whitespace-nowrap md:table-cell">
                    <time dateTime={r.requestedAt} className="tabular text-ink">
                      {formatDate(r.requestedAt)}
                    </time>
                    <Sub>
                      <span className="tabular">{formatTime(r.requestedAt)} IST</span>
                    </Sub>
                  </Td>

                  {currentStatus !== 'WAITING' ? (
                    <Td className="whitespace-nowrap">
                      <RequestStatusBadge status={r.status} />
                    </Td>
                  ) : null}

                  <Td align="right" className="whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      {isWaiting ? (
                        <>
                          <Button
                            size="sm"
                            variant="primary"
                            icon={ClipboardCheck}
                            onClick={() => setReviewing(r)}
                            aria-label={`Review request from ${r.student.name} for ${r.item.name}`}
                          >
                            Review
                          </Button>
                          <LinkButton
                            size="sm"
                            variant="secondary"
                            href={`/instructor/requests/${r.id}`}
                          >
                            Details
                          </LinkButton>
                        </>
                      ) : (
                        <LinkButton
                          size="sm"
                          variant="secondary"
                          icon={ArrowRight}
                          href={`/instructor/requests/${r.id}`}
                        >
                          View
                        </LinkButton>
                      )}
                    </div>
                  </Td>
                </Tr>
              );
            })}
          </tbody>
        </Table>
      ) : (
        <EmptyState
          icon={hasFilters ? Inbox : currentStatus === 'WAITING' ? CheckCircle2 : Inbox}
          title={
            hasFilters
              ? 'No matching requests'
              : currentStatus === 'WAITING'
                ? 'No requests waiting for approval'
                : 'No requests in this view'
          }
          action={
            hasFilters ? (
              <LinkButton href={clearHref} variant="secondary">
                Clear filters
              </LinkButton>
            ) : undefined
          }
        >
          {hasFilters
            ? 'Try a different search term or campus filter.'
            : currentStatus === 'WAITING'
              ? 'All student borrowing requests across your assigned campuses have been reviewed.'
              : 'Student requests matching this status will appear here once submitted.'}
        </EmptyState>
      )}

      <Modal
        open={Boolean(reviewing)}
        onClose={() => setReviewing(null)}
        variant="drawer"
        size="lg"
        title="Review borrowing request"
        description={
          reviewing ? `${studentLabel(reviewing.student)} · ${reviewing.lab.name}` : undefined
        }
        footer={
          reviewing ? (
            <div className="flex w-full min-w-0 flex-wrap items-center justify-between gap-3">
              <Link
                href={`/instructor/requests/${reviewing.id}`}
                className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-medium text-accent transition-colors hover:text-accent-hover hover:underline"
              >
                Full request page
                <ExternalLink aria-hidden="true" size={14} strokeWidth={1.75} />
              </Link>
              {reviewing.status === 'WAITING' ? (
                <RequestDecisionActions
                  request={{
                    id: reviewing.id,
                    version: reviewing.version,
                    quantity: reviewing.quantity,
                    availableInLab: reviewing.availableInLab,
                    itemName: reviewing.item.name,
                    serialOrTag: reviewing.item.serialOrTag,
                    labName: reviewing.lab.name,
                    studentName: reviewing.student.name,
                    studentNumber: reviewing.student.studentNumber,
                  }}
                  onDecided={() => setReviewing(null)}
                />
              ) : (
                <Button onClick={() => setReviewing(null)}>Close</Button>
              )}
            </div>
          ) : undefined
        }
      >
        {reviewing ? (
          <div className="min-w-0 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <RequestStatusBadge status={reviewing.status} />
              <span className="tabular text-xs text-ink-3">
                Submitted {formatDateTime(reviewing.requestedAt)} IST
              </span>
            </div>

            {reviewing.status === 'WAITING' && reviewing.availableInLab < reviewing.quantity ? (
              <Banner tone="warning" title="Campus stock may be short right now">
                Only{' '}
                <span className="tabular font-medium text-ink">
                  {units(reviewing.availableInLab)} In lab
                </span>{' '}
                at {reviewing.lab.name} for a request of{' '}
                <span className="tabular font-medium text-ink">{units(reviewing.quantity)}</span>.
                Live availability is rechecked if you approve.
              </Banner>
            ) : null}

            <dl className="grid grid-cols-1 gap-3 rounded-lg border border-line bg-surface p-4 sm:grid-cols-2">
              <div className="min-w-0">
                <dt className="flex items-center gap-1.5 text-xs font-medium text-ink-3">
                  <User aria-hidden="true" size={14} strokeWidth={1.75} />
                  Student
                </dt>
                <dd className="mt-1 min-w-0">
                  <Link
                    href={`/instructor/students/${reviewing.student.id}`}
                    className="font-medium text-brand-navy transition-colors hover:text-accent hover:underline"
                  >
                    {reviewing.student.name}
                  </Link>
                  {reviewing.student.studentNumber ? (
                    <span className="mt-0.5 block font-mono text-xs text-ink-3">
                      {reviewing.student.studentNumber}
                    </span>
                  ) : null}
                </dd>
              </div>

              <div className="min-w-0">
                <dt className="flex items-center gap-1.5 text-xs font-medium text-ink-3">
                  <MapPin aria-hidden="true" size={14} strokeWidth={1.75} />
                  Campus
                </dt>
                <dd className="mt-1 font-medium text-ink">{reviewing.lab.name}</dd>
              </div>

              <div className="min-w-0 sm:col-span-2">
                <dt className="flex items-center gap-1.5 text-xs font-medium text-ink-3">
                  <Package aria-hidden="true" size={14} strokeWidth={1.75} />
                  Requested equipment
                </dt>
                <dd className="mt-1 min-w-0">
                  <Link
                    href={`/instructor/items/${reviewing.item.id}`}
                    className="font-medium text-brand-navy transition-colors hover:text-accent hover:underline"
                  >
                    {reviewing.item.name}
                  </Link>
                  {reviewing.item.serialOrTag ? (
                    <span className="mt-0.5 block font-mono text-xs text-ink-3">
                      {reviewing.item.serialOrTag}
                    </span>
                  ) : null}
                </dd>
              </div>

              <div className="min-w-0">
                <dt className="text-xs font-medium text-ink-3">Quantity requested</dt>
                <dd className="tabular mt-1 text-base font-semibold text-brand-navy">
                  {units(reviewing.quantity)}
                </dd>
              </div>

              <div className="min-w-0">
                <dt className="text-xs font-medium text-ink-3">Available now (In lab)</dt>
                <dd
                  className={
                    reviewing.availableInLab < reviewing.quantity
                      ? 'tabular mt-1 text-base font-semibold text-warning-fg'
                      : 'tabular mt-1 text-base font-semibold text-success-fg'
                  }
                >
                  {units(reviewing.availableInLab)}
                </dd>
              </div>
            </dl>

            <div className="min-w-0">
              <h3 className="text-xs font-semibold tracking-[0.02em] text-ink-2 uppercase">
                Student&apos;s reason
              </h3>
              <div className="mt-1.5 rounded-md border border-line bg-canvas p-3.5 text-sm leading-relaxed break-words whitespace-pre-line text-ink">
                {reviewing.reason}
              </div>
            </div>

            <p className="text-xs text-ink-3">
              Approving reserves the requested quantity for handover by the Lab Manager. The student
              does not become responsible until they physically receive and accept the equipment.
            </p>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
