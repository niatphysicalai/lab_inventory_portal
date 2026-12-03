import { Camera, ClipboardList, History, Package } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { formatCount, formatDateTime, plural, units } from '@/client/format';
import { HistoryTimeline } from '@/components/domain/HistoryTimeline';
import { PhotoThumb } from '@/components/domain/PhotoThumb';
import { Responsible } from '@/components/domain/Responsible';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { Badge, type Tone } from '@/components/ui/Badge';
import { Banner } from '@/components/ui/Banner';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { Table, Td, Th, Tr } from '@/components/ui/Table';
import {
  PHOTO_POSITIONS,
  REQUEST_STATUS_LABEL,
  type RequestStatus,
} from '@/contracts/domain/enums';
import { getInstructorStudentLog } from '@/data-access/instructor/queries';
import type { InstructorStudentRequestRecord } from '@/data-access/instructor/views';
import { PHOTO_POSITION_LABEL } from '@/data-access/views-lm-borrowing';

export const metadata: Metadata = { title: 'Student record' };

const REQUEST_STATUS_STYLE: Record<RequestStatus, [Tone, string]> = {
  WAITING: ['warning', '●'],
  APPROVED: ['reserved', '◆'],
  HANDED_OVER: ['info', '→'],
  CLOSED: ['success', '●'],
  REJECTED: ['danger', '▲'],
  CANCELLED: ['neutral', '■'],
};

const ACTIVE_REQUEST_STATUSES: ReadonlySet<RequestStatus> = new Set([
  'WAITING',
  'APPROVED',
  'HANDED_OVER',
]);

function RequestStatusBadge({ status }: { status: RequestStatus }) {
  const [tone, marker] = REQUEST_STATUS_STYLE[status];
  return (
    <Badge tone={tone} marker={marker}>
      {REQUEST_STATUS_LABEL[status]}
    </Badge>
  );
}

