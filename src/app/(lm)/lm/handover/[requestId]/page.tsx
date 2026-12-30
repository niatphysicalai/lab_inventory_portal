import { Camera, History } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { formatDateTime } from '@/client/format';
import { HistoryTimeline } from '@/components/domain/HistoryTimeline';
import { Banner } from '@/components/ui/Banner';
import { Panel } from '@/components/lm/parts';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { requireLabManager } from '@/data-access/lm-server';
import { lmBorrowingRequest } from '@/data-access/lm/borrowing';
import { CancelHandOverButton } from '@/app/(lm)/lm/handover/[requestId]/CancelHandOverButton';
import { HandOverPanel } from '@/app/(lm)/lm/handover/[requestId]/HandOverPanel';
import { HandoverPhotoSet } from '@/app/(lm)/lm/handover/_parts/HandoverPhotoSet';
import { RequestFacts, studentLabel } from '@/app/(lm)/lm/handover/_parts/RequestFacts';

export const metadata: Metadata = { title: 'Hand over' };

/** FR-14 / D-030: check the approved request, take four photos, hand the item over (T-09). */
export default async function HandOverPage({ params }: { params: Promise<{ requestId: string }> }) {
  const { requestId } = await params;
  const { user, lab } = await requireLabManager();
  const request = await lmBorrowingRequest(requestId);
  if (!request) notFound();
  const ready = request.status === 'APPROVED' && (request.units.RESERVED_FOR_STUDENT ?? 0) > 0;
  const waiting = (request.units.HANDED_OVER ?? 0) > 0;
  const title = `Hand over to ${request.student.name}`;

  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Hand over', href: '/lm/handover' }, { label: studentLabel(request) }]}
        title={title}
        description={`${request.item.name} · ${request.quantity} ${request.quantity === 1 ? 'unit' : 'units'}`}
      />
      <Card className="mb-6 p-5 sm:p-6">
        <RequestFacts request={request} />
      </Card>

      {ready ? (
        <HandOverPanel
          request={{
            id: request.id,
            version: request.version,
            quantity: request.quantity,
            itemName: request.item.name,
            studentName: studentLabel(request),
          }}
          labManagerName={user.name}
        />
      ) : waiting ? (
        <Banner
          tone="info"
          title="Handed over. Waiting for the student to accept."
          className="mb-6"
          actions={
            <CancelHandOverButton
              request={{
                id: request.id,
                version: request.version,
                itemName: request.item.name,
                studentName: request.student.name,
              }}
            />
          }
        >
          {request.handedOverAt
            ? `Handed over on ${formatDateTime(request.handedOverAt)} IST. `
            : ''}
          You stay responsible until {request.student.name} accepts it in the portal.
        </Banner>
      ) : (
        <Banner
          tone="info"
          title="There is nothing to hand over for this request."
          className="mb-6"
        >
          {request.status === 'WAITING'
            ? 'The Instructor has not approved it yet.'
            : 'It is no longer waiting for a hand-over. Its history is below.'}
        </Banner>
      )}

      {!ready && (Object.keys(request.handoverPhotos).length || request.legacyHandoverPhoto) ? (
        <Panel icon={Camera} title="Hand-over photos">
          <HandoverPhotoSet request={request} />
        </Panel>
      ) : null}

      {request.history.length ? (
        <Panel icon={History} iconClassName="bg-lilac" title="History" flush>
          <div className="border-t border-line px-2 pb-2">
            <HistoryTimeline lines={request.history} labNames={{ [lab.id]: lab.name }} />
          </div>
        </Panel>
      ) : null}
    </>
  );
}
