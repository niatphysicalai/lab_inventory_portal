import Link from 'next/link';
import type {
  DashboardCampusRequest,
  DashboardStockRequest,
  DashboardTransferRequest,
} from '@/data-access/views-home';
import { Badge } from '@/components/ui/Badge';
import { buttonClass } from '@/components/ui/Button';
import { formatCount } from '@/client/format';
import { Card, CardEmpty, ageLabel } from './Card';

function Lines({ lines }: { lines: { description: string; quantity: number }[] }) {
  return (
    <ul className="text-sm">
      {lines.map((l, i) => (
        <li key={i}>
          <span className="tabular font-medium">{formatCount(l.quantity)} ×</span> {l.description}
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

function More({ total, shown }: { total: number; shown: number }) {
  return total > shown ? (
    <p className="border-t border-line px-4 py-2 text-xs text-ink-3">
      Showing the oldest {shown} of {total}.
    </p>
  ) : null;
}

const ROW =
  'grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto] items-start gap-6 border-b border-line px-4 py-3.5 last:border-b-0';

function ReviewCell({ id, lab, age }: { id: string; lab: string; age: number }) {
  return (
    <div className="flex flex-col items-end gap-2">
      <span className="text-xs text-ink-3">{ageLabel(age)}</span>
      <Link
        href={`/cm/requests/${id}`}
        className={buttonClass('primary', 'sm')}
        aria-label={`Review request from ${lab}`}
      >
        Review
      </Link>
    </div>
  );
}

/** Waiting requests the Central Store can cover in full. Same records as the Requests page. */
export function StockRequestsCard({
  total,
  items,
}: {
  total: number;
  items: DashboardStockRequest[];
}) {
  return (
    <Card
      id="home-stock-requests"
      title="Stock requests"
      count={total}
      tone="info"
      action={{ href: '/cm/requests?tab=waiting&source=central', label: 'View all' }}
    >
      {items.length ? (
        <ul>
          {items.map((r) => (
            <li key={r.id} className={ROW}>
              <div className="min-w-0">
                <p className="font-medium">{r.lab.name}</p>
                <Lines lines={r.lines} />
                <p className="mt-1 text-xs text-ink-3">Requested by {r.requestedBy}</p>
              </div>
              <Reason text={r.reason} />
              <ReviewCell id={r.id} lab={r.lab.name} age={r.ageDays} />
            </li>
          ))}
        </ul>
      ) : (
        <CardEmpty>No requests are waiting for Central Store stock.</CardEmpty>
      )}
      <More total={total} shown={items.length} />
    </Card>
  );
}

/** Waiting requests that need another campus. The supplying campus is chosen at Review, never guessed. */
export function TransferRequestsCard({
  total,
  items,
}: {
  total: number;
  items: DashboardTransferRequest[];
}) {
  return (
    <Card
      id="home-transfer-requests"
      title="Transfer requests"
      count={total}
      tone="warning"
      action={{ href: '/cm/requests?tab=waiting&source=transfer', label: 'View all' }}
    >
      {items.length ? (
        <ul>
          {items.map((r) => (
            <li key={r.id} className={ROW}>
              <div className="min-w-0">
                <p className="font-medium">{r.lab.name}</p>
                <Lines lines={r.lines} />
                <p className="mt-1 text-xs text-ink-3">
                  Requested by {r.requestedBy} · Supplying campus: not chosen yet
                </p>
              </div>
              <Reason text={r.reason} />
              <ReviewCell id={r.id} lab={r.lab.name} age={r.ageDays} />
            </li>
          ))}
        </ul>
      ) : (
        <CardEmpty>No transfer requests are waiting.</CardEmpty>
      )}
      <More total={total} shown={items.length} />
    </Card>
  );
}

/** The Central Manager's own outstanding requests to campuses (D-030 §3). */
export function CampusRequestsCard({
  total,
  items,
}: {
  total: number;
  items: DashboardCampusRequest[];
}) {
  return (
    <Card
      id="home-campus-requests"
      title="Requests to campuses"
      count={total}
      tone="info"
      action={{ href: '/cm/requests?tab=campus', label: 'View all' }}
    >
      {items.length ? (
        <ul>
          {items.map((r) => (
            <li key={r.id} className={ROW}>
              <div className="min-w-0">
                <p className="font-medium">{r.lab.name}</p>
                <Lines lines={r.lines} />
                <p className="mt-1 text-xs text-ink-3">
                  {r.responsible ? `Lab Manager: ${r.responsible}` : 'No Lab Manager assigned'}
                </p>
              </div>
              <div className="min-w-0 text-sm">
                <p className="text-ink-2">{r.progress}</p>
                {r.partlySent ? (
                  <Badge tone="warning" className="mt-1">
                    Partly sent
                  </Badge>
                ) : null}
              </div>
              <div className="flex flex-col items-end gap-2">
                <span className="text-xs text-ink-3">{ageLabel(r.ageDays)}</span>
                <Link
                  href={`/cm/requests/campus/${r.id}`}
                  className={buttonClass('secondary', 'sm')}
                  aria-label={`Inspect request to ${r.lab.name}`}
                >
                  Inspect
                </Link>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <CardEmpty>You have no open requests to campuses.</CardEmpty>
      )}
      <More total={total} shown={items.length} />
    </Card>
  );
}
