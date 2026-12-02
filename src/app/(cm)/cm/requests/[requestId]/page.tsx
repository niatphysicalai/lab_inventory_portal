import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDataSource } from '@/data-access/server';
import { classifyRequest, lineFulfilment } from '@/domain/movement/fulfilment';
import { formatCount, formatDateTime } from '@/client/format';
import { DeclineButton } from '@/app/(cm)/cm/requests/DeclineButton';
import {
  MovementProgress,
  MovementResponsible,
  MovementRoute,
  MovementTypeBadge,
} from '@/app/(cm)/cm/requests/movement-parts';
import { LabStatusBadge } from '@/components/domain/StatusBadge';
import { Badge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { ChangeSummary } from '@/components/ui/ChangeSummary';
import { PageHeader } from '@/components/ui/PageHeader';
import { Sub, Table, Td, Th, Tr } from '@/components/ui/Table';

export const metadata: Metadata = { title: 'Review request' };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Review one Lab Associate request (FR-10, FR-11, D-029). Read-only: shows Central Store availability and which
 * campuses hold each item In lab. The Central Manager then chooses: send from the Central Store, transfer from a
 * campus (both continue in Send to lab with the request linked), or decline with a note. Nothing is reserved here.
 */
export default async function RequestReviewPage({
  params,
}: {
  params: Promise<{ requestId: string }>;
}) {
  const { requestId } = await params;
  if (!UUID_RE.test(requestId)) notFound();
  const data = getDataSource();
  const request = await data.getTransferRequest(requestId);
  if (!request) notFound();

  const itemIds = [...new Set(request.lines.map((l) => l.itemId).filter(Boolean))] as string[];
  const [centralRecord, holders, movement] = await Promise.all([
    data.getCentralAvailability(itemIds),
    data.listInLabHolders(itemIds),
    request.resultingShipmentId
      ? data.listMovements({ ids: [request.resultingShipmentId] }).then((m) => m[0] ?? null)
      : Promise.resolve(null),
  ]);
  const central = new Map(Object.entries(centralRecord));
  const option = classifyRequest(request.lines, central);
  const waiting = request.state === 'WAITING';
  // Never offer the requesting campus as its own supplier.
  const otherHolders = holders.filter((h) => h.lab.id !== request.lab.id);
  const anyCentral = request.lines.some((l) => lineFulfilment(l, central).centralAvailable > 0);
  const base = `to=${request.lab.id}&request=${request.id}`;
  const title = `${request.lab.name} request`;

  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Requests', href: '/cm/requests' }, { label: title }]}
        title={title}
        description={`Asked by ${request.requestedBy.name} (Lab Associate) on ${formatDateTime(request.createdAt)} IST.`}
        badge={
          waiting ? (
            <Badge tone="warning">Waiting</Badge>
          ) : request.state === 'DECLINED' ? (
            <Badge>Declined</Badge>
          ) : (
            <Badge tone="success">Went ahead</Badge>
          )
        }
      />

      <div className="mb-4 max-w-[880px] rounded-md border border-line bg-surface px-4 py-3 text-sm">
        <span className="font-medium">Reason:</span> {request.reason}
      </div>

      <h2 className="mb-2 text-base font-semibold">What was asked for</h2>
      <Table caption="Requested items, Central Store availability and campuses holding them">
        <thead>
          <tr>
            <Th>Item</Th>
            <Th align="right">Asked for</Th>
            <Th align="right">Central Store has</Th>
            <Th>Campuses with it In lab</Th>
          </tr>
        </thead>
        <tbody>
          {request.lines.map((l, i) => {
            const f = lineFulfilment(l, central);
            const here = otherHolders.filter((h) => h.itemId === l.itemId);
            return (
              <Tr key={i}>
                <Td className="align-top">
                  {l.description}
                  {!l.itemId ? <Sub>Not linked to a stock item</Sub> : null}
                </Td>
                <Td align="right" className="align-top">
                  {formatCount(l.quantity)}
                </Td>
                <Td align="right" className="align-top">
                  {l.itemId ? (
                    <span className={f.coveredByCentral ? 'text-success-fg' : undefined}>
                      {formatCount(f.centralAvailable)}
                    </span>
                  ) : (
                    '—'
                  )}
                </Td>
                <Td className="max-w-[360px] align-top">
                  {!l.itemId ? (
                    <span className="text-ink-3">Search Stock to find who holds it.</span>
                  ) : here.length ? (
                    here.map((h) => (
                      <span key={h.lab.id} className="block py-0.5">
                        {h.lab.name}: {formatCount(h.quantity)}{' '}
                        {h.lab.lifecycle !== 'ACTIVE' ? (
                          <LabStatusBadge lifecycle={h.lab.lifecycle} />
                        ) : null}
                        {waiting && h.lab.lifecycle === 'ACTIVE' && h.labAssociate ? (
                          <>
                            {' '}
                            <Link
                              href={`/cm/send?type=transfer&from=${h.lab.id}&${base}`}
                              className="text-xs text-accent hover:underline"
                            >
                              Transfer from here
                            </Link>
                          </>
                        ) : null}
                        {!h.labAssociate ? <Sub>No Lab Associate to ship it</Sub> : null}
                      </span>
                    ))
                  ) : (
                    <span className="text-ink-3">No other campus has it In lab.</span>
                  )}
                </Td>
              </Tr>
            );
          })}
        </tbody>
      </Table>
      <p className="mt-2 mb-5 text-sm text-ink-3">
        This is what is held right now. Looking at it reserves nothing.
      </p>

      {waiting ? (
        <section
          aria-labelledby="decide-heading"
          className="max-w-[880px] rounded-md border border-line bg-surface p-5"
        >
          <h2 id="decide-heading" className="text-base font-semibold">
            Decide
          </h2>
          <p className="mt-1 mb-4 text-sm text-ink-2">
            {option === 'CENTRAL_STORE'
              ? 'The Central Store holds enough of every item. You can still choose a campus transfer.'
              : 'The Central Store can’t cover every line. Send what it has, transfer from a campus, or decline.'}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <LinkButton
              variant={option === 'CENTRAL_STORE' ? 'primary' : 'secondary'}
              href={`/cm/send?source=central&${base}`}
              aria-disabled={!anyCentral || undefined}
              className={!anyCentral ? 'pointer-events-none opacity-50' : undefined}
              tabIndex={!anyCentral ? -1 : undefined}
            >
              Send from Central Store
            </LinkButton>
            <LinkButton
              variant={option === 'CENTRAL_STORE' ? 'secondary' : 'primary'}
              href={`/cm/send?type=transfer&${base}`}
            >
              Transfer from a campus
            </LinkButton>
            <DeclineButton
              request={{
                id: request.id,
                version: request.version,
                labName: request.lab.name,
                requestedBy: request.requestedBy.name,
                items: request.lines
                  .map((l) => `${l.description} × ${formatCount(l.quantity)}`)
                  .join('; '),
              }}
            />
          </div>
          {!anyCentral ? (
            <p className="mt-2 text-sm text-ink-3">
              Send from Central Store is unavailable: the Central Store has none of these items.
            </p>
          ) : null}
        </section>
      ) : (
        <section className="max-w-[880px] rounded-md border border-line bg-surface p-5">
          <h2 className="text-base font-semibold">Decision</h2>
          <ChangeSummary
            rows={[
              [
                'Decision',
                request.state === 'DECLINED'
                  ? `Declined: “${request.decisionNote ?? ''}”`
                  : movement
                    ? movement.kind === 'CENTRAL_TO_LAB'
                      ? 'Sent from the Central Store'
                      : `Transfer from ${movement.fromLab?.name ?? 'a campus'}`
                    : 'Went ahead',
              ],
              [
                'Decided',
                `${request.decidedAt ? formatDateTime(request.decidedAt) : ''}${request.decidedBy ? ` by ${request.decidedBy.name}` : ''}`,
              ],
              ...(movement
                ? ([
                    [
                      'Movement',
                      <span key="m">
                        <MovementTypeBadge kind={movement.kind} /> <MovementRoute m={movement} />
                      </span>,
                    ],
                    ['Where it is', <MovementProgress key="p" m={movement} />],
                    ['Responsible', <MovementResponsible key="r" m={movement} />],
                    ...(movement.note ? ([['Note', movement.note]] as [string, string][]) : []),
                  ] as [string, React.ReactNode][])
                : []),
            ]}
          />
          {movement && movement.state !== 'COMPLETED' ? (
            <p className="mt-2 text-sm text-ink-3">
              The request is decided. The movement completes when the receiving Lab Associate
              accepts or flags every item.
            </p>
          ) : null}
        </section>
      )}
    </>
  );
}
