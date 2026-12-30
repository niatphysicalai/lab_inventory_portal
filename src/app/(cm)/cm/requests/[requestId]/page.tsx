import {
  ArrowLeftRight,
  ArrowRight,
  Ban,
  Building2,
  CheckCircle2,
  Clock,
  Info,
  Package,
  Sparkles,
  Truck,
} from 'lucide-react';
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
import { displayRole } from '@/components/copy/labels';
import { LabStatusBadge } from '@/components/domain/StatusBadge';
import { Badge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ChangeSummary } from '@/components/ui/ChangeSummary';
import { PageHeader } from '@/components/ui/PageHeader';
import { Sub, Table, Td, Th, Tr } from '@/components/ui/Table';
import { cn } from '@/components/ui/cn';

export const metadata: Metadata = { title: 'Review request' };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Review one Lab Manager request (FR-10, FR-11, D-029). Read-only: shows Central Store availability and which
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
  const labManagerRole = displayRole('LAB_ASSOCIATE');
  const totalUnits = request.lines.reduce((sum, l) => sum + l.quantity, 0);

  return (
    <div className="min-w-0">
      <PageHeader
        crumbs={[{ label: 'Requests', href: '/cm/requests' }, { label: title }]}
        title={title}
        description={`Requested by ${request.requestedBy.name} (${labManagerRole}) on ${formatDateTime(request.createdAt)} IST.`}
        badge={
          waiting ? (
            <Badge tone="warning" icon={Clock}>
              Awaiting decision
            </Badge>
          ) : request.state === 'DECLINED' ? (
            <Badge tone="neutral" icon={Ban}>
              Declined
            </Badge>
          ) : (
            <Badge tone="success" icon={CheckCircle2}>
              Went ahead
            </Badge>
          )
        }
      />

      {/* Structured request metadata card */}
      <Card className="mb-8 p-5">
        <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-3">
          <div className="flex min-w-0 items-start gap-3.5 rounded-2xl bg-[#f4f5f1] p-4">
            <span
              aria-hidden
              className="grid size-11 shrink-0 place-items-center rounded-2xl bg-sky-soft text-ink"
            >
              <Building2 size={20} strokeWidth={1.75} />
            </span>
            <div className="min-w-0">
              <div className="text-xs font-medium text-ink-2">
                <span>Requesting campus</span>
              </div>
              <p className="mt-1 text-base font-semibold tracking-[-0.01em] text-ink">
                {request.lab.name}
              </p>
              <p className="mt-0.5 text-xs text-ink-2">
                {request.requestedBy.name} · {labManagerRole}
              </p>
            </div>
          </div>

          <div className="flex min-w-0 items-start gap-3.5 rounded-2xl bg-[#f4f5f1] p-4">
            <span
              aria-hidden
              className="grid size-11 shrink-0 place-items-center rounded-2xl bg-lilac text-ink"
            >
              <Clock size={20} strokeWidth={1.75} />
            </span>
            <div className="min-w-0">
              <div className="text-xs font-medium text-ink-2">
                <span>Submitted &amp; volume</span>
              </div>
              <p className="tabular mt-1 text-base font-semibold tracking-[-0.01em] text-ink">
                {formatDateTime(request.createdAt)} IST
              </p>
              <p className="tabular mt-0.5 text-xs text-ink-2">
                {formatCount(request.lines.length)}{' '}
                {request.lines.length === 1 ? 'line item' : 'line items'} ·{' '}
                {formatCount(totalUnits)} {totalUnits === 1 ? 'unit' : 'units'}
              </p>
            </div>
          </div>

          <div className="flex min-w-0 items-start gap-3.5 rounded-2xl bg-[#f4f5f1] p-4">
            <span
              aria-hidden
              className="grid size-11 shrink-0 place-items-center rounded-2xl bg-sage text-ink"
            >
              <Truck size={20} strokeWidth={1.75} />
            </span>
            <div className="min-w-0">
              <div className="text-xs font-medium text-ink-2">
                <span>{waiting ? 'Fulfilment assessment' : 'Movement outcome'}</span>
              </div>
              <div className="mt-1.5">
                {waiting ? (
                  <>
                    {option === 'CENTRAL_STORE' ? (
                      <Badge tone="success" icon={CheckCircle2}>
                        Central Store can fulfil
                      </Badge>
                    ) : (
                      <Badge tone="warning" icon={ArrowLeftRight}>
                        Needs a supplying campus
                      </Badge>
                    )}
                    <p className="mt-1 text-xs text-ink-2">
                      Awaiting your decision — nothing reserved yet.
                    </p>
                  </>
                ) : request.state === 'DECLINED' ? (
                  <>
                    <Badge tone="neutral" icon={Ban}>
                      No movement created
                    </Badge>
                    <p className="mt-1 text-xs text-ink-2">
                      Declined
                      {request.decidedAt ? ` on ${formatDateTime(request.decidedAt)} IST` : ''}.
                    </p>
                  </>
                ) : movement ? (
                  <>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <MovementTypeBadge kind={movement.kind} />
                      {movement.state === 'COMPLETED' ? (
                        <Badge tone="success" icon={CheckCircle2}>
                          Received
                        </Badge>
                      ) : (
                        <Badge tone="warning" icon={Clock}>
                          In progress
                        </Badge>
                      )}
                    </div>
                    <div className="mt-1 text-xs">
                      <MovementRoute m={movement} />
                    </div>
                  </>
                ) : (
                  <Badge tone="success" icon={CheckCircle2}>
                    Went ahead
                  </Badge>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-4 px-1 text-sm leading-relaxed">
          <span className="font-semibold text-brand-navy">Reason:</span>{' '}
          <span className="break-words text-ink">{request.reason}</span>
        </div>
      </Card>

      {/* Requested items table */}
      <section aria-labelledby="items-heading" className="mb-8 min-w-0">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="items-heading" className="text-xl font-semibold tracking-[-0.025em] text-ink">
            What was asked for
          </h2>
          <span className="text-xs text-ink-3">
            Live availability snapshot — viewing this page reserves nothing.
          </span>
        </div>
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
              const shortfall = Math.max(0, l.quantity - f.centralAvailable);
              return (
                <Tr key={i}>
                  <Td className="py-4! align-top">
                    <span className="font-medium text-ink">{l.description}</span>
                    {!l.itemId ? <Sub>Not linked to a stock item</Sub> : null}
                  </Td>
                  <Td
                    align="right"
                    className="py-4! align-top text-lg font-semibold tracking-[-0.02em] text-ink"
                  >
                    {formatCount(l.quantity)}
                  </Td>
                  <Td align="right" className="py-4! align-top">
                    {l.itemId ? (
                      <>
                        <span
                          className={cn(
                            'text-lg font-semibold tracking-[-0.02em]',
                            f.coveredByCentral
                              ? 'text-success-fg'
                              : f.centralAvailable > 0
                                ? 'text-warning-fg'
                                : 'text-ink-3',
                          )}
                        >
                          {formatCount(f.centralAvailable)}
                        </span>
                        {waiting ? (
                          <span
                            className={cn(
                              'mt-0.5 block text-xs',
                              f.coveredByCentral ? 'text-success-fg' : 'text-ink-3',
                            )}
                          >
                            {f.coveredByCentral
                              ? 'Covers line'
                              : `Short by ${formatCount(shortfall)}`}
                          </span>
                        ) : null}
                      </>
                    ) : (
                      <span className="text-ink-3">—</span>
                    )}
                  </Td>
                  <Td className="max-w-[420px] py-4! align-top">
                    {!l.itemId ? (
                      <span className="text-xs text-ink-3">
                        Search Stock to find who holds this item.
                      </span>
                    ) : here.length ? (
                      <ul className="space-y-1.5">
                        {here.map((h) => (
                          <li
                            key={h.lab.id}
                            className="flex min-h-11 flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#f4f5f1] py-1.5 pr-1.5 pl-3.5"
                          >
                            <div className="min-w-0">
                              <span className="font-medium text-ink">{h.lab.name}</span>
                              <span className="tabular ml-1.5 text-xs font-semibold text-ink-2">
                                ({formatCount(h.quantity)})
                              </span>
                              {h.lab.lifecycle !== 'ACTIVE' ? (
                                <span className="ml-1.5 inline-block align-middle">
                                  <LabStatusBadge lifecycle={h.lab.lifecycle} />
                                </span>
                              ) : null}
                              {!h.labAssociate ? (
                                <Sub>No {labManagerRole} assigned to ship</Sub>
                              ) : null}
                            </div>
                            {waiting && h.lab.lifecycle === 'ACTIVE' && h.labAssociate ? (
                              <Link
                                href={`/cm/send?type=transfer&from=${h.lab.id}&${base}`}
                                className="inline-flex cursor-pointer items-center h-8 gap-1.5 rounded-full border border-line-strong bg-surface px-3 text-xs font-semibold whitespace-nowrap text-ink transition-colors duration-150 hover:border-ink/40 hover:bg-sky-soft"
                              >
                                <span>Transfer from here</span>
                                <ArrowRight aria-hidden size={12} strokeWidth={1.75} />
                              </Link>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <span className="text-xs text-ink-3">No other campus has it In lab.</span>
                    )}
                  </Td>
                </Tr>
              );
            })}
          </tbody>
        </Table>
      </section>

      {/* Decision panel or Decision + Movement record */}
      {waiting ? (
        <section aria-labelledby="decide-heading" className="min-w-0">
          <div className="dot-board rounded-[24px] border border-line p-5 lg:p-6">
            <div className="mb-5 w-fit max-w-full rounded-2xl bg-surface px-5 py-4 shadow-card">
              <h2
                id="decide-heading"
                className="text-xl font-semibold tracking-[-0.025em] text-ink"
              >
                Decide how to fulfil
              </h2>
              <p className="mt-1 text-sm text-ink-2">
                {option === 'CENTRAL_STORE'
                  ? 'The Central Store holds enough of every requested item. You can send from Central Store or choose a campus transfer instead.'
                  : 'The Central Store cannot cover every line. Send what Central Store holds, transfer from a supplying campus, or decline with a note.'}
              </p>
            </div>

            <div className="grid min-w-0 grid-cols-1 gap-5 md:grid-cols-2">
              <div
                className={cn(
                  'flex min-w-0 flex-col justify-between rounded-lg border p-6 shadow-card',
                  option === 'CENTRAL_STORE'
                    ? 'border-transparent bg-surface outline-2 outline-ink'
                    : 'border-line bg-surface',
                )}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex min-w-0 items-center gap-3 text-base font-semibold tracking-[-0.01em] text-ink">
                      <span
                        aria-hidden
                        className="grid size-11 shrink-0 place-items-center rounded-2xl bg-sky-soft text-ink"
                      >
                        <Package size={20} strokeWidth={1.75} />
                      </span>
                      <span>Central Store fulfilment</span>
                    </span>
                    {option === 'CENTRAL_STORE' ? (
                      <Badge tone="success" icon={Sparkles}>
                        Recommended
                      </Badge>
                    ) : null}
                  </div>
                  <p className="mt-4 text-sm text-ink-2">
                    {!anyCentral
                      ? 'Unavailable: the Central Store currently holds none of the requested items.'
                      : option === 'CENTRAL_STORE'
                        ? 'Dispatch directly from Central Store stock to the requesting campus.'
                        : 'Partial stock is held in the Central Store; you can still ship what is available.'}
                  </p>
                </div>
                <div className="mt-6">
                  <LinkButton
                    variant={option === 'CENTRAL_STORE' ? 'primary' : 'secondary'}
                    href={`/cm/send?source=central&${base}`}
                    aria-disabled={!anyCentral || undefined}
                    className={!anyCentral ? 'pointer-events-none opacity-50' : undefined}
                    tabIndex={!anyCentral ? -1 : undefined}
                  >
                    Send from Central Store
                  </LinkButton>
                </div>
              </div>

              <div
                className={cn(
                  'flex min-w-0 flex-col justify-between rounded-lg border p-6 shadow-card',
                  option !== 'CENTRAL_STORE'
                    ? 'border-transparent bg-surface outline-2 outline-ink'
                    : 'border-line bg-surface',
                )}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex min-w-0 items-center gap-3 text-base font-semibold tracking-[-0.01em] text-ink">
                      <span
                        aria-hidden
                        className="grid size-11 shrink-0 place-items-center rounded-2xl bg-lilac text-ink"
                      >
                        <ArrowLeftRight size={20} strokeWidth={1.75} />
                      </span>
                      <span>Campus-to-campus transfer</span>
                    </span>
                    {option !== 'CENTRAL_STORE' ? (
                      <Badge tone="warning" icon={Sparkles}>
                        Recommended
                      </Badge>
                    ) : null}
                  </div>
                  <p className="mt-4 text-sm text-ink-2">
                    Select a supplying campus in Send to lab (or pick a campus directly from the
                    table above).
                  </p>
                </div>
                <div className="mt-6">
                  <LinkButton
                    variant={option === 'CENTRAL_STORE' ? 'secondary' : 'primary'}
                    href={`/cm/send?type=transfer&${base}`}
                  >
                    Transfer from a campus
                  </LinkButton>
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface px-6 py-4 shadow-card">
              <p className="text-sm text-ink-2">
                Cannot fulfil this request right now? Decline it with an explanation for{' '}
                {request.requestedBy.name}.
              </p>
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
          </div>
        </section>
      ) : (
        <section aria-labelledby="decision-heading" className="min-w-0">
          <Card className="p-6">
            <h2
              id="decision-heading"
              className="text-xl font-semibold tracking-[-0.025em] text-ink"
            >
              Decision
            </h2>
            <ChangeSummary
              rows={[
                [
                  'Decision',
                  request.state === 'DECLINED' ? (
                    <span key="d" className="break-words">
                      <Badge tone="neutral" icon={Ban} className="mr-1.5">
                        Declined
                      </Badge>
                      “{request.decisionNote ?? ''}”
                    </span>
                  ) : movement ? (
                    movement.kind === 'CENTRAL_TO_LAB' ? (
                      'Sent from the Central Store'
                    ) : (
                      `Transfer from ${movement.fromLab?.name ?? 'a campus'}`
                    )
                  ) : (
                    'Went ahead'
                  ),
                ],
                [
                  'Decided',
                  <span key="dt" className="tabular">
                    {request.decidedAt ? `${formatDateTime(request.decidedAt)} IST` : '—'}
                    {request.decidedBy ? ` by ${request.decidedBy.name}` : ''}
                  </span>,
                ],
              ]}
            />

            {movement ? (
              <div className="mt-5 rounded-2xl bg-[#f4f5f1] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <MovementTypeBadge kind={movement.kind} />
                    <MovementRoute m={movement} />
                  </div>
                  {movement.state !== 'COMPLETED' ? (
                    <Link
                      href="/cm/requests?tab=movements"
                      className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
                    >
                      <span>View all movements in progress</span>
                      <ArrowRight aria-hidden size={12} strokeWidth={1.75} />
                    </Link>
                  ) : null}
                </div>

                <div className="mt-4 grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2">
                  <div className="min-w-0 rounded-2xl bg-surface p-4">
                    <p className="mb-2 text-xs font-medium text-ink-2">Transit status</p>
                    <MovementProgress m={movement} />
                  </div>
                  <div className="min-w-0 rounded-2xl bg-surface p-4">
                    <p className="mb-2 text-xs font-medium text-ink-2">Responsible</p>
                    <MovementResponsible m={movement} />
                  </div>
                </div>

                {movement.note ? (
                  <div className="mt-3 rounded-2xl bg-surface px-4 py-3 text-sm break-words text-ink-2">
                    <span className="font-semibold text-ink">Movement note:</span> {movement.note}
                  </div>
                ) : null}

                {movement.state !== 'COMPLETED' ? (
                  <p className="mt-3 flex items-start gap-2 text-xs text-ink-2">
                    <Info
                      aria-hidden
                      size={14}
                      strokeWidth={1.75}
                      className="mt-0.5 shrink-0 text-accent"
                    />
                    <span>
                      The request is decided. The movement completes when the receiving{' '}
                      {labManagerRole} accepts or flags every item.
                    </span>
                  </p>
                ) : null}
              </div>
            ) : null}
          </Card>
        </section>
      )}
    </div>
  );
}
