import Link from 'next/link';
import type { DashboardActivityEntry, DashboardYesterday } from '@/data-access/views-home';
import { formatCount, formatDate, formatDateTime } from '@/client/format';
import { Card, CardEmpty } from './Card';

function Entry({ e, withTime }: { e: DashboardActivityEntry; withTime?: boolean }) {
  const body = (
    <>
      <span>{e.text}</span>
      <span className="block text-xs text-ink-3">
        {e.byYou ? 'You' : e.actorName}
        {withTime ? ` · ${formatDateTime(e.at)}` : ''}
      </span>
    </>
  );
  return (
    <li className="border-b border-line last:border-b-0">
      {e.href ? (
        <Link href={e.href} className="block px-4 py-2 text-sm hover:bg-canvas">
          {body}
        </Link>
      ) : (
        <div className="px-4 py-2 text-sm">{body}</div>
      )}
    </li>
  );
}

export function YesterdayCard({
  data,
  className,
}: {
  data: DashboardYesterday;
  className?: string;
}) {
  const c = data.counts;
  const stats: [string, number][] = [
    ['Sent to campuses', c.sentToCampuses],
    ['Received back', c.receivedBack],
    ['Transfers started', c.transfersInitiated],
    ['Items accepted', c.itemsAccepted],
    ['Items flagged', c.itemsFlagged],
    ['Corrections', c.corrections],
  ];
  return (
    <Card id="home-yesterday" title="Yesterday" className={className}>
      <p className="px-4 pt-2 text-xs text-ink-3">{formatDate(data.day)} (IST)</p>
      {data.isEmpty ? (
        <CardEmpty>Nothing happened yesterday.</CardEmpty>
      ) : (
        <>
          <dl className="grid grid-cols-3 gap-x-4 gap-y-2 px-4 py-3">
            {stats.map(([label, n]) => (
              <div key={label}>
                <dt className="text-xs text-ink-3">{label}</dt>
                <dd className="tabular text-lg font-semibold">{formatCount(n)}</dd>
              </div>
            ))}
          </dl>
          <ul className="border-t border-line">
            {data.entries.map((e) => (
              <Entry key={e.id} e={e} />
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

export function RecentActivityCard({
  entries,
  className,
}: {
  entries: DashboardActivityEntry[];
  className?: string;
}) {
  return (
    <Card id="home-recent" title="Recent activity" className={className}>
      {entries.length ? (
        <ul>
          {entries.map((e) => (
            <Entry key={e.id} e={e} withTime />
          ))}
        </ul>
      ) : (
        <CardEmpty>No activity yet.</CardEmpty>
      )}
    </Card>
  );
}
