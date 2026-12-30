import { CalendarCheck2, CalendarClock, CheckCircle2, ListChecks, Lock } from 'lucide-react';
import type { Metadata } from 'next';
import { getDataSource } from '@/data-access/server';
import { addDays, formatDate } from '@/client/format';
import { ChecklistEditor } from '@/app/(cm)/cm/settings/checklist/ChecklistEditor';
import { Badge } from '@/components/ui/Badge';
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
  const hasQueuedUpdate = Boolean(upcoming && current && upcoming.id !== current.id);

  return (
    <>
      <PageHeader
        title="Checklist settings"
        description="The day-end checklist that every lab completes."
      />
      <Banner
        tone="info"
        title={
          <>
            Changes apply from tomorrow, <span className="tabular">{formatDate(tomorrow)}</span>.
          </>
        }
        className="mb-6"
      >
        Today&apos;s checklist and historical closed day-end records are never altered.
      </Banner>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)] xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] xl:gap-6">
        <section
          aria-labelledby="next"
          className="min-w-0 rounded-lg border border-line bg-surface p-5 shadow-card xl:p-6"
        >
          <div className="flex items-start gap-3.5">
            <span
              aria-hidden
              className="grid size-11 shrink-0 place-items-center rounded-2xl bg-sky text-ink"
            >
              <ListChecks size={20} strokeWidth={1.75} />
            </span>
            <div className="min-w-0 flex-1">
              <h2 id="next" className="text-lg font-semibold text-ink">
                Scheduled from tomorrow
              </h2>
              <p className="mt-0.5 text-sm text-ink-2">
                Applies to all labs starting{' '}
                <span className="tabular font-medium text-ink">{formatDate(tomorrow)}</span>
              </p>
            </div>
            {hasQueuedUpdate ? (
              <Badge tone="reserved" icon={CalendarClock} className="shrink-0">
                Queued update
              </Badge>
            ) : (
              <Badge tone="info" icon={CalendarClock} className="shrink-0">
                Editable
              </Badge>
            )}
          </div>

          {hasQueuedUpdate ? (
            <div className="mt-5 flex items-start gap-2.5 rounded-2xl bg-reserved-bg px-4 py-3 text-sm text-ink">
              <CalendarClock aria-hidden size={16} strokeWidth={1.75} className="mt-0.5 shrink-0" />
              <span>
                A change saved earlier already applies from tomorrow. You are editing that scheduled
                version.
              </span>
            </div>
          ) : null}

          {base ? (
            <ChecklistEditor key={base.id} base={base} tomorrow={tomorrow} />
          ) : (
            <p className="mt-5 rounded-2xl bg-[#f4f5f1] px-4 py-8 text-center text-sm text-ink-2">
              No checklist exists yet.
            </p>
          )}
        </section>

        <section
          aria-labelledby="today"
          className="min-w-0 rounded-lg border border-line bg-surface p-5 shadow-card xl:p-6"
        >
          <div className="flex items-start gap-3.5">
            <span
              aria-hidden
              className="grid size-11 shrink-0 place-items-center rounded-2xl bg-sage text-ink"
            >
              <CalendarCheck2 size={20} strokeWidth={1.75} />
            </span>
            <div className="min-w-0 flex-1">
              <h2 id="today" className="text-lg font-semibold text-ink">
                Active today
              </h2>
              {current ? (
                <p className="mt-0.5 text-sm text-ink-2">
                  Effective since{' '}
                  <span className="tabular font-medium text-ink">
                    {formatDate(current.effectiveFrom)}
                  </span>
                </p>
              ) : null}
            </div>
            {current ? (
              <Badge tone="success" icon={CheckCircle2} className="shrink-0">
                Active
              </Badge>
            ) : null}
          </div>

          {current?.items.length ? (
            <ol
              aria-label="Checklist active today"
              className="mt-5 divide-y divide-line rounded-2xl bg-[#f4f5f1] px-4"
            >
              {current.items.map((i) => (
                <li
                  key={i.id}
                  className="grid grid-cols-[28px_minmax(0,1fr)] items-start gap-3 py-3 text-sm"
                >
                  <span className="tabular inline-flex size-7 items-center justify-center rounded-full bg-surface text-xs font-semibold text-ink">
                    {i.position}
                  </span>
                  <span className="min-w-0 break-words pt-1 leading-5 text-ink">{i.label}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-5 rounded-2xl bg-[#f4f5f1] px-4 py-8 text-center text-sm text-ink-2">
              No checklist is active today.
            </p>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-2">
            <span className="inline-flex items-center gap-1.5">
              <Lock aria-hidden size={13} strokeWidth={1.75} className="shrink-0 text-ink-3" />
              Read-only — in use for today&apos;s day-end close
            </span>
            {current ? (
              <span className="tabular rounded-full bg-neutral-bg px-2.5 py-1 font-semibold text-ink">
                {current.items.length} {current.items.length === 1 ? 'item' : 'items'}
              </span>
            ) : null}
          </div>
        </section>
      </div>
    </>
  );
}
