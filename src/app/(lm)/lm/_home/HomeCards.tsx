import Link from 'next/link';
import type { ReactNode } from 'react';
import type { LmHomeSummary } from '@/data-access/lm/home-views';
import { Badge, type Tone } from '@/components/ui/Badge';
import { buttonClass } from '@/components/ui/Button';
import { formatCount, formatDate, istDay, plural } from '@/client/format';

/** A pending-work panel: title, count, a few rows, and ONE action link to the page where the work is done. */
function Panel({
  id,
  title,
  count,
  tone,
  action,
  empty,
  rows,
  moreNote,
}: {
  id: string;
  title: string;
  count: number;
  tone: Tone;
  action: { href: string; label: string };
  empty: string;
  rows: ReactNode[];
  moreNote?: string;
}) {
  return (
    <section
      aria-labelledby={id}
      className="flex min-w-0 flex-col rounded-md border border-line bg-surface"
    >
      <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5">
        <h2 id={id} className="flex items-center gap-2 text-base font-semibold">
          {title}
          <Badge tone={count > 0 ? tone : 'neutral'}>{formatCount(count)}</Badge>
        </h2>
        <Link href={action.href} className={buttonClass('secondary', 'sm')}>
          {action.label}
        </Link>
      </header>
      {rows.length ? (
        <>
          <ul>
            {rows.map((row, i) => (
              <li
                key={i}
                className="min-w-0 border-b border-line px-4 py-2.5 text-sm last:border-b-0"
              >
                {row}
              </li>
            ))}
          </ul>
          {moreNote ? <p className="px-4 pb-3 text-xs text-ink-3">{moreNote}</p> : null}
        </>
      ) : (
        <p className="px-4 py-5 text-sm text-ink-2">{empty}</p>
      )}
    </section>
  );
}

const more = (total: number, shown: number) =>
  total > shown
    ? `Showing ${shown} of ${formatCount(total)}. Open the page to see all.`
    : undefined;

const day = (iso: string | null) => (iso ? formatDate(istDay(iso)) : '');

function Row({ title, detail, meta }: { title: string; detail: string; meta?: string }) {
  return (
    <>
      <p className="truncate font-medium">{title}</p>
      <p className="truncate text-ink-2" title={detail}>
        {detail}
      </p>
      {meta ? <p className="mt-0.5 text-xs text-ink-3">{meta}</p> : null}
    </>
  );
}

export function HandoverCard({ data }: { data: LmHomeSummary['handover'] }) {
  return (
    <Panel
      id="home-handover"
      title="Pending hand-overs"
      count={data.total}
      tone="warning"
      action={{ href: '/lm/handover', label: 'Hand over' }}
      empty="Nothing to hand over right now."
      moreNote={more(data.total, data.rows.length)}
      rows={data.rows.map((r) => (
        <Row
          key={r.requestId}
          title={r.studentName}
          detail={`${r.itemName} × ${r.quantity}`}
          meta={
            r.approvedAt
              ? `Approved ${day(r.approvedAt)}${r.approvedByName ? ` by ${r.approvedByName}` : ''}`
              : undefined
          }
        />
      ))}
    />
  );
}

export function IncomingCard({ data }: { data: LmHomeSummary['incoming'] }) {
  return (
    <Panel
      id="home-incoming"
      title="Incoming equipment"
      count={data.total}
      tone="info"
      action={{ href: '/lm/incoming', label: 'Receive equipment' }}
      empty="Nothing is on its way to your lab."
      moreNote={more(data.total, data.rows.length)}
      rows={data.rows.map((r) => (
        <Row
          key={r.shipmentId}
          title={`From ${r.from}`}
          detail={`${plural(r.units, 'unit')} · ${r.itemsSummary}`}
          meta={r.shippedAt ? `Shipped ${day(r.shippedAt)}` : undefined}
        />
      ))}
    />
  );
}

export function RequestsCard({ data }: { data: LmHomeSummary['requests'] }) {
  return (
    <Panel
      id="home-requests"
      title="Requests from the Central Manager"
      count={data.total}
      tone="warning"
      action={{ href: '/lm/requests', label: 'Open requests' }}
      empty="No requests are waiting for you."
      moreNote={more(data.total, data.rows.length)}
      rows={data.rows.map((r) => (
        <Row
          key={r.requestId}
          title={r.reason}
          detail={`${plural(r.units, 'unit')} · ${r.itemsSummary}`}
          meta={`Asked by ${r.requestedByName} on ${day(r.createdAt)}`}
        />
      ))}
    />
  );
}

export function ToShipCard({ data }: { data: LmHomeSummary['toShip'] }) {
  return (
    <Panel
      id="home-to-ship"
      title="Transfers to ship"
      count={data.total}
      tone="info"
      action={{ href: '/lm/to-ship', label: 'Ship equipment' }}
      empty="Nothing is waiting to be shipped."
      moreNote={more(data.total, data.rows.length)}
      rows={data.rows.map((r) => (
        <Row
          key={r.shipmentId}
          title={`To ${r.to}`}
          detail={`${plural(r.units, 'unit')} · ${r.itemsSummary}`}
          meta={`Prepared ${day(r.createdAt)}`}
        />
      ))}
    />
  );
}

export function ReturnsCard({ data }: { data: LmHomeSummary['returns'] }) {
  return (
    <Panel
      id="home-returns"
      title="Student returns"
      count={data.total}
      tone="info"
      action={{ href: '/lm/returns', label: 'Accept returns' }}
      empty="No student is waiting to return equipment."
      moreNote={more(data.total, data.rows.length)}
      rows={data.rows.map((r) => (
        <Row key={r.allocationId} title={r.studentName} detail={`${r.itemName} × ${r.quantity}`} />
      ))}
    />
  );
}

export function DayEndCard({ data }: { data: LmHomeSummary['dayEnd'] }) {
  const noChecklist = data.total === 0;
  return (
    <section
      aria-labelledby="home-day-end"
      className="flex min-w-0 flex-col rounded-md border border-line bg-surface"
    >
      <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5">
        <h2 id="home-day-end" className="flex items-center gap-2 text-base font-semibold">
          Day-end checklist
          <Badge tone={data.closed ? 'success' : 'neutral'}>
            {data.closed ? 'Day closed' : 'Not closed'}
          </Badge>
        </h2>
        <Link href="/lm/day-end" className={buttonClass('secondary', 'sm')}>
          {data.closed ? 'View day-end' : 'Close the day'}
        </Link>
      </header>
      <p className="px-4 py-4 text-sm text-ink-2">
        {noChecklist
          ? 'There is no checklist yet. Ask the Central Manager to set one up.'
          : data.closed
            ? `${data.done} of ${data.total} checks done. Today is closed.`
            : `${data.done} of ${data.total} checks done today. Today is not closed yet.`}
      </p>
    </section>
  );
}
