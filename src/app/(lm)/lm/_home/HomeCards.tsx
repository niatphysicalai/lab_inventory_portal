import {
  ArrowLeftRight,
  CalendarCheck,
  HandHelping,
  Inbox,
  Send,
  Undo2,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { LmHomeSummary } from '@/data-access/lm/home-views';
import { Badge, type Tone } from '@/components/ui/Badge';
import { CARD, IconTile } from '@/components/lm/parts';
import { buttonClass } from '@/components/ui/Button';
import { cn } from '@/components/ui/cn';
import { formatCount, formatDate, istDay, plural } from '@/client/format';

/** Headings wrap instead of cutting: the title is what tells the cards apart. */
const HEADING =
  'min-w-0 text-lg font-semibold tracking-[-0.02em] text-ink [&>span]:ml-2 [&>span]:align-[2px]';

/** A pending-work panel: title, count, a few rows, and ONE action link to the page where the work is done. */
function Panel({
  id,
  title,
  icon: Icon,
  iconClassName,
  count,
  tone,
  action,
  empty,
  rows,
  moreNote,
}: {
  id: string;
  title: string;
  icon: LucideIcon;
  /** Signature fill of the icon tile. */
  iconClassName: string;
  count: number;
  tone: Tone;
  action: { href: string; label: string };
  empty: string;
  rows: ReactNode[];
  moreNote?: string;
}) {
  return (
    <section aria-labelledby={id} className={cn(CARD, 'flex flex-col overflow-hidden')}>
      <header className="flex min-w-0 items-center justify-between gap-3 px-5 pt-5 pb-4">
        <div className="flex min-w-0 items-center gap-3">
          <IconTile className={iconClassName}>
            <Icon strokeWidth={1.75} />
          </IconTile>
          <h2 id={id} className={HEADING}>
            {title}
            <Badge tone={count > 0 ? tone : 'neutral'} className="tabular shrink-0">
              {formatCount(count)}
            </Badge>
          </h2>
        </div>
        <Link
          href={action.href}
          className={buttonClass(count > 0 ? 'primary' : 'secondary', 'sm', 'shrink-0')}
        >
          {action.label}
        </Link>
      </header>
      {rows.length ? (
        <>
          <ul className="space-y-2.5 px-5 pb-5">
            {rows.map((row, i) => (
              <li key={i} className="min-w-0 rounded-2xl bg-[#f4f5f1] px-4 py-3.5 text-sm">
                {row}
              </li>
            ))}
          </ul>
          {moreNote ? <p className="-mt-1.5 px-5 pb-4 text-xs text-ink-3">{moreNote}</p> : null}
        </>
      ) : (
        <p className="mx-5 mb-5 rounded-2xl bg-[#f4f5f1] px-4 py-4 text-sm text-ink-2">{empty}</p>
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
      <p className="truncate text-base font-semibold tracking-[-0.01em] text-ink">{title}</p>
      <p className="mt-0.5 truncate font-medium text-ink-2" title={detail}>
        {detail}
      </p>
      {meta ? <p className="tabular mt-1 text-xs text-ink-3">{meta}</p> : null}
    </>
  );
}

export function HandoverCard({ data }: { data: LmHomeSummary['handover'] }) {
  return (
    <Panel
      id="home-handover"
      title="Pending hand-overs"
      icon={HandHelping}
      iconClassName="bg-apricot"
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
      icon={Inbox}
      iconClassName="bg-sky"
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
      icon={ArrowLeftRight}
      iconClassName="bg-lilac"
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
      icon={Send}
      iconClassName="bg-sky-soft"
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
      icon={Undo2}
      iconClassName="bg-coral"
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
    <section aria-labelledby="home-day-end" className={cn(CARD, 'flex flex-col overflow-hidden')}>
      <header className="flex min-w-0 items-center justify-between gap-3 px-5 pt-5 pb-4">
        <div className="flex min-w-0 items-center gap-3">
          <IconTile className="bg-sage">
            <CalendarCheck strokeWidth={1.75} />
          </IconTile>
          <h2 id="home-day-end" className={HEADING}>
            Day-end checklist · Optional
            <Badge tone={data.closed ? 'success' : 'neutral'}>
              {data.closed ? 'Day closed' : 'Optional'}
            </Badge>
          </h2>
        </div>
        <Link href="/lm/day-end" className={buttonClass('secondary', 'sm', 'shrink-0')}>
          {data.closed ? 'View day-end' : 'Close the day'}
        </Link>
      </header>
      <p
        className={cn(
          'tabular mx-5 mb-5 rounded-2xl px-4 py-4 text-sm',
          data.closed ? 'bg-sage/35 text-ink' : 'bg-[#f4f5f1] text-ink-2',
        )}
      >
        {noChecklist
          ? 'There is no checklist yet. Ask the Central Manager to set one up.'
          : data.closed
            ? `${data.done} of ${data.total} checks done. Today is closed.`
            : `${data.done} of ${data.total} checks done today. `}
      </p>
    </section>
  );
}
