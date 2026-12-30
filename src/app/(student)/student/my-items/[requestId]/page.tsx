import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Clock } from 'lucide-react';
import { formatDateTime, units } from '@/client/format';
import { HistoryTimeline } from '@/components/domain/HistoryTimeline';
import { StatusBadge, studentProgressIcon } from '@/components/domain/StatusBadge';
import { Badge, type Tone } from '@/components/ui/Badge';
import { Banner } from '@/components/ui/Banner';
import { Card, Section } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { getStudentRequestDetail } from '@/data-access/student/queries';
import {
  describeStudentRequestProgress,
  type StudentRequestDetailData,
} from '@/data-access/student/views';
import { HandoverPhotoGallery } from '@/app/(student)/student/my-items/_components/HandoverPhotoGallery';
import { StudentItemActionButtons } from '@/app/(student)/student/my-items/_components/MyItemsClient';

export const metadata: Metadata = { title: 'Item details' };

function bannerToneFor(tone: Tone): 'danger' | 'warning' | 'info' | 'success' {
  if (tone === 'danger' || tone === 'warning' || tone === 'success') return tone;
  return 'info';
}

function ActiveStatusBadge({ detail }: { detail: StudentRequestDetailData }) {
  if ((detail.units.HANDED_OVER ?? 0) > 0) return <StatusBadge status="HANDED_OVER" />;
  if ((detail.units.WITH_STUDENT ?? 0) > 0) return <StatusBadge status="WITH_STUDENT" />;
  if ((detail.units.RETURNED ?? 0) > 0) return <StatusBadge status="RETURNED" />;
  if ((detail.units.RESERVED_FOR_STUDENT ?? 0) > 0) {
    return <StatusBadge status="RESERVED_FOR_STUDENT" />;
  }
  const progress = describeStudentRequestProgress(detail);
  return (
    <Badge tone={progress.tone} icon={studentProgressIcon(detail)}>
      {progress.label}
    </Badge>
  );
}

