import type { Metadata } from 'next';
import { getDataSource } from '@/data-access/server';
import { first, type RawSearchParams } from '@/client/search-params';
import { TransferWizard } from '@/app/(cm)/cm/transfers/new/TransferWizard';
import { Banner } from '@/components/ui/Banner';
import { PageHeader } from '@/components/ui/PageHeader';

export const metadata: Metadata = { title: 'Start a transfer' };

/** S-08 Start a transfer (FR-11): from a request, from a lab's Move action, or on the CM's own initiative. */
export default async function StartTransferPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const sp = await searchParams;
  const data = getDataSource();
  const requestId = first(sp.request);
  const request = requestId ? await data.getTransferRequest(requestId) : null;
  const fromLabId = first(sp.fromLab) ?? '';
  const labs = await data.listLabOptions();
  const fromLab = labs.find((l) => l.id === fromLabId);
  const stock = fromLab
    ? await data.listStock({ labId: fromLab.id, status: 'IN_LAB', page: 1, pageSize: 100 })
    : null;
  const items = request
    ? request.lines.map((l) => `${l.description} × ${l.quantity}`).join('; ')
    : '';
  return (
    <>
      <PageHeader
        crumbs={[
          { label: 'Transfer requests', href: '/cm/transfers' },
          { label: 'Start a transfer' },
        ]}
        title="Start a transfer"
        description={
          request
            ? `For ${request.lab.name}'s request: ${items}`
            : 'Move items that are In lab from one lab to another.'
        }
      />
      {request && request.state !== 'WAITING' ? (
        <Banner tone="info" title="This request has already been decided." className="mb-4">
          You can still start a separate transfer below.
        </Banner>
      ) : null}
      {request?.state === 'WAITING' ? (
        <p className="mb-4 max-w-[720px] rounded-md border border-line bg-surface px-4 py-3 text-sm">
          <span className="font-medium">Reason from {request.requestedBy.name}:</span>{' '}
          {request.reason}
          <span className="mt-1 block text-xs text-ink-3">
            Whether a request can be met in part or from several labs is awaiting a product
            decision; this transfer uses one supplying lab.
          </span>
        </p>
      ) : null}
      <TransferWizard
        key={fromLabId}
        labs={labs}
        fromLabId={fromLab?.id ?? ''}
        toLabId={request?.state === 'WAITING' ? request.lab.id : ''}
        requestId={request?.state === 'WAITING' ? request.id : undefined}
        rows={stock?.data ?? []}
      />
    </>
  );
}
