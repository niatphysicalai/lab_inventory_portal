import {
  ArrowLeft,
  Boxes,
  ClipboardCheck,
  ClipboardList,
  MapPin,
  Package,
  ShieldCheck,
  User,
} from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PHOTO_POSITIONS, type InventoryStatus } from '@/contracts';
import { getInstructorRequestDetail } from '@/data-access/instructor/queries';
import { PHOTO_POSITION_LABEL } from '@/data-access/views-lm-borrowing';
import { formatDateTime, units } from '@/client/format';
import { HistoryTimeline } from '@/components/domain/HistoryTimeline';
import { PhotoThumb } from '@/components/domain/PhotoThumb';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { Banner } from '@/components/ui/Banner';
import { LinkButton } from '@/components/ui/Button';
import { Card, Section } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import {
  RequestDecisionActions,
  RequestStatusBadge,
} from '@/app/(instructor)/instructor/requests/_components/RequestDecisionActions';

export const metadata: Metadata = { title: 'Review request' };

export default async function InstructorRequestDetailPage({
  params,
}: {
  params: Promise<{ requestId: string }>;
}) {
  const { requestId } = await params;
  const request = await getInstructorRequestDetail(requestId);
  if (!request) notFound();

  const studentDisplay = request.student.studentNumber
    ? `${request.student.name} (${request.student.studentNumber})`
    : request.student.name;
  const isWaiting = request.status === 'WAITING';
  const stockShort = isWaiting && request.availableInLab < request.quantity;
  const unitEntries = Object.entries(request.units).filter(
    (entry): entry is [InventoryStatus, number] => typeof entry[1] === 'number' && entry[1] > 0,
  );
  const hasFourPhotos = Object.keys(request.handoverPhotos).length > 0;
  const hasHandoverPhotos = hasFourPhotos || Boolean(request.legacyHandoverPhoto);

  return (
    <div className="min-w-0">
      <PageHeader
        crumbs={[
          { label: 'Requests to approve', href: '/instructor/requests' },
          { label: studentDisplay },
        ]}
        title={request.item.name}
        badge={<RequestStatusBadge status={request.status} />}
        description={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="tabular font-medium text-ink">{units(request.quantity)}</span>
            <span>requested by {studentDisplay}</span>
            <span aria-hidden="true">·</span>
            <span>{request.lab.name}</span>
          </span>
        }
        actions={
          <LinkButton href="/instructor/requests" variant="secondary" icon={ArrowLeft}>
            Back to requests
          </LinkButton>
        }
      />

      {isWaiting ? (
        <Card className="mb-6 border-transparent! bg-apricot/35! p-5 shadow-none! sm:p-6">
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-6 gap-y-4">
            <div className="flex min-w-0 flex-1 basis-[360px] items-start gap-3.5">
              <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-apricot text-ink">
                <ClipboardCheck aria-hidden="true" size={20} strokeWidth={1.75} />
              </span>
              <div className="min-w-0">
                <h2 className="text-lg font-semibold tracking-[-0.02em] text-ink">
                  Decision required
                </h2>
                <p className="mt-0.5 max-w-3xl text-sm text-ink-2">
                  Review the student&apos;s reason and current campus availability, then approve to
                  reserve stock for handover by the Lab Manager or reject with a note.
                </p>
              </div>
            </div>
            <RequestDecisionActions
              request={{
                id: request.id,
                version: request.version,
                quantity: request.quantity,
                availableInLab: request.availableInLab,
                itemName: request.item.name,
                serialOrTag: request.item.serialOrTag,
                labName: request.lab.name,
                studentName: request.student.name,
                studentNumber: request.student.studentNumber,
              }}
              className="shrink-0"
            />
          </div>
          {stockShort ? (
            <Banner
              tone="warning"
              title="Campus stock may be short right now"
              className="mt-5 border-0! bg-surface/75!"
            >
              Currently{' '}
              <span className="tabular font-medium text-ink">
                {units(request.availableInLab)} In lab
              </span>{' '}
              at {request.lab.name} for a request of{' '}
              <span className="tabular font-medium text-ink">{units(request.quantity)}</span>. Live
              availability will be rechecked when you confirm approval.
            </Banner>
          ) : null}
        </Card>
      ) : request.status === 'REJECTED' ? (
        <Banner tone="danger" title="Request rejected" className="mb-6">
          <p>
            {request.instructor ? `Rejected by ${request.instructor.name}` : 'Rejected'}
            {request.decidedAt ? (
              <>
                {' '}
                on <span className="tabular">{formatDateTime(request.decidedAt)} IST</span>
              </>
            ) : null}
            . No equipment was reserved.
          </p>
          {request.decisionNote ? (
            <p className="mt-3 rounded-2xl bg-surface px-4 py-3 text-sm break-words whitespace-pre-line text-ink">
              <span className="block text-xs font-semibold text-danger-fg">
                Rejection note shown to student
              </span>
              <span className="mt-0.5 block">{request.decisionNote}</span>
            </p>
          ) : null}
        </Banner>
      ) : request.status === 'APPROVED' ? (
        <Banner tone="info" title="Approved and reserved for handover" className="mb-6">
          {request.instructor ? `Approved by ${request.instructor.name}` : 'Approved'}
          {request.decidedAt ? (
            <>
              {' '}
              on <span className="tabular">{formatDateTime(request.decidedAt)} IST</span>
            </>
          ) : null}
          . The Lab Manager at {request.lab.name} has a handover task and remains responsible until{' '}
          {request.student.name} accepts the equipment.
        </Banner>
      ) : request.status === 'HANDED_OVER' ? (
        <Banner tone="info" title="Handed over to student" className="mb-6">
          Equipment has been handed over at {request.lab.name}.
          {request.responsible ? ` Current responsible person: ${request.responsible.name}.` : ''}
        </Banner>
      ) : request.status === 'CLOSED' ? (
        <Banner tone="success" title="Borrowing request closed" className="mb-6">
          All borrowing steps for this request have been completed.
        </Banner>
      ) : (
        <Banner tone="info" title="Request cancelled by student" className="mb-6">
          This request was cancelled before approval. No equipment was reserved.
        </Banner>
      )}

      <div className="mb-6 grid min-w-0 grid-cols-1 items-start gap-6 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <div className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-sky text-ink">
              <ClipboardList aria-hidden="true" size={20} strokeWidth={1.75} />
            </span>
            <h2 className="text-lg font-semibold tracking-[-0.02em] text-ink">Request details</h2>
          </div>

          <dl className="mt-4 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
            <div className="min-w-0 rounded-2xl bg-[#f4f5f1] px-4 py-3.5">
              <dt className="flex items-center gap-1.5 text-xs font-medium text-ink-2">
                <User aria-hidden="true" size={14} strokeWidth={1.75} />
                Student
              </dt>
              <dd className="mt-1 min-w-0">
                <Link
                  href={`/instructor/students/${request.student.id}`}
                  className="font-semibold text-brand-navy transition-colors hover:text-accent hover:underline"
                >
                  {request.student.name}
                </Link>
                {request.student.studentNumber ? (
                  <span className="mt-0.5 block font-mono text-xs text-ink-3">
                    {request.student.studentNumber}
                  </span>
                ) : null}
              </dd>
            </div>

            <div className="min-w-0 rounded-2xl bg-[#f4f5f1] px-4 py-3.5">
              <dt className="flex items-center gap-1.5 text-xs font-medium text-ink-2">
                <MapPin aria-hidden="true" size={14} strokeWidth={1.75} />
                Campus
              </dt>
              <dd className="mt-1 font-semibold text-ink">{request.lab.name}</dd>
            </div>

            <div className="min-w-0 rounded-2xl bg-[#f4f5f1] px-4 py-3.5">
              <dt className="flex items-center gap-1.5 text-xs font-medium text-ink-2">
                <Package aria-hidden="true" size={14} strokeWidth={1.75} />
                Equipment
              </dt>
              <dd className="mt-1 min-w-0">
                <Link
                  href={`/instructor/items/${request.item.id}`}
                  className="font-semibold text-brand-navy transition-colors hover:text-accent hover:underline"
                >
                  {request.item.name}
                </Link>
                {request.item.serialOrTag ? (
                  <span className="mt-0.5 block font-mono text-xs text-ink-3">
                    {request.item.serialOrTag}
                  </span>
                ) : null}
              </dd>
            </div>

            <div className="min-w-0 rounded-2xl bg-[#f4f5f1] px-4 py-3.5">
              <dt className="text-xs font-medium text-ink-2">Quantity requested</dt>
              <dd className="tabular mt-1 text-lg font-semibold tracking-[-0.02em] text-brand-navy">
                {units(request.quantity)}
              </dd>
            </div>

            <div className="min-w-0 rounded-2xl bg-[#f4f5f1] px-4 py-3.5">
              <dt className="text-xs font-medium text-ink-2">Submitted</dt>
              <dd className="tabular mt-1 text-ink">
                <time dateTime={request.requestedAt}>
                  {formatDateTime(request.requestedAt)} IST
                </time>
              </dd>
            </div>

            <div className="min-w-0 rounded-2xl bg-[#f4f5f1] px-4 py-3.5">
              <dt className="text-xs font-medium text-ink-2">Decision</dt>
              <dd className="mt-1 text-ink">
                {request.decidedAt ? (
                  <>
                    <time dateTime={request.decidedAt} className="tabular">
                      {formatDateTime(request.decidedAt)} IST
                    </time>
                    {request.instructor ? (
                      <span className="mt-0.5 block text-xs text-ink-3">
                        by {request.instructor.name}
                      </span>
                    ) : null}
                  </>
                ) : (
                  <span className="text-ink-3">Not decided yet</span>
                )}
              </dd>
            </div>
          </dl>

          <div className="mt-5">
            <h3 className="text-sm font-semibold text-ink">Student&apos;s reason</h3>
            <div className="mt-2 rounded-2xl bg-[#f4f5f1] p-4 text-sm leading-relaxed break-words whitespace-pre-line text-ink">
              {request.reason}
            </div>
          </div>

          {request.decisionNote && request.status !== 'REJECTED' ? (
            <div className="mt-5">
              <h3 className="text-sm font-semibold text-ink">Decision note</h3>
              <div className="mt-2 rounded-2xl bg-[#f4f5f1] p-4 text-sm break-words whitespace-pre-line text-ink">
                {request.decisionNote}
              </div>
            </div>
          ) : null}
        </Card>

        <Card className="p-5">
          <div className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-sage text-ink">
              <Boxes aria-hidden="true" size={20} strokeWidth={1.75} />
            </span>
            <h2 className="text-lg font-semibold tracking-[-0.02em] text-ink">
              Stock &amp; custody
            </h2>
          </div>

          <dl className="mt-4 space-y-3 text-sm">
            <div
              className={
                stockShort
                  ? 'min-w-0 rounded-2xl bg-apricot/35 p-4'
                  : 'min-w-0 rounded-2xl bg-sky-soft/45 p-4'
              }
            >
              <dt className="text-xs font-medium text-ink-2">
                Available now at {request.lab.name}
              </dt>
              <dd
                className={
                  stockShort
                    ? 'tabular mt-1.5 text-2xl font-semibold tracking-[-0.03em] text-ink'
                    : 'tabular mt-1.5 text-2xl font-semibold tracking-[-0.03em] text-ink'
                }
              >
                {units(request.availableInLab)} In lab
              </dd>
              <p className="mt-1.5 text-xs text-ink-2">
                Counts only units currently In lab. Reserved, handed-over, or borrowed units are
                excluded.
              </p>
            </div>

            <div className="min-w-0 rounded-2xl bg-[#f4f5f1] px-4 py-3.5">
              <dt className="text-xs font-medium text-ink-2">Inventory status for this request</dt>
              <dd className="mt-1.5">
                {unitEntries.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {unitEntries.map(([st, qty]) => (
                      <StatusBadge key={st} status={st} quantity={qty} />
                    ))}
                  </div>
                ) : (
                  <span className="text-ink-3">No units currently allocated to this request</span>
                )}
              </dd>
            </div>

            <div className="min-w-0 rounded-2xl bg-[#f4f5f1] px-4 py-3.5">
              <dt className="flex items-center gap-1.5 text-xs font-medium text-ink-2">
                <ShieldCheck aria-hidden="true" size={14} strokeWidth={1.75} />
                Current responsible person
              </dt>
              <dd className="mt-1 text-ink">
                {request.responsible ? (
                  <span className="font-medium">{request.responsible.name}</span>
                ) : (
                  <span className="text-ink-3">
                    {isWaiting
                      ? 'Assigned once approved (stays with Lab Manager until student accepts)'
                      : 'No active custody on this request'}
                  </span>
                )}
              </dd>
            </div>
          </dl>
        </Card>
      </div>

      {hasHandoverPhotos ? (
        <Section
          title="Hand-over photos"
          description="Condition photos recorded by the Lab Manager at handover."
        >
          {hasFourPhotos ? (
            <ul className="flex flex-wrap gap-4">
              {PHOTO_POSITIONS.map((pos) => {
                const photo = request.handoverPhotos[pos];
                const label = PHOTO_POSITION_LABEL[pos];
                return (
                  <li key={pos} className="flex flex-col items-center gap-1.5 text-xs text-ink-2">
                    {photo ? (
                      <PhotoThumb
                        url={photo.url}
                        label={`Hand-over ${label.toLowerCase()}`}
                        description={`${label} photo recorded at handover for ${request.item.name}.`}
                      />
                    ) : (
                      <span className="grid size-16 place-items-center rounded-2xl border border-dashed border-line text-ink-3">
                        —
                      </span>
                    )}
                    <span>{label}</span>
                  </li>
                );
              })}
            </ul>
          ) : request.legacyHandoverPhoto ? (
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <PhotoThumb
                url={request.legacyHandoverPhoto.url}
                label="Hand-over"
                description={`Handover photo recorded for ${request.item.name}.`}
              />
              <p className="text-ink-2">
                Handed over with a single condition photo prior to the four-sided handover format.
              </p>
            </div>
          ) : null}
        </Section>
      ) : null}

      {request.history.length > 0 ? (
        <Section title="Request & borrowing history" flush>
          <div className="px-1 pb-2 [&_li:last-child>div]:border-b-0">
            <HistoryTimeline
              lines={request.history}
              labNames={{ [request.lab.id]: request.lab.name }}
            />
          </div>
        </Section>
      ) : null}
    </div>
  );
}
