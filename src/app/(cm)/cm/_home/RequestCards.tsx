import Link from 'next/link';
import type {
  DashboardRequestLine,
  DashboardStockRequest,
  DashboardTransferRequest,
} from '@/data-access/views-home';
import { Badge } from '@/components/ui/Badge';
import { buttonClass } from '@/components/ui/Button';
import { formatCount } from '@/client/format';
import { Card, CardEmpty, ageLabel } from './Card';

function Lines({ lines, showStock }: { lines: DashboardRequestLine[]; showStock?: boolean }) {
  return (
    <ul className="text-sm">
      {lines.map((l, i) => (
        <li key={i}>
          <span className="tabular font-medium">{formatCount(l.quantity)} ×</span> {l.description}
          {showStock && l.centralAvailable !== null ? (
            <span className="text-ink-3">
              {' '}
              ({formatCount(l.centralAvailable)} in Central Store)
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
    <p title={text} className="line-clamp-2 text-sm text-ink-2">
      {text}
    </p>
  );
}

const ROW = 'grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_auto] items-start gap-4 px-4 py-3';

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
      count={total}
      tone="warning"
      action={{ href: '/cm/requests?tab=waiting&source=transfer', label: 'View all requests' }}
      className={className}
    >
      {items.length ? (
        <ul>
          {items.map((r) => (
            <li key={r.id} className={`${ROW} border-b border-line last:border-b-0`}>
              <div className="min-w-0">
                <p className="font-medium">{r.lab.name}</p>
                <Lines lines={r.lines} />
                <p className="mt-1 text-xs text-ink-3">Requested by {r.requestedBy}</p>
              </div>
              <div className="min-w-0">
                <Reason text={r.reason} />
                <p className="mt-1 text-xs text-ink-3">Supplying campus: not chosen yet</p>
              </div>
              <div className="flex flex-col items-end gap-2">
                <span className="flex items-center gap-2 text-xs text-ink-3">
                  <Badge tone="warning">Waiting</Badge>
                  {ageLabel(r.ageDays)}
                </span>
                <Link
                  href={`/cm/requests/${r.id}`}
                  className={buttonClass('primary', 'sm')}
                  aria-label={`Review request from ${r.lab.name}`}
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
        <p className="border-t border-line px-4 py-2 text-xs text-ink-3">
          Showing the oldest {items.length} of {total}.
        </p>
      ) : null}
    </Card>
  );
}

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
      count={total}
      tone="info"
      action={{ href: '/cm/requests?tab=waiting&source=central', label: 'View all requests' }}
      className={className}
    >
      {items.length ? (
        <ul>
          {items.map((r) => (
            <li key={r.id} className={`${ROW} border-b border-line last:border-b-0`}>
              <div className="min-w-0">
                <p className="font-medium">{r.lab.name}</p>
                <Lines lines={r.lines} showStock />
                <p className="mt-1 text-xs text-ink-3">Requested by {r.requestedBy}</p>
              </div>
              <Reason text={r.reason} />
              <div className="flex flex-col items-end gap-2">
                <span className="text-xs text-ink-3">{ageLabel(r.ageDays)}</span>
                <Link
                  href={`/cm/send?source=central&to=${r.lab.id}&request=${r.id}`}
                  className={buttonClass('primary', 'sm')}
                  aria-label={`Send items to ${r.lab.name}`}
                >
                  Send from Central Store
                </Link>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <CardEmpty>No requests are waiting for Central Store stock.</CardEmpty>
      )}
      {total > items.length ? (
        <p className="border-t border-line px-4 py-2 text-xs text-ink-3">
          Showing the oldest {items.length} of {total}.
        </p>
      ) : null}
    </Card>
  );
}
