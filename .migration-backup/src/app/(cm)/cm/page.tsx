import { ChevronRight } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getDataSource } from '@/data-access/server';
import { formatCount, formatDate, formatDateTime } from '@/client/format';
import { PENDING_WORK_LABEL } from '@/components/copy/labels';
import { GlobalSearch } from '@/components/layout/GlobalSearch';
import { PageHeader } from '@/components/ui/PageHeader';
import { cn } from '@/components/ui/cn';

export const metadata: Metadata = { title: 'Home' };

/** S-01 Home: only the work waiting for the Central Manager (FR-19). No charts or totals. */
export default async function HomePage() {
  const data = getDataSource();
  const home = await data.getHome();
  return (
    <>
      <PageHeader title="Home" description={`${formatDate(data.today())} · times in IST`} />
      <section aria-labelledby="waiting">
        <h2 id="waiting" className="sr-only">
          Waiting for you
        </h2>
        <ul className="overflow-hidden rounded-md border border-line bg-surface">
          {home.pending.map((line) => (
            <li key={line.kind} className="border-b border-line last:border-b-0">
              <Link
                href={line.href}
                className={cn(
                  'grid grid-cols-[56px_1fr_16px] items-center gap-3 px-4 py-3 hover:bg-canvas',
                  line.count === 0 && 'text-ink-3',
                )}
              >
                <span
                  className={cn(
                    'tabular text-right text-xl',
                    line.count ? 'font-semibold' : 'font-medium',
                  )}
                >
                  {formatCount(line.count)}
                </span>
                <span>
                  <span className="block font-medium">{PENDING_WORK_LABEL[line.kind]}</span>
                  <span className="block text-sm text-ink-2">{line.detail}</span>
                </span>
                <ChevronRight aria-hidden size={16} strokeWidth={1.5} className="text-ink-3" />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <div className="mt-6 grid grid-cols-[3fr_2fr] gap-6">
        <section aria-labelledby="alerts">
          <h2 id="alerts" className="mb-2 text-lg font-semibold">
            Alerts
          </h2>
          {home.alerts.length ? (
            <ul className="overflow-hidden rounded-md border border-line bg-surface">
              {home.alerts.map((a) => (
                <li key={a.id} className="border-b border-line last:border-b-0">
                  <Link
                    href={a.href}
                    className="grid grid-cols-[1fr_auto] gap-3 px-4 py-2.5 text-sm hover:bg-canvas"
                  >
                    <span>
                      {a.labName ? <span className="font-medium">{a.labName} · </span> : null}
                      {a.message}
                    </span>
                    <span className="text-xs whitespace-nowrap text-ink-3">
                      {formatDateTime(a.createdAt)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-md border border-line bg-surface px-4 py-3 text-sm text-ink-2">
              No alerts.
            </p>
          )}
          <p className="mt-2 text-xs text-ink-3">
            Showing the latest 10 alerts. How alerts are marked as read is awaiting a product
            decision.
          </p>
        </section>
        <section aria-labelledby="find">
          <h2 id="find" className="mb-2 text-lg font-semibold">
            Find an item
          </h2>
          <div className="rounded-md border border-line bg-surface p-4">
            <GlobalSearch
              id="home-search"
              placeholder="Item name or serial number"
              shortcut={false}
              className="w-full"
            />
            <p className="mt-2 text-sm text-ink-3">
              Results show each item&apos;s status and who is responsible.
            </p>
          </div>
        </section>
      </div>
    </>
  );
}