function RequestRecordCard({ request: req }: { request: InstructorStudentRequestRecord }) {
  const hasFourPhotos = Object.keys(req.handoverPhotos).length > 0;
  const hasHandoverEvidence = hasFourPhotos || Boolean(req.legacyHandoverPhoto);
  const hasAnyEvidence = hasHandoverEvidence || Boolean(req.returnPhoto);

  const handoverWhen = req.handedOverAt ? ` on ${formatDateTime(req.handedOverAt)} IST` : '';
  const returnWhen = req.returnedAcceptedAt
    ? ` on ${formatDateTime(req.returnedAcceptedAt)} IST`
    : req.returnStartedAt
      ? ` on ${formatDateTime(req.returnStartedAt)} IST`
      : '';

  const returnDateDisplay = req.returnedAcceptedAt
    ? `${formatDateTime(req.returnedAcceptedAt)} IST`
    : req.returnStartedAt
      ? `Started ${formatDateTime(req.returnStartedAt)} IST`
      : null;

  return (
    <Card className="p-4">
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-3 border-b border-line pb-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
            <Link
              href={`/instructor/items/${req.item.id}`}
              className="cursor-pointer text-[15px] font-semibold text-brand-navy transition-colors duration-150 hover:text-accent hover:underline"
            >
              {req.item.name}
            </Link>
            {req.item.serialOrTag ? (
              <span className="font-mono text-xs text-ink-3">{req.item.serialOrTag}</span>
            ) : null}
          </div>
          <p className="tabular mt-0.5 text-xs font-medium text-ink-2">
            Quantity: {units(req.quantity)}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          <RequestStatusBadge status={req.status} />
          {req.problemNote ? (
            <Badge tone="danger" marker="▲">
              Discrepancy recorded
            </Badge>
          ) : null}
        </div>
      </div>

      <dl className="mt-3 grid grid-cols-1 gap-x-4 gap-y-2.5 text-xs sm:grid-cols-2 lg:grid-cols-4">
        <div className="min-w-0">
          <dt className="font-medium text-ink-3">Request date</dt>
          <dd className="tabular mt-0.5 text-ink">{formatDateTime(req.requestedAt)} IST</dd>
        </div>
        <div className="min-w-0">
          <dt className="font-medium text-ink-3">Handover date</dt>
          <dd className="tabular mt-0.5 text-ink">
            {req.handedOverAt ? (
              `${formatDateTime(req.handedOverAt)} IST`
            ) : (
              <span className="text-ink-3">—</span>
            )}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="font-medium text-ink-3">Acceptance date</dt>
          <dd className="tabular mt-0.5 text-ink">
            {req.acceptedAt ? (
              `${formatDateTime(req.acceptedAt)} IST`
            ) : (
              <span className="text-ink-3">—</span>
            )}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="font-medium text-ink-3">Return date</dt>
          <dd className="tabular mt-0.5 text-ink">
            {returnDateDisplay ?? <span className="text-ink-3">—</span>}
          </dd>
        </div>
      </dl>

      <div className="mt-3 space-y-2 border-t border-line pt-3 text-sm">
        <p className="min-w-0 text-ink-2">
          <span className="font-medium text-ink">Reason:</span>{' '}
          <span className="break-words whitespace-pre-line">{req.reason}</span>
        </p>

        {req.status === 'REJECTED' ? (
          <div className="rounded-md border border-danger-line bg-danger-bg px-3 py-2 text-xs text-danger-fg">
            <span className="font-semibold">Decision note</span>
            {req.decidedAt ? (
              <span className="tabular ml-1.5 opacity-80">
                ({formatDateTime(req.decidedAt)} IST)
              </span>
            ) : null}
            :{' '}
            <span className="break-words whitespace-pre-line">
              {req.decisionNote ?? 'No decision note recorded.'}
            </span>
          </div>
        ) : req.decisionNote ? (
          <p className="min-w-0 text-xs text-ink-2">
            <span className="font-medium text-ink">Decision note:</span>{' '}
            <span className="break-words whitespace-pre-line">{req.decisionNote}</span>
          </p>
        ) : null}

        {req.problemNote ? (
          <Banner tone="danger" title="Discrepancy note" className="py-2.5 text-xs">
            <span className="break-words whitespace-pre-line">{req.problemNote}</span>
          </Banner>
        ) : null}
      </div>

      {hasAnyEvidence ? (
        <div className="mt-3 border-t border-line pt-3">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-ink-2">
            <Camera aria-hidden="true" size={14} strokeWidth={1.75} className="text-ink-3" />
            Photographic evidence
          </p>
          <div className="mt-2.5 flex min-w-0 flex-wrap items-start gap-6">
            {hasFourPhotos ? (
              <div className="min-w-0">
                <p className="mb-1.5 text-xs text-ink-3">Hand-over photos (4 views)</p>
                <ul className="flex flex-wrap gap-3">
                  {PHOTO_POSITIONS.map((pos) => {
                    const photo = req.handoverPhotos[pos];
                    return (
                      <li key={pos} className="flex flex-col items-center gap-1 text-xs text-ink-2">
                        {photo ? (
                          <PhotoThumb
                            url={photo.url}
                            label={`Hand-over ${PHOTO_POSITION_LABEL[pos].toLowerCase()}`}
                            description={`${req.item.name} — ${PHOTO_POSITION_LABEL[pos]}, taken at hand-over${handoverWhen}.`}
                          />
                        ) : (
                          <span className="grid size-16 place-items-center rounded-md border border-dashed border-line text-ink-3">
                            —
                          </span>
                        )}
                        <span>{PHOTO_POSITION_LABEL[pos]}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : req.legacyHandoverPhoto ? (
              <div className="min-w-0">
                <p className="mb-1.5 text-xs text-ink-3">Hand-over photo</p>
                <div className="flex flex-col items-center gap-1 text-xs text-ink-2">
                  <PhotoThumb
                    url={req.legacyHandoverPhoto.url}
                    label="Hand-over"
                    description={`${req.item.name} — taken at hand-over${handoverWhen}.`}
                  />
                  <span>Hand-over</span>
                </div>
              </div>
            ) : null}

            {req.returnPhoto ? (
              <div className="min-w-0">
                <p className="mb-1.5 text-xs text-ink-3">Return photo</p>
                <div className="flex flex-col items-center gap-1 text-xs text-ink-2">
                  <PhotoThumb
                    url={req.returnPhoto.url}
                    label="Return"
                    description={`${req.item.name} — taken at return${returnWhen}.`}
                  />
                  <span>Return</span>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </Card>
  );
}

export default async function InstructorStudentDetailPage({
  params,
}: {
  params: Promise<{ studentId: string }>;
}) {
  const { studentId } = await params;
  const detail = await getInstructorStudentLog(studentId);
  if (!detail) notFound();

  const { student, holding, requests, history, labNames } = detail;
  const activeRequests = requests.filter((r) => ACTIVE_REQUEST_STATUSES.has(r.status));
  const pastRequests = requests.filter((r) => !ACTIVE_REQUEST_STATUSES.has(r.status));
  const totalActiveUnits = holding.reduce((sum, h) => sum + h.quantity, 0);

  return (
    <div className="min-w-0">
      <PageHeader
        crumbs={[
          { label: 'Student records', href: '/instructor/students' },
          { label: student.name },
        ]}
        title={student.name}
        description={
          <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-2">
            <span>
              Student ID:{' '}
              {student.studentId ? (
                <span className="font-mono font-medium text-ink">{student.studentId}</span>
              ) : (
                <span className="text-ink-3">—</span>
              )}
            </span>
            <span aria-hidden="true" className="text-line-strong">
              ·
            </span>
            <span>
              College: <span className="font-medium text-ink">{student.collegeName ?? '—'}</span>
            </span>
            <span aria-hidden="true" className="text-line-strong">
              ·
            </span>
            <span>
              Campus lab: <span className="font-medium text-ink">{student.lab?.name ?? '—'}</span>
            </span>
          </div>
        }
      />

      {/* Section 1 — Currently held & active equipment */}
      <section className="mb-6 min-w-0">
        <div className="mb-2.5 flex min-w-0 flex-wrap items-end justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-base font-semibold tracking-[-0.01em] text-brand-navy">
              Currently held &amp; active equipment
            </h2>
            <p className="mt-0.5 text-sm text-ink-2">
              Equipment currently with this student, handed over, returning, or reserved at the
              campus lab.
            </p>
          </div>
          {holding.length > 0 ? (
            <span className="tabular text-xs font-medium text-ink-3">
              {units(totalActiveUnits)} across {plural(holding.length, 'line')}
            </span>
          ) : null}
        </div>

        {holding.length > 0 ? (
          <Table caption="Equipment currently held or active for this student">
            <thead>
              <tr>
                <Th>Equipment</Th>
                <Th>Serial / Tag</Th>
                <Th align="right">Quantity</Th>
                <Th>Status</Th>
                <Th>Responsible person</Th>
              </tr>
            </thead>
            <tbody>
              {holding.map((h) => (
                <Tr key={h.allocationId}>
                  <Td>
                    <Link
                      href={`/instructor/items/${h.itemId}`}
                      className="cursor-pointer font-medium text-brand-navy transition-colors duration-150 hover:text-accent hover:underline"
                    >
                      {h.name}
                    </Link>
                  </Td>
                  <Td>
                    {h.serialOrTag ? (
                      <span className="font-mono text-xs text-ink-2">{h.serialOrTag}</span>
                    ) : (
                      <span className="text-ink-3">—</span>
                    )}
                  </Td>
                  <Td align="right">{formatCount(h.quantity)}</Td>
                  <Td>
                    <StatusBadge status={h.status} />
                  </Td>
                  <Td>
                    <Responsible person={h.responsible} status={h.status} />
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <EmptyState icon={Package} title="No equipment currently held">
            This student is not currently holding, awaiting, or reserving any lab equipment.
          </EmptyState>
        )}
      </section>

      {/* Section 2 — Borrowing requests & photographic evidence */}
      <section className="mb-6 min-w-0">
        <div className="mb-2.5 flex min-w-0 flex-wrap items-end justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-base font-semibold tracking-[-0.01em] text-brand-navy">
              Borrowing requests &amp; photographic evidence
            </h2>
            <p className="mt-0.5 text-sm text-ink-2">
              Active and past equipment requests with handover timestamps, notes, and read-only
              photographic evidence.
            </p>
          </div>
          {requests.length > 0 ? (
            <span className="tabular text-xs font-medium text-ink-3">
              {plural(requests.length, 'request')}
            </span>
          ) : null}
        </div>

        {requests.length > 0 ? (
          <div className="space-y-5">
            {activeRequests.length > 0 ? (
              <div className="min-w-0 space-y-2.5">
                <h3 className="flex items-center gap-2 text-[15px] font-semibold text-ink">
                  Active requests
                  <span className="tabular text-xs font-medium text-ink-3">
                    ({formatCount(activeRequests.length)})
                  </span>
                </h3>
                <div className="space-y-3">
                  {activeRequests.map((req) => (
                    <RequestRecordCard key={req.id} request={req} />
                  ))}
                </div>
              </div>
            ) : null}

            {pastRequests.length > 0 ? (
              <div className="min-w-0 space-y-2.5">
                <h3 className="flex items-center gap-2 text-[15px] font-semibold text-ink">
                  Past requests
                  <span className="tabular text-xs font-medium text-ink-3">
                    ({formatCount(pastRequests.length)})
                  </span>
                </h3>
                <div className="space-y-3">
                  {pastRequests.map((req) => (
                    <RequestRecordCard key={req.id} request={req} />
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : (
          <EmptyState icon={ClipboardList} title="No borrowing requests yet">
            This student has not submitted any equipment borrowing requests at this campus.
          </EmptyState>
        )}
      </section>

      {/* Section 3 — Permanent borrowing history */}
      <section className="mb-6 min-w-0">
        <div className="mb-2.5 flex min-w-0 flex-wrap items-end justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-base font-semibold tracking-[-0.01em] text-brand-navy">
              Permanent borrowing history
            </h2>
            <p className="mt-0.5 text-sm text-ink-2">
              Read-only timeline of reservations, hand-overs, acceptances, and returns.
            </p>
          </div>
          {history.length > 0 ? (
            <span className="tabular text-xs font-medium text-ink-3">
              {plural(history.length, 'entry', 'entries')}
            </span>
          ) : null}
        </div>

        {history.length > 0 ? (
          <Card className="overflow-hidden">
            <HistoryTimeline lines={history} labNames={labNames} />
          </Card>
        ) : (
          <EmptyState icon={History} title="No borrowing history yet">
            Recorded hand-overs, acceptances, and returns for this student will appear here.
          </EmptyState>
        )}
      </section>
    </div>
  );
}
