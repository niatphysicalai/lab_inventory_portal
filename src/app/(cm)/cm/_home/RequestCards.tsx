import { ArrowLeftRight, Boxes, Clock, Send } from 'lucide-react';
import Link from 'next/link';
import type {
  DashboardCampusRequest,
  DashboardRequestLine,
  DashboardStockRequest,
  DashboardTransferRequest,
} from '@/data-access/views-home';
import { Badge } from '@/components/ui/Badge';
import { buttonClass } from '@/components/ui/Button';
import { cn } from '@/components/ui/cn';
import { formatCount } from '@/client/format';
import { Card, CardEmpty, ageLabel } from './Card';

function Lines({
  lines,
  showStock,
}: {
  lines: (Pick<DashboardRequestLine, 'description' | 'quantity'> & {
    centralAvailable?: number | null;
  })[];
  showStock?: boolean;
}) {
  return (
    <ul className="mt-2.5 space-y-1.5 text-sm text-ink">
      {lines.map((l, i) => (
        <li
          key={i}
          className={cn(
            'flex min-w-0 items-baseline gap-x-1.5 gap-y-0.5',
            showStock && 'flex-wrap',
          )}
        >
          <span className="tabular shrink-0 font-semibold text-brand-navy">
            {formatCount(l.quantity)} ×
          </span>
          <span className="min-w-0 break-words font-medium text-ink">{l.description}</span>
          {showStock && l.centralAvailable !== undefined && l.centralAvailable !== null ? (
            <span className="tabular inline-flex shrink-0 items-center rounded-full bg-surface px-2.5 py-0.5 text-xs font-medium text-ink-2">
              {formatCount(l.centralAvailable)} in Central Store
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/** Reason is cut to two lines on screen; the full text stays in the page and in the hover title. */
function Reason({ text }: { text: string }) {
  return (
    <p title={text} className="mt-2.5 line-clamp-2 text-sm text-ink-2">
      {text}
    </p>
  );
}

const ROW =
  'grid grid-cols-[minmax(0,1fr)_auto] grid-rows-[auto_1fr] items-start gap-x-4 gap-y-3 rounded-2xl bg-[#f4f5f1] p-4 transition-colors duration-150 hover:bg-subtle';

/** Waiting requests the Central Store can cover in full. Same records as the Requests page. */
export function StockRequestsCard({
  total,
  items,
  className,
}: {
  total: number;
  items: DashboardStockRequest[];
  className?: string;
}) {
  return (
    <Card
      id="home-stock-requests"
      title="Stock requests"
      icon={Boxes}
      count={total}
      tone="info"
      iconClassName="bg-sky"
      action={{ href: '/cm/requests?tab=waiting&source=central', label: 'View all' }}
      className={className}
    >
      {items.length ? (
        <ul className="space-y-3">
          {items.map((r) => (
            <li key={r.id} className={ROW}>
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <p className="text-base font-semibold tracking-[-0.01em] text-ink">
                    {r.lab.name}
                  </p>
                  <span className="text-xs text-ink-3">Requested by {r.requestedBy}</span>
                </div>
                <Lines lines={r.lines} showStock />
                <Reason text={r.reason} />
              </div>
              <div className="contents">
                <span className="tabular inline-flex h-6 items-center gap-1 justify-self-end text-xs text-ink-3">
                  <Clock aria-hidden="true" size={12} strokeWidth={1.75} />
                  {ageLabel(r.ageDays)}
                </span>
                <div className="col-span-2 flex flex-wrap items-center justify-end gap-2">
                  <Link
                    href={`/cm/requests/${r.id}`}
                    className={buttonClass('ghost', 'sm')}
                    aria-label={`Review stock request from ${r.lab.name}`}
                  >
                    Review
                  </Link>
                  <Link
                    href={`/cm/send?source=central&to=${r.lab.id}&request=${r.id}`}
                    className={buttonClass('primary', 'sm')}
                    aria-label={`Send items from Central Store to ${r.lab.name}`}
                  >
                    Send from Central Store
                  </Link>
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <CardEmpty>No requests are waiting for Central Store stock.</CardEmpty>
      )}
      {total > items.length ? (
        <p className="tabular px-1 text-xs text-ink-3">
          Showing the oldest {formatCount(items.length)} of {formatCount(total)}.
        </p>
      ) : null}
    </Card>
  );
}

/** Waiting requests that need a supplying campus. The supplying campus is chosen at Review, never guessed. */
export function TransferRequestsCard({
  total,
  items,
  className,
}: {
  total: number;
  items: DashboardTransferRequest[];
  className?: string;
}) {
  return (
    <Card
      id="home-transfer-requests"
      title="Transfer requests"
      icon={ArrowLeftRight}
      count={total}
      tone="warning"
      iconClassName="bg-apricot"
      action={{ href: '/cm/requests?tab=waiting&source=transfer', label: 'View all' }}
      className={className}
    >
      {items.length ? (
        <ul className="space-y-3">
          {items.map((r) => (
            <li key={r.id} className={ROW}>
              <div className="row-span-2 min-w-0">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <p className="text-base font-semibold tracking-[-0.01em] text-ink">
                    {r.lab.name}
                  </p>
                  <span className="text-xs text-ink-3">Requested by {r.requestedBy}</span>
                </div>
                <Lines lines={r.lines} />
                <Reason text={r.reason} />
                <p className="mt-2.5 text-xs text-ink-3">
                  Supplying campus: <span className="font-medium text-ink-2">Not chosen yet</span>
                </p>
              </div>
              <div className="contents">
                <div className="flex items-center gap-2 justify-self-end">
                  <Badge tone="warning" icon={Clock}>
                    Waiting
                  </Badge>
                  <span className="tabular inline-flex h-6 items-center gap-1 justify-self-end text-xs text-ink-3">
                    <Clock aria-hidden="true" size={12} strokeWidth={1.75} />
                    {ageLabel(r.ageDays)}
                  </span>
                </div>
                <Link
                  href={`/cm/requests/${r.id}`}
                  className={buttonClass('primary', 'sm', 'self-end justify-self-end')}
                  aria-label={`Review transfer request from ${r.lab.name}`}
                >
                  Review
                </Link>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <CardEmpty>No transfer requests are waiting.</CardEmpty>
      )}
      {total > items.length ? (
        <p className="tabular px-1 text-xs text-ink-3">
          Showing the oldest {formatCount(items.length)} of {formatCount(total)}.
        </p>
      ) : null}
    </Card>
  );
}

/** The Central Manager's own outstanding requests to campus Lab Managers (D-030 §3). */
export function CampusRequestsCard({
  total,
  items,
  className,
}: {
  total: number;
  items: DashboardCampusRequest[];
  className?: string;
}) {
  return (
    <Card
      id="home-campus-requests"
      title="My inventory requests"
      icon={Send}
      count={total}
      tone="info"
      iconClassName="bg-lilac"
      action={{ href: '/cm/requests?tab=campus', label: 'View all' }}
      className={className}
    >
      {items.length ? (
        <ul className="space-y-3">
          {items.map((r) => (
            <li key={r.id} className={ROW}>
              <div className="row-span-2 min-w-0">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <p className="text-base font-semibold tracking-[-0.01em] text-ink">
                    {r.lab.name}
                  </p>
                  <span className="text-xs text-ink-3">
                    {r.responsible ? `Lab Manager: ${r.responsible}` : 'No Lab Manager assigned'}
                  </span>
                </div>
                <Lines lines={r.lines} />
                <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-ink-2">
                  <span>{r.progress}</span>
                  {r.partlySent ? (
                    <Badge tone="warning" icon={Send}>
                      Partly sent
                    </Badge>
                  ) : null}
                </div>
              </div>
              <div className="contents">
                <span className="tabular inline-flex h-6 items-center gap-1 justify-self-end text-xs text-ink-3">
                  <Clock aria-hidden="true" size={12} strokeWidth={1.75} />
                  {ageLabel(r.ageDays)}
                </span>
                <Link
                  href={`/cm/requests/campus/${r.id}`}
                  className={buttonClass('secondary', 'sm', 'self-end justify-self-end')}
                  aria-label={`Inspect request to ${r.lab.name}`}
                >
                  Inspect
                </Link>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#f4f5f1] p-4">
          <p className="text-sm text-ink-2">No open requests to campuses.</p>
          <Link href="/cm/requests/campus/new" className={buttonClass('secondary', 'sm')}>
            Ask a campus
          </Link>
        </div>
      )}
      {total > items.length ? (
        <p className="tabular px-1 text-xs text-ink-3">
          Showing the oldest {formatCount(items.length)} of {formatCount(total)}.
        </p>
      ) : null}
    </Card>
  );
}
