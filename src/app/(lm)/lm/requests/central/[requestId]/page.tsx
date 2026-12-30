import { MapPin, Package } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { requireLabManager } from '@/data-access/lm-server';
import { getLmCentralRequest } from '@/data-access/lm/movement';
import { formatCount, formatDateTime } from '@/client/format';
import { PrepareForm } from '@/app/(lm)/lm/requests/central/[requestId]/PrepareForm';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { Banner } from '@/components/ui/Banner';
import { Badge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { CARD, FLUSH_TABLE, Panel } from '@/components/lm/parts';
import { cn } from '@/components/ui/cn';
import { PageHeader } from '@/components/ui/PageHeader';
import { Sub, Table, Td, Th, Tr } from '@/components/ui/Table';

export const metadata: Metadata = { title: 'Request from the Central Manager' };

/**
 * One Central Manager request to this campus (D-030). While it is waiting, the Lab Manager prepares the items:
 * In lab → Reserved for transfer (they stay responsible). Fewer than asked needs a note ("Partly sent").
 */
export default async function LmCentralRequestPage({
  params,
}: {
  params: Promise<{ requestId: string }>;
}) {
  const { requestId } = await params;
  const { lab } = await requireLabManager();
  const found = await getLmCentralRequest(requestId);
  if (!found || found.request.lab.id !== lab.id) notFound();
  const { request: r, stock } = found;

  return (
    <>
      <PageHeader
        crumbs={[
          { label: 'Requests', href: '/lm/requests' },
          { label: `Asked ${formatDateTime(r.createdAt)}` },
        ]}
        title={
          r.stage === 'WAITING'
            ? 'Prepare items for the Central Store'
            : 'Request from the Central Manager'
        }
        description={`${r.requestedBy.name} asked on ${formatDateTime(r.createdAt)} IST.`}
      />
      <dl className={cn(CARD, 'mb-6 grid gap-x-8 gap-y-4 p-5 text-sm md:grid-cols-2 sm:p-6')}>
        <div className="min-w-0">
          <dt className="text-xs font-medium text-ink-2">Reason</dt>
          <dd className="mt-1 font-medium break-words text-ink">{r.reason}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs font-medium text-ink-2">Instructions</dt>
          <dd className="mt-1 font-medium break-words text-ink">{r.instructions ?? '—'}</dd>
        </div>
      </dl>

      {r.stage === 'WAITING' ? (
        <PrepareForm
          request={{ id: r.id, version: r.version, lines: r.lines }}
          stock={stock.flatMap((g) => g.lines)}
        />
      ) : (
        <>
          {r.partlySent ? (
            <Banner tone="info" title="Partly sent" className="mb-6">
              <span className="break-words">Your note: “{r.shortfallNote}”</span>
            </Banner>
          ) : null}
          <Panel icon={Package} iconClassName="bg-sky" title="Items" flush>
            <Table caption="Items asked for" className={FLUSH_TABLE}>
              <thead>
                <tr>
                  <Th>Item</Th>
                  <Th align="right">Asked for</Th>
                </tr>
              </thead>
              <tbody>
                {r.lines.map((l) => (
                  <Tr key={l.itemId}>
                    <Td className="font-semibold">
                      {l.itemName}
                      {l.serialOrTag ? <Sub mono>{l.serialOrTag}</Sub> : null}
                    </Td>
                    <Td align="right" className="text-base font-semibold">
                      {formatCount(l.quantity)}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </Panel>
          <Panel icon={MapPin} iconClassName="bg-sage" title="Where the items are">
            <p className="max-w-3xl rounded-2xl bg-[#f4f5f1] px-4 py-4 text-sm leading-7 text-ink">
              {r.stage === 'PREPARED' ? (
                <>
                  <StatusBadge status="RESERVED_FOR_TRANSFER" quantity={r.shipment?.units} /> You
                  prepared them on {r.actionedAt ? formatDateTime(r.actionedAt) : ''} IST. Ship them
                  when they leave the campus. You stay responsible until the Central Manager
                  accepts.
                </>
              ) : r.stage === 'IN_TRANSIT' ? (
                <>
                  <StatusBadge status="IN_TRANSIT" quantity={r.shipment?.units} /> On the way to the
                  Central Store. You stay responsible until the Central Manager accepts.
                </>
              ) : (
                <>
                  <Badge tone="success">Received</Badge> The Central Manager received{' '}
                  {formatCount(r.shipment?.unitsAccepted ?? 0)}
                  {r.shipment?.unitsFlagged
                    ? ` and flagged ${formatCount(r.shipment.unitsFlagged)}. Flagged items stay your responsibility until the problem is resolved.`
                    : '.'}
                </>
              )}
            </p>
            {r.stage === 'PREPARED' && r.shipment ? (
              <div className="mt-5">
                <LinkButton variant="primary" href={`/lm/to-ship/${r.shipment.id}`}>
                  Ship these items
                </LinkButton>
              </div>
            ) : null}
          </Panel>
        </>
      )}
    </>
  );
}
