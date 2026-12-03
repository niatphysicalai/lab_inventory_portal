import { CalendarClock, Lock } from 'lucide-react';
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
        className="mb-5"
      >
        Today&apos;s checklist and historical closed day-end records are never altered.
      </Banner>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section
          aria-labelledby="next"
          className="min-w-0 rounded-lg border border-line bg-surface shadow-card"
        >
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line px-4 py-3">
            <div className="min-w-0">
              <h2 id="next" className="text-base font-semibold tracking-[-0.01em] text-ink">
                Scheduled from tomorrow
              </h2>
              <p className="mt-0.5 text-xs text-ink-3">
                Applies to all labs starting{' '}
                <span className="tabular font-medium text-ink-2">{formatDate(tomorrow)}</span>
              </p>
            </div>
            {hasQueuedUpdate ? (
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-info-line bg-info-bg px-2 py-0.5 text-xs font-medium text-info-fg">
                <span aria-hidden>◆</span>
                Queued update
              </span>
            ) : (
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-accent-line bg-accent-subtle px-2 py-0.5 text-xs font-medium text-accent">
                <CalendarClock aria-hidden size={13} strokeWidth={1.75} />
                Editable
              </span>
            )}
          </div>

          {hasQueuedUpdate ? (
            <div className="flex items-start gap-2 border-b border-info-line/70 bg-brand-surface px-4 py-2.5 text-xs text-ink-2">
              <CalendarClock
                aria-hidden
                size={14}
                strokeWidth={1.75}
                className="mt-0.5 shrink-0 text-info-fg"
              />
              <span>
                A change saved earlier already applies from tomorrow. You are editing that scheduled
                version.
              </span>
            </div>
          ) : null}

          {base ? (
            <ChecklistEditor key={base.id} base={base} tomorrow={tomorrow} />
          ) : (
            <p className="px-4 py-6 text-sm text-ink-2">No checklist exists yet.</p>
          )}
        </section>

        <section
          aria-labelledby="today"
          className="min-w-0 rounded-lg border border-line bg-subtle/60"
        >
          <div className="flex flex-wrap items-start justify-between gap-2 rounded-t-lg border-b border-line bg-subtle/90 px-4 py-3">
            <div className="min-w-0">
              <h2 id="today" className="text-base font-semibold tracking-[-0.01em] text-ink">
                Active today
              </h2>
              {current ? (
                <p className="mt-0.5 text-xs text-ink-3">
                  Effective since{' '}
                  <span className="tabular font-medium text-ink-2">
                    {formatDate(current.effectiveFrom)}
                  </span>
                </p>
              ) : null}
            </div>
            {current ? (
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-success-line bg-success-bg px-2 py-0.5 text-xs font-medium text-success-fg">
                <span aria-hidden>●</span>
                Active
              </span>
            ) : null}
          </div>

          {current?.items.length ? (
            <ol aria-label="Checklist active today" className="divide-y divide-line">
              {current.items.map((i) => (
                <li
                  key={i.id}
                  className="grid grid-cols-[28px_minmax(0,1fr)] items-start gap-3 px-4 py-2.5 text-sm"
                >
                  <span className="tabular mt-0.5 inline-flex h-5 min-w-6 items-center justify-center rounded-md border border-line bg-surface/80 px-1.5 text-xs font-medium text-ink-3">
                    {i.position}
                  </span>
                  <span className="min-w-0 break-words leading-5 text-ink-2">{i.label}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="px-4 py-6 text-sm text-ink-3">No checklist is active today.</p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-b-lg border-t border-line bg-subtle/90 px-4 py-2.5 text-xs text-ink-3">
            <span className="inline-flex items-center gap-1.5">
              <Lock aria-hidden size={13} strokeWidth={1.75} className="shrink-0 text-ink-3" />
              Read-only — in use for today&apos;s day-end close
            </span>
            {current ? (
              <span className="tabular font-medium text-ink-2">
                {current.items.length} {current.items.length === 1 ? 'item' : 'items'}
              </span>
            ) : null}
          </div>
        </section>
      </div>
    </>
  );
}
