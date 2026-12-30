import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getDataSource } from '@/data-access/server';
import { formatCount, formatDateTime } from '@/client/format';
import {
  CAMPUS_REQUEST_STEPS,
  CampusRequestProgress,
  stageIndex,
  stageText,
} from '@/app/(cm)/cm/requests/campus/campus-parts';
import { Banner } from '@/components/ui/Banner';
import { LinkButton } from '@/components/ui/Button';
import { Section } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { Stepper } from '@/components/ui/Stepper';
import { Sub, Table, Td, Th, Tr } from '@/components/ui/Table';

export const metadata: Metadata = { title: 'Request to a campus' };

/**
 * D-030: one Central Manager request to a campus — what was asked, what the Lab Manager prepared (all, or fewer
 * with a note: "Partly sent"), and where the items are now: Waiting → Prepared → In transit → Received.
 */
export default async function CampusRequestPage({
  params,
}: {
  params: Promise<{ requestId: string }>;
}) {
  const { requestId } = await params;
  const data = getDataSource();
  const r = await data.getCentralRequest(requestId);
  if (!r) notFound();
  const shipment = r.shipment ? await data.getShipment(r.shipment.id) : null;
  const sentByItem = new Map<string, number>();
  for (const l of shipment?.lines ?? [])
    sentByItem.set(l.itemId, (sentByItem.get(l.itemId) ?? 0) + l.quantitySent);
  const title = `Request to ${r.lab.name}`;

  return (
    <>
      <PageHeader
        crumbs={[
          { label: 'Requests', href: '/cm/requests' },
          { label: 'Requests to campuses', href: '/cm/requests?tab=campus' },
          { label: r.lab.name },
        ]}
        title={title}
        description={`Asked on ${formatDateTime(r.createdAt)} IST by ${r.requestedBy.name}. ${stageText(r)}.`}
        actions={
          r.stage === 'IN_TRANSIT' && r.shipment ? (
            <LinkButton variant="primary" href={`/cm/incoming/${r.shipment.id}`}>
              Receive items
            </LinkButton>
          ) : undefined
        }
      />
      <div className="mb-6 w-fit max-w-full rounded-[24px] border border-line bg-surface px-5 py-4 shadow-card [&>ol]:mb-0">
        <Stepper steps={CAMPUS_REQUEST_STEPS} current={stageIndex(r.stage)} />
      </div>

      {r.partlySent ? (
        <Banner tone="info" title="Partly sent" className="mb-6">
          {r.actionedBy?.name ?? 'The Lab Manager'} prepared fewer items than you asked for:{' '}
          <span className="break-words">“{r.shortfallNote}”</span> You can send a new request for
          the rest.
        </Banner>
      ) : null}

      <div className="grid min-w-0 grid-cols-1 items-start gap-x-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,460px)]">
        <Section title="Items" flush>
          <Table
            caption="Items asked for and sent"
            className="rounded-none! border-0! shadow-none!"
          >
            <thead>
              <tr>
                <Th>Item</Th>
                <Th align="right">Asked for</Th>
                <Th align="right">Prepared</Th>
              </tr>
            </thead>
            <tbody>
              {r.lines.map((l) => (
                <Tr key={l.itemId}>
                  <Td className="font-medium">
                    {l.itemName}
                    {l.serialOrTag ? <Sub mono>{l.serialOrTag}</Sub> : null}
                  </Td>
                  <Td align="right" className="text-base font-semibold">
                    {formatCount(l.quantity)}
                  </Td>
                  <Td align="right" className="text-base font-semibold">
                    {r.state === 'WAITING' ? (
                      <span className="text-sm font-normal text-ink-3">Not yet</span>
                    ) : (
                      formatCount(sentByItem.get(l.itemId) ?? 0)
                    )}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </Section>

        <Section title="Details">
          <dl className="grid grid-cols-[104px_minmax(0,1fr)] gap-x-4 gap-y-4 text-sm [&>dd]:font-medium">
            <dt className="text-ink-2">Campus</dt>
            <dd>{r.lab.name}</dd>
            <dt className="text-ink-2">Lab Manager</dt>
            <dd>{r.labManager?.name ?? 'No Lab Manager assigned'}</dd>
            <dt className="text-ink-2">Reason</dt>
            <dd className="break-words">{r.reason}</dd>
            <dt className="text-ink-2">Instructions</dt>
            <dd className="break-words">{r.instructions ?? '—'}</dd>
            <dt className="text-ink-2">Where it is</dt>
            <dd>
              <CampusRequestProgress r={r} />
            </dd>
            {r.actionedAt ? (
              <>
                <dt className="text-ink-2">Prepared</dt>
                <dd>
                  {formatDateTime(r.actionedAt)} IST by {r.actionedBy?.name ?? 'the Lab Manager'}
                </dd>
              </>
            ) : null}
            {r.shipment?.shippedAt ? (
              <>
                <dt className="text-ink-2">Shipped</dt>
                <dd>{formatDateTime(r.shipment.shippedAt)} IST</dd>
              </>
            ) : null}
            {r.shipment?.completedAt ? (
              <>
                <dt className="text-ink-2">Received</dt>
                <dd>{formatDateTime(r.shipment.completedAt)} IST</dd>
              </>
            ) : null}
            <dt className="text-ink-2">Responsible</dt>
            <dd>
              {r.stage === 'RECEIVED'
                ? 'You, for accepted items. Flagged items stay with the Lab Manager and appear in Problems.'
                : `${r.labManager?.name ?? 'The campus Lab Manager'}, until you accept the items.`}
            </dd>
          </dl>
        </Section>
      </div>
    </>
  );
}
