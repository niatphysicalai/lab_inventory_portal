import type { Metadata } from 'next';
import Link from 'next/link';
import { requireLabManager } from '@/data-access/lm-server';
import { getLmHomeSummary } from '@/data-access/lm/home';
import { formatDate, plural } from '@/client/format';
import { Banner } from '@/components/ui/Banner';
import { buttonClass } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/PageHeader';
import {
  DayEndCard,
  HandoverCard,
  IncomingCard,
  RequestsCard,
  ReturnsCard,
  ToShipCard,
} from './_home/HomeCards';

export const metadata: Metadata = { title: 'Home' };

/**
 * Lab Manager Home (D-030): today's tasks first. Every card is derived from this lab's own records and links
 * to the page where the work is done. Counts recalculate when the page loads.
 */
export default async function LabManagerHomePage() {
  const { lab } = await requireLabManager();
  const s = await getLmHomeSummary();
  const overview =
    s.tasksWaiting === 0
      ? 'Nothing is waiting for you.'
      : `${plural(s.tasksWaiting, 'task')} waiting for you.`;
  return (
    <>
      <PageHeader title={lab.name} description={`${formatDate(s.today)} · IST · ${overview}`} />
      {s.lab.lifecycle === 'CLOSING' ? (
        <Banner
          tone="warning"
          title="This lab is closing"
          className="mb-6"
          actions={
            <Link href="/lm/closing" className={buttonClass('secondary', 'sm')}>
              Close the lab
            </Link>
          }
        >
          Send everything back to the Central Store and settle student items so the lab can finish
          closing.
        </Banner>
      ) : null}
      <div className="dot-board grid grid-cols-1 items-start gap-5 rounded-[24px] border border-line p-4 lg:grid-cols-2 xl:gap-6 xl:p-6">
        <div className="flex min-w-0 flex-col gap-5 xl:gap-6">
          <HandoverCard data={s.handover} />
          <IncomingCard data={s.incoming} />
          <RequestsCard data={s.requests} />
        </div>
        <div className="flex min-w-0 flex-col gap-5 xl:gap-6">
          <ToShipCard data={s.toShip} />
          <ReturnsCard data={s.returns} />
          <DayEndCard data={s.dayEnd} />
        </div>
      </div>
    </>
  );
}
