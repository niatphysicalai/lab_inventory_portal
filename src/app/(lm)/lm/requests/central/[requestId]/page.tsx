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
import { Section } from '@/components/ui/Card';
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
      <dl className="mb-5 grid max-w-[720px] grid-cols-[140px_1fr] gap-x-4 gap-y-2 rounded-md border border-line bg-surface p-4 text-sm">
        <dt className="text-ink-2">Reason</dt>
        <dd className="break-words">{r.reason}</dd>
        <dt className="text-ink-2">Instructions</dt>
        <dd className="break-words">{r.instructions ?? '—'}</dd>
      </dl>

      {r.stage === 'WAITING' ? (
        <PrepareForm
          request={{ id: r.id, version: r.version, lines: r.lines }}
          stock={stock.flatMap((g) => g.lines)}
        />
      ) : (
        <>
          {r.partlySent ? (
            <Banner tone="info" title="Partly sent" className="mb-4 max-w-[720px]">
              <span className="break-words">Your note: “{r.shortfallNote}”</span>
            </Banner>
          ) : null}
          <Section title="Items" flush>
            <Table caption="Items asked for">
              <thead>
                <tr>
                  <Th>Item</Th>
                  <Th align="right">Asked for</Th>
                </tr>
              </thead>
              <tbody>
                {r.lines.map((l) => (
                  <Tr key={l.itemId}>
                    <Td>
                      {l.itemName}
                      {l.serialOrTag ? <Sub mono>{l.serialOrTag}</Sub> : null}
                    </Td>
                    <Td align="right">{formatCount(l.quantity)}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </Section>
          <Section title="Where the items are">
            <p className="text-sm">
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
              <div className="mt-3">
                <LinkButton variant="primary" href={`/lm/to-ship/${r.shipment.id}`}>
                  Ship these items
                </LinkButton>
              </div>
            ) : null}
          </Section>
        </>
      )}
    </>
  );
}
