import type { Metadata } from 'next';
import { getDataSource } from '@/data-access/server';
import { addDays, formatDate } from '@/client/format';
import { ChecklistEditor } from '@/app/(cm)/cm/settings/checklist/ChecklistEditor';
import { Banner } from '@/components/ui/Banner';
import { PageHeader } from '@/components/ui/PageHeader';

export const metadata: Metadata = { title: 'Checklist settings' };

/** S-11 Checklist settings (FR-18). One list for all labs; changes apply from the next day. */
export default async function ChecklistSettingsPage() {
  const data = getDataSource();
  const today = data.today();
  const tomorrow = addDays(today, 1);
  const [current, upcoming] = await Promise.all([
    data.getChecklist({ day: today }),
    data.getChecklist({ day: tomorrow }),
  ]);
  const base = upcoming ?? current;
  return (
    <>
      <PageHeader
        title="Checklist settings"
        description="The day-end checklist that every lab completes."
      />
      <Banner
        tone="info"
        title={`Changes apply from tomorrow, ${formatDate(tomorrow)}.`}
        className="mb-4"
      >
        Today&apos;s checklist and days already closed are not changed.
      </Banner>
      <div className="grid grid-cols-2 items-start gap-6">
        <section aria-labelledby="next">
          <h2 id="next" className="mb-2 text-lg font-semibold">
            Checklist from tomorrow
          </h2>
          {upcoming && current && upcoming.id !== current.id ? (
            <p className="mb-2 text-sm text-ink-2">
              A change saved earlier already applies from tomorrow. You are editing that version.
            </p>
          ) : null}
          {base ? (
            <ChecklistEditor key={base.id} base={base} tomorrow={tomorrow} />
          ) : (
            <p className="text-sm text-ink-2">No checklist exists yet.</p>
          )}
        </section>
        <section aria-labelledby="today">
          <h2 id="today" className="mb-2 text-lg font-semibold">
            In use today
            {current ? (
              <span className="ml-2 text-sm font-normal text-ink-3">
                since {formatDate(current.effectiveFrom)}
              </span>
            ) : null}
          </h2>
          <ol className="overflow-hidden rounded-md border border-line bg-surface text-sm">
            {current?.items.map((i) => (
              <li
                key={i.id}
                className="grid grid-cols-[24px_1fr] gap-2 border-b border-line px-3 py-2 last:border-b-0"
              >
                <span className="tabular text-xs text-ink-3">{i.position}</span>
                {i.label}
              </li>
            ))}
          </ol>
        </section>
      </div>
    </>
  );
}
