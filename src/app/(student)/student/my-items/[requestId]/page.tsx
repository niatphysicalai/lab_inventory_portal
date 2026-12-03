import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Clock } from 'lucide-react';
import { formatDateTime, units } from '@/client/format';
import { HistoryTimeline } from '@/components/domain/HistoryTimeline';
import { StatusBadge } from '@/components/domain/StatusBadge';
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

const TONE_MARKER: Record<Tone, string> = {
  neutral: '●',
  success: '●',
  info: '●',
  warning: '→',
  reserved: '◆',
  danger: '▲',
};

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
    <Badge tone={progress.tone} marker={TONE_MARKER[progress.tone]}>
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

      <div className="mb-5 space-y-3">
        <Banner tone={bannerToneFor(progress.tone)} title={progress.label}>
          <p>{progress.nextStep}</p>
        </Banner>

        {detail.problemRecorded && detail.problemNote ? (
          <Banner tone="danger" title="Discrepancy recorded on return">
            <p>{detail.problemNote}</p>
          </Banner>
        ) : null}
      </div>

      <Card className="mb-5 p-5">
        <h2 className="mb-3 text-base font-semibold tracking-[-0.01em] text-brand-navy">
          Request summary
        </h2>
        <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <div className="min-w-0">
            <dt className="text-xs font-medium text-ink-3">Equipment</dt>
            <dd className="mt-0.5 font-medium text-ink">{detail.item.name}</dd>
            {detail.item.serialOrTag ? (
              <dd className="mt-0.5 font-mono text-xs text-ink-2">{detail.item.serialOrTag}</dd>
            ) : null}
          </div>

          <div className="min-w-0">
            <dt className="text-xs font-medium text-ink-3">Quantity</dt>
            <dd className="tabular mt-0.5 font-medium text-ink">{units(detail.quantity)}</dd>
          </div>

          <div className="min-w-0">
            <dt className="text-xs font-medium text-ink-3">Campus lab</dt>
            <dd className="mt-0.5 font-medium text-ink">{detail.lab.name}</dd>
          </div>

          <div className="min-w-0 sm:col-span-2 lg:col-span-3">
            <dt className="text-xs font-medium text-ink-3">Reason for request</dt>
            <dd className="mt-0.5 text-ink">{detail.reason}</dd>
          </div>

          {detail.decisionNote ? (
            <div className="min-w-0 sm:col-span-2 lg:col-span-3">
              <dt className="text-xs font-medium text-ink-3">Instructor note</dt>
              <dd className="mt-0.5 text-ink">{detail.decisionNote}</dd>
            </div>
          ) : null}

          <div className="min-w-0">
            <dt className="text-xs font-medium text-ink-3">Requested</dt>
            <dd className="tabular mt-0.5 text-ink">{formatDateTime(detail.requestedAt)} IST</dd>
          </div>

          {detail.decidedAt ? (
            <div className="min-w-0">
              <dt className="text-xs font-medium text-ink-3">Instructor decision</dt>
              <dd className="tabular mt-0.5 text-ink">{formatDateTime(detail.decidedAt)} IST</dd>
            </div>
          ) : null}

          {detail.handedOverAt ? (
            <div className="min-w-0">
              <dt className="text-xs font-medium text-ink-3">Handed over</dt>
              <dd className="tabular mt-0.5 text-ink">{formatDateTime(detail.handedOverAt)} IST</dd>
            </div>
          ) : null}

          {detail.acceptedAt ? (
            <div className="min-w-0">
              <dt className="text-xs font-medium text-ink-3">Accepted by you</dt>
              <dd className="tabular mt-0.5 text-ink">{formatDateTime(detail.acceptedAt)} IST</dd>
            </div>
          ) : null}

          {detail.returnStartedAt ? (
            <div className="min-w-0">
              <dt className="text-xs font-medium text-ink-3">Return started</dt>
              <dd className="tabular mt-0.5 text-ink">
                {formatDateTime(detail.returnStartedAt)} IST
              </dd>
            </div>
          ) : null}

          {detail.returnedAcceptedAt ? (
            <div className="min-w-0">
              <dt className="text-xs font-medium text-ink-3">Return accepted</dt>
              <dd className="tabular mt-0.5 text-ink">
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

      <Section
        title="Timeline"
        description="Permanent read-only history of status and responsibility changes for this request."
        flush={detail.history.length > 0}
      >
        {detail.history.length > 0 ? (
          <HistoryTimeline lines={detail.history} labNames={detail.labNames} />
        ) : (
          <div className="flex items-center gap-2 text-sm text-ink-2">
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
  );
}