export default async function StudentRequestDetailPage({
  params,
}: {
  params: Promise<{ requestId: string }>;
}) {
  const { requestId } = await params;
  const detail = await getStudentRequestDetail(requestId);
  if (!detail) notFound();

  const progress = describeStudentRequestProgress(detail);
  const hasPhotos =
    Object.keys(detail.handoverPhotos).length > 0 ||
    Boolean(detail.legacyHandoverPhoto) ||
    Boolean(detail.returnPhoto);

  return (
    <div className="min-w-0">
      <PageHeader
        crumbs={[{ label: 'My items', href: '/student/my-items' }, { label: detail.item.name }]}
        title={detail.item.name}
        badge={<ActiveStatusBadge detail={detail} />}
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="tabular font-medium text-ink">{units(detail.quantity)}</span>
            {detail.item.serialOrTag ? (
              <span className="font-mono text-xs text-ink-2">Tag: {detail.item.serialOrTag}</span>
            ) : null}
            <span>{detail.lab.name}</span>
          </span>
        }
        actions={<StudentItemActionButtons record={detail} />}
      />

      <div className="mb-6 space-y-3">
        <Banner tone={bannerToneFor(progress.tone)} title={progress.label}>
          <p>{progress.nextStep}</p>
        </Banner>

        {detail.problemRecorded && detail.problemNote ? (
          <Banner tone="danger" title="Discrepancy recorded on return">
            <p>{detail.problemNote}</p>
          </Banner>
        ) : null}
      </div>

      <div className="grid min-w-0 items-start gap-x-6 xl:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
        <div className="min-w-0">
          <Card className="mb-8 p-5 sm:p-6">
            <h2 className="mb-4 text-lg font-semibold tracking-[-0.02em] text-ink">
              Request summary
            </h2>
            <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-2">
              <div className="min-w-0 rounded-2xl bg-[#f4f5f1] px-4 py-3.5 sm:col-span-2 lg:col-span-1 xl:col-span-2">
                <dt className="text-xs font-medium text-ink-2">Equipment</dt>
                <dd className="mt-1 text-base font-semibold break-words text-ink">
                  {detail.item.name}
                </dd>
                {detail.item.serialOrTag ? (
                  <dd className="mt-0.5 font-mono text-xs text-ink-2">{detail.item.serialOrTag}</dd>
                ) : null}
              </div>

              <div className="min-w-0 rounded-2xl bg-[#f4f5f1] px-4 py-3.5">
                <dt className="text-xs font-medium text-ink-2">Quantity</dt>
                <dd className="tabular mt-1 text-base font-semibold text-ink">
                  {units(detail.quantity)}
                </dd>
              </div>

              <div className="min-w-0 rounded-2xl bg-[#f4f5f1] px-4 py-3.5">
                <dt className="text-xs font-medium text-ink-2">Campus lab</dt>
                <dd className="mt-1 text-base font-semibold break-words text-ink">
                  {detail.lab.name}
                </dd>
              </div>

              <div className="min-w-0 rounded-2xl bg-[#f4f5f1] px-4 py-3.5 sm:col-span-2 lg:col-span-3 xl:col-span-2">
                <dt className="text-xs font-medium text-ink-2">Reason for request</dt>
                <dd className="mt-1 leading-relaxed break-words text-ink">{detail.reason}</dd>
              </div>

              {detail.decisionNote ? (
                <div className="min-w-0 rounded-2xl bg-[#f4f5f1] px-4 py-3.5 sm:col-span-2 lg:col-span-3 xl:col-span-2">
                  <dt className="text-xs font-medium text-ink-2">Instructor note</dt>
                  <dd className="mt-1 leading-relaxed break-words text-ink">
                    {detail.decisionNote}
                  </dd>
                </div>
              ) : null}

              <div className="min-w-0 rounded-2xl bg-[#f4f5f1] px-4 py-3.5">
                <dt className="text-xs font-medium text-ink-2">Requested</dt>
                <dd className="tabular mt-1 font-medium text-ink">
                  {formatDateTime(detail.requestedAt)} IST
                </dd>
              </div>

              {detail.decidedAt ? (
                <div className="min-w-0 rounded-2xl bg-[#f4f5f1] px-4 py-3.5">
                  <dt className="text-xs font-medium text-ink-2">Instructor decision</dt>
                  <dd className="tabular mt-1 font-medium text-ink">
                    {formatDateTime(detail.decidedAt)} IST
                  </dd>
                </div>
              ) : null}

              {detail.handedOverAt ? (
                <div className="min-w-0 rounded-2xl bg-[#f4f5f1] px-4 py-3.5">
                  <dt className="text-xs font-medium text-ink-2">Handed over</dt>
                  <dd className="tabular mt-1 font-medium text-ink">
                    {formatDateTime(detail.handedOverAt)} IST
                  </dd>
                </div>
              ) : null}

              {detail.acceptedAt ? (
                <div className="min-w-0 rounded-2xl bg-[#f4f5f1] px-4 py-3.5">
                  <dt className="text-xs font-medium text-ink-2">Accepted by you</dt>
                  <dd className="tabular mt-1 font-medium text-ink">
                    {formatDateTime(detail.acceptedAt)} IST
                  </dd>
                </div>
              ) : null}

              {detail.returnStartedAt ? (
                <div className="min-w-0 rounded-2xl bg-[#f4f5f1] px-4 py-3.5">
                  <dt className="text-xs font-medium text-ink-2">Return started</dt>
                  <dd className="tabular mt-1 font-medium text-ink">
                    {formatDateTime(detail.returnStartedAt)} IST
                  </dd>
                </div>
              ) : null}

              {detail.returnedAcceptedAt ? (
                <div className="min-w-0 rounded-2xl bg-[#f4f5f1] px-4 py-3.5">
                  <dt className="text-xs font-medium text-ink-2">Return accepted</dt>
                  <dd className="tabular mt-1 font-medium text-ink">
                    {formatDateTime(detail.returnedAcceptedAt)} IST
                  </dd>
                </div>
              ) : null}
            </dl>
          </Card>

          {hasPhotos ? (
            <Section
              title="Handover and return photos"
              description="Read-only photographs recorded by your Lab Manager during handover and return inspection."
            >
              <HandoverPhotoGallery
                handoverPhotos={detail.handoverPhotos}
                legacyHandoverPhoto={detail.legacyHandoverPhoto}
                returnPhoto={detail.returnPhoto}
                handedOverAt={detail.handedOverAt}
                returnedAt={detail.returnedAcceptedAt ?? detail.returnStartedAt}
                returnProblemRecorded={detail.problemRecorded}
              />
            </Section>
          ) : null}
        </div>

        <Section
          title="Timeline"
          description="Permanent read-only history of status and responsibility changes for this request."
          flush={detail.history.length > 0}
          className="[&_li:last-child>div]:border-b-0"
        >
          {detail.history.length > 0 ? (
            <HistoryTimeline lines={detail.history} labNames={detail.labNames} />
          ) : (
            <div className="flex items-center gap-2.5 text-sm text-ink-2">
              <Clock
                aria-hidden="true"
                size={16}
                strokeWidth={1.75}
                className="shrink-0 text-ink-3"
              />
              <span>No inventory timeline entries have been recorded for this request yet.</span>
            </div>
          )}
        </Section>
      </div>
    </div>
  );
}
