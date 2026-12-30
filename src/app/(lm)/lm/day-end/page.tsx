import type { Metadata } from 'next';
import { lmDayEnd } from '@/data-access/lm/audits';
import { formatDate, formatDateTime } from '@/client/format';
import { Banner } from '@/components/ui/Banner';
import { PageHeader } from '@/components/ui/PageHeader';
import { DayEndForm } from '@/app/(lm)/lm/day-end/DayEndForm';

export const metadata: Metadata = { title: 'Day-end checklist' };

/** Today's day-end checklist (FR-17). Closed → the saved record, read-only. */
export default async function LmDayEndPage() {
  const view = await lmDayEnd();
  return (
    <>
      <PageHeader
        title="Day-end checklist"
        description={`${view.lab.name}, ${formatDate(view.day)}. Optional. Tick every item if you choose to close the day.`}
      />
      {view.record ? (
        <Banner tone="success" title="Today is closed" className="mb-6 max-w-3xl">
          Closed by {view.record.closedByName} on {formatDateTime(view.record.closedAt)}. A closed
          day can’t be changed.
        </Banner>
      ) : !view.items.length ? (
        <Banner tone="info" title="There is no checklist yet" className="mb-6 max-w-3xl">
          The Central Manager has not added any day-end items. Ask them to add the checklist, then
          come back.
        </Banner>
      ) : null}
      {view.items.length ? <DayEndForm view={view} /> : null}
    </>
  );
}
