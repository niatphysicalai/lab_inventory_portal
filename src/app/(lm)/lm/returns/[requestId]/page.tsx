import { Camera, History, Undo2 } from 'lucide-react';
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
import { HandoverPhotoSet } from '@/app/(lm)/lm/handover/_parts/HandoverPhotoSet';
import { RequestFacts, studentLabel } from '@/app/(lm)/lm/handover/_parts/RequestFacts';
import { ReturnPanel } from '@/app/(lm)/lm/returns/[requestId]/ReturnPanel';

export const metadata: Metadata = { title: 'Check a return' };

/** FR-15: compare the item with its hand-over photos, take four photos and accept the return, or report a problem. */
export default async function ReturnCheckPage({
  params,
}: {
  params: Promise<{ requestId: string }>;
}) {
  const { requestId } = await params;
  const { user, lab } = await requireLabManager();
  const request = await lmBorrowingRequest(requestId);
  if (!request) notFound();
  const returned = request.units.RETURNED ?? 0;

  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Returns', href: '/lm/returns' }, { label: studentLabel(request) }]}
        title={`Return from ${request.student.name}`}
        description={`${request.item.name} · ${returned || request.quantity} ${(returned || request.quantity) === 1 ? 'unit' : 'units'}`}
      />
      <Card className="mb-6 p-5 sm:p-6">
        <RequestFacts
          request={request}
          extra={[
            [
              'Handed over',
              request.handedOverAt ? `${formatDateTime(request.handedOverAt)} IST` : '—',
            ],
            [
              'Returned',
              request.returnStartedAt ? `${formatDateTime(request.returnStartedAt)} IST` : '—',
            ],
          ]}
        />
      </Card>

      <Panel
        icon={Camera}
        title="Hand-over photos"
        description="Compare the item with how it looked when it was handed over."
      >
        <HandoverPhotoSet request={request} />
      </Panel>

      {Object.keys(request.returnPhotos).length > 0 ? (
        <Panel icon={Undo2} iconClassName="bg-coral" title="Return photos">
          <HandoverPhotoSet request={request} returned />
        </Panel>
      ) : null}
      {returned > 0 ? (
        <ReturnPanel
          request={{
            id: request.id,
            version: request.version,
            quantity: returned,
            itemName: request.item.name,
            studentName: studentLabel(request),
            problemRecorded: request.problemRecorded,
          }}
          labManagerName={user.name}
        />
      ) : (
        <Banner tone="info" title="This item is not waiting for a return check." className="mb-6">
          Its history is below.
        </Banner>
      )}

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
