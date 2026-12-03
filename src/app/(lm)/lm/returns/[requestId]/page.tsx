import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { formatDateTime } from '@/client/format';
import { HistoryTimeline } from '@/components/domain/HistoryTimeline';
import { Banner } from '@/components/ui/Banner';
import { Card, Section } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { requireLabManager } from '@/data-access/lm-server';
import { lmBorrowingRequest } from '@/data-access/lm/borrowing';
import { HandoverPhotoSet } from '@/app/(lm)/lm/handover/_parts/HandoverPhotoSet';
import { RequestFacts, studentLabel } from '@/app/(lm)/lm/handover/_parts/RequestFacts';
import { ReturnPanel } from '@/app/(lm)/lm/returns/[requestId]/ReturnPanel';

export const metadata: Metadata = { title: 'Check a return' };

/** FR-15: compare the item with its hand-over photos, take one photo and accept the return, or report a problem. */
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
      <Card className="mb-6 max-w-[880px] p-4">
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

      <Section
        title="Hand-over photos"
        description="Compare the item with how it looked when it was handed over."
      >
        <HandoverPhotoSet request={request} />
      </Section>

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
        <Banner
          tone="info"
          title="This item is not waiting for a return check."
          className="mb-6 max-w-[880px]"
        >
          Its history is below.
        </Banner>
      )}

      {request.history.length ? (
        <Section title="History" flush>
          <HistoryTimeline lines={request.history} labNames={{ [lab.id]: lab.name }} />
        </Section>
      ) : null}
    </>
  );
}
