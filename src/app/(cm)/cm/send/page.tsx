import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import type { StockRow } from '@/contracts';
import { getDataSource } from '@/data-access/server';
import { first, type RawSearchParams } from '@/client/search-params';
import { listAllStock } from '@/app/(cm)/cm/send/load-stock';
import { SendWizard, type SourceKey } from '@/app/(cm)/cm/send/SendWizard';
import { Banner } from '@/components/ui/Banner';
import { PageHeader } from '@/components/ui/PageHeader';

export const metadata: Metadata = { title: 'Send to lab' };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuidOrEmpty = (v: string | undefined) => (v && UUID_RE.test(v) ? v : '');

/**
 * S-06 Send to lab (FR-08, FR-11, D-029): one flow for both movements.
 * - Send from Central Store: With Central Manager → In transit; the Central Manager stays responsible until the
 *   receiving Lab Associate accepts.
 * - Transfer between campuses: In lab → Reserved for transfer at the supplying campus; its Lab Associate stays
 *   responsible and marks them shipped (their own screen, not built here).
 *
 * Prefill (links from Stock and Requests): `?source=central`, `?type=transfer&from=<labId>`, `&to=<labId>`,
 * `&request=<transferRequestId>`, `&alloc=<allocationId,…>` (Central Store rows chosen on Stock).
 * The item list is read on the server for the source in the URL; changing the source reloads it.
 */
export default async function SendPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const sp = await searchParams;
  // The old "Open shipments" tab now lives under Requests → Movements in progress.
  if (first(sp.tab) === 'open') redirect('/cm/requests?tab=movements&kind=central');

  const type = first(sp.type) === 'transfer' ? 'transfer' : 'central';
  const fromParam = uuidOrEmpty(first(sp.from) ?? first(sp.fromLab));
  const toParam = uuidOrEmpty(first(sp.to));
  const requestId = uuidOrEmpty(first(sp.request));
  const data = getDataSource();

  const [labs, request] = await Promise.all([
    data.listLabOptions(),
    requestId ? data.getTransferRequest(requestId) : Promise.resolve(null),
  ]);
  const fromLab = type === 'transfer' ? labs.find((l) => l.id === fromParam) : undefined;

  let rows: StockRow[] = [];
  let loadedKey: SourceKey = null;
  if (type === 'central') {
    rows = await listAllStock(data, { central: true, status: 'WITH_CENTRAL_MANAGER' });
    loadedKey = 'central';
  } else if (fromLab) {
    // Only In lab stock physically at the supplying campus: never student-held, reserved, moving or flagged.
    rows = (await listAllStock(data, { labId: fromLab.id, status: 'IN_LAB' })).filter(
      (r) => r.status === 'IN_LAB' && r.lab?.id === fromLab.id,
    );
    loadedKey = `lab:${fromLab.id}`;
  }

  const waiting = request?.state === 'WAITING' ? request : null;
  const preselected =
    type === 'central' ? (first(sp.alloc) ?? '').split(',').filter((x) => UUID_RE.test(x)) : [];

  return (
    <>
      <PageHeader
        title="Send to lab"
        description="Send items from the Central Store, or move items between campuses. Nothing changes until you confirm on the Review step."
        crumbs={
          waiting
            ? [
                { label: 'Requests', href: '/cm/requests' },
                { label: `${waiting.lab.name} request`, href: `/cm/requests/${waiting.id}` },
                { label: 'Send to lab' },
              ]
            : undefined
        }
      />
      {request && !waiting ? (
        <Banner tone="info" title="This request has already been decided." className="mb-4">
          Anything you send now is a separate movement and is not linked to that request.
        </Banner>
      ) : null}
      {requestId && !request ? (
        <Banner tone="warning" title="We couldn't find that request." className="mb-4">
          You can still send items below. To act on a request, open it from Requests.
        </Banner>
      ) : null}
      <SendWizard
        labs={labs}
        rows={rows}
        loadedKey={loadedKey}
        initial={{
          type,
          fromLabId: fromLab?.id ?? '',
          toLabId: waiting ? waiting.lab.id : toParam,
        }}
        request={
          waiting
            ? {
                id: waiting.id,
                version: waiting.version,
                labId: waiting.lab.id,
                labName: waiting.lab.name,
                requestedBy: waiting.requestedBy.name,
                reason: waiting.reason,
                lines: waiting.lines,
              }
            : null
        }
        preselected={preselected}
      />
    </>
  );
}
