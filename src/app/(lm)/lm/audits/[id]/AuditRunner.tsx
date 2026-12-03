'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import type { AuditMark } from '@/contracts';
import { useCommand } from '@/client/use-command';
import { formatCount } from '@/client/format';
import { saveAuditMarks, submitAudit } from '@/data-access/lm-client/audits';
import type { LmAuditDetail, LmAuditLineView } from '@/data-access/views-lm-audits';
import { PhotoInput } from '@/components/domain/PhotoInput';
import { Badge } from '@/components/ui/Badge';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { ChangeSummary } from '@/components/ui/ChangeSummary';
import { CommandErrorBanner } from '@/components/ui/CommandErrorBanner';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Stepper } from '@/components/ui/Stepper';
import { Table, Td, Th, Tr } from '@/components/ui/Table';
import { cn } from '@/components/ui/cn';

interface LineState {
  mark: AuditMark | null;
  photoId: string | null;
}

const GROUPS = [
  { key: 'IN_LAB', title: 'In lab', hint: 'Items on the lab shelf.' },
  {
    key: 'WITH_STUDENT',
    title: 'With student',
    hint: 'Present means you have confirmed with the student that they still hold it.',
  },
] as const;

/** Step 1: mark every item. Step 2: review and submit (one confirmation, then final). */
export function AuditRunner({ audit }: { audit: LmAuditDetail }) {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2>(1);
  const [state, setState] = useState<Record<string, LineState>>(() =>
    Object.fromEntries(audit.lines.map((l) => [l.id, { mark: l.mark, photoId: l.photoId }])),
  );
  const [confirm, setConfirm] = useState(false);
  const [saved, setSaved] = useState(false);
  const save = useCommand(saveAuditMarks);
  const submit = useCommand(submitAudit);

  const set = (id: string, patch: Partial<LineState>) => {
    setSaved(false);
    setState((s) => ({ ...s, [id]: { ...s[id]!, ...patch } }));
  };

  const summary = useMemo(() => {
    const unmarked = audit.lines.filter((l) => !state[l.id]!.mark);
    const needPhoto = audit.lines.filter(
      (l) => state[l.id]!.mark === 'PRESENT' && l.photoRequiredForPresent && !state[l.id]!.photoId,
    );
    const missing = audit.lines.filter((l) => state[l.id]!.mark === 'MISSING');
    return { unmarked, needPhoto, missing };
  }, [audit.lines, state]);
  const ready = summary.unmarked.length === 0 && summary.needPhoto.length === 0;

  const payload = () =>
    audit.lines
      .filter((l) => state[l.id]!.mark)
      .map((l) => ({ lineId: l.id, mark: state[l.id]!.mark, photoId: state[l.id]!.photoId }));

  const saveDraft = async () => {
    const marks = payload();
    if (!marks.length) return;
    const r = await save.run(audit.id, marks);
    if (r.ok) setSaved(true);
  };

  const doSubmit = async () => {
    const r = await submit.run(audit.id, { expectedVersion: audit.version, marks: payload() });
    if (r.ok) {
      setConfirm(false);
      router.refresh();
    }
  };

  if (!audit.lines.length)
    return (
      <Banner tone="info" title="There is nothing to audit right now">
        No items are in your lab or with students.
      </Banner>
    );

  return (
    <>
      <Stepper steps={['Mark items', 'Review and submit']} current={step} />
      {step === 1 ? (
        <>
          <CommandErrorBanner error={save.error} className="mb-4" />
          {saved ? (
            <Banner tone="success" title="Your marks are saved" className="mb-4">
              You can come back to this audit later.
            </Banner>
          ) : null}
          {GROUPS.map((g) => (
            <GroupTable
              key={g.key}
              title={g.title}
              hint={g.hint}
              withStudent={g.key === 'WITH_STUDENT'}
              lines={audit.lines.filter((l) => l.group === g.key)}
              state={state}
              set={set}
            />
          ))}
          <div className="sticky bottom-0 -mx-1 flex items-center gap-3 border-t border-line bg-canvas px-1 py-3">
            <p className="mr-auto text-sm text-ink-2" aria-live="polite">
              {formatCount(audit.lines.length - summary.unmarked.length)} of{' '}
              {formatCount(audit.lines.length)} marked
              {summary.needPhoto.length
                ? `. ${summary.needPhoto.length} need a photo to be marked Present.`
                : ''}
            </p>
            <Button
              onClick={saveDraft}
              pending={save.pending}
              pendingLabel="Saving…"
              disabled={audit.lines.length === summary.unmarked.length}
            >
              Save and finish later
            </Button>
            <Button variant="primary" onClick={() => setStep(2)} disabled={!ready}>
              Review
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="mb-3 text-sm text-ink-2">
            Check the result below. After you submit, the audit is final and the Central Manager can
            see it.
          </p>
          <dl className="mb-4 grid max-w-md grid-cols-[160px_1fr] gap-y-2 rounded-md border border-line bg-surface p-4 text-sm">
            <dt className="text-ink-2">Items checked</dt>
            <dd>{formatCount(audit.lines.length)}</dd>
            <dt className="text-ink-2">Present</dt>
            <dd>{formatCount(audit.lines.length - summary.missing.length)}</dd>
            <dt className="text-ink-2">Missing</dt>
            <dd className={summary.missing.length ? 'font-medium text-danger-fg' : ''}>
              {formatCount(summary.missing.length)}
            </dd>
          </dl>
          {summary.missing.length ? (
            <Banner tone="warning" title="These items will be reported as Missing" className="mb-4">
              <ul className="mt-1 list-disc pl-5">
                {summary.missing.map((l) => (
                  <li key={l.id}>
                    {l.itemName}
                    {l.student ? ` (${l.student.name})` : ''}, quantity {l.quantity}
                  </li>
                ))}
              </ul>
            </Banner>
          ) : null}
          <div className="flex items-center gap-3">
            <Button onClick={() => setStep(1)}>Back to marking</Button>
            <Button variant="primary" onClick={() => setConfirm(true)}>
              Submit audit
            </Button>
          </div>
        </>
      )}
      <ConfirmDialog
        open={confirm}
        onClose={() => {
          setConfirm(false);
          submit.reset();
        }}
        title="Submit this audit?"
        confirmLabel="Submit audit"
        pendingLabel="Submitting…"
        onConfirm={doSubmit}
        pending={submit.pending}
        error={submit.error}
      >
        <p className="text-sm">This is what will change:</p>
        <ChangeSummary
          rows={[
            ['Audit', audit.auditDate],
            ['Items checked', formatCount(audit.lines.length)],
            [
              'Missing',
              summary.missing.length
                ? `${summary.missing.length} will appear in the Central Manager’s Problems`
                : 'None',
            ],
            ['After submitting', 'The audit is final and can’t be changed'],
          ]}
        />
      </ConfirmDialog>
    </>
  );
}

function GroupTable({
  title,
  hint,
  withStudent,
  lines,
  state,
  set,
}: {
  title: string;
  hint: string;
  withStudent: boolean;
  lines: LmAuditLineView[];
  state: Record<string, LineState>;
  set: (id: string, patch: Partial<LineState>) => void;
}) {
  return (
    <section className="mb-6">
      <h2 className="text-base font-semibold">
        {title} <span className="font-normal text-ink-2">({formatCount(lines.length)})</span>
      </h2>
      <p className="mb-2 text-sm text-ink-2">{hint}</p>
      {lines.length ? (
        <Table caption={`${title} items to check`}>
          <thead>
            <tr>
              <Th>Item</Th>
              <Th align="right">Quantity</Th>
              {withStudent ? <Th>Student</Th> : null}
              <Th>Result</Th>
              <Th>Photo</Th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => {
              const s = state[l.id]!;
              return (
                <Tr key={l.id}>
                  <Td>{l.itemName}</Td>
                  <Td align="right">{formatCount(l.quantity)}</Td>
                  {withStudent ? <Td>{l.student?.name}</Td> : null}
                  <Td>
                    <div
                      role="group"
                      aria-label={`Result for ${l.itemName}`}
                      className="flex gap-1.5"
                    >
                      {(['PRESENT', 'MISSING'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          aria-pressed={s.mark === m}
                          onClick={() =>
                            set(l.id, m === 'MISSING' ? { mark: m, photoId: null } : { mark: m })
                          }
                          className={cn(
                            'h-7 rounded-sm border px-2.5 text-sm font-medium',
                            s.mark === m
                              ? m === 'PRESENT'
                                ? 'border-success-line bg-success-bg text-success-fg'
                                : 'border-danger-line bg-danger-bg text-danger-fg'
                              : 'border-line-strong bg-surface text-ink hover:bg-subtle',
                          )}
                        >
                          {m === 'PRESENT' ? '● Present' : '▲ Missing'}
                        </button>
                      ))}
                    </div>
                  </Td>
                  <Td className="py-1.5">
                    {s.mark !== 'PRESENT' ? (
                      <span className="text-ink-3">—</span>
                    ) : s.photoId ? (
                      <span className="flex items-center gap-2 text-xs text-ink-2">
                        Photo added
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => set(l.id, { photoId: null })}
                        >
                          Change
                        </Button>
                      </span>
                    ) : l.photoRequiredForPresent ? (
                      <div className="flex flex-col gap-1">
                        <Badge tone="warning" marker="◐">
                          Photo needed (over ₹5,000)
                        </Badge>
                        <PhotoInput
                          step="AUDIT"
                          label={`photo of ${l.itemName}`}
                          onChange={(photoId) => set(l.id, { photoId })}
                        />
                      </div>
                    ) : (
                      <PhotoInput
                        step="AUDIT"
                        label={`photo of ${l.itemName}`}
                        onChange={(photoId) => set(l.id, { photoId })}
                      />
                    )}
                  </Td>
                </Tr>
              );
            })}
          </tbody>
        </Table>
      ) : (
        <p className="rounded-md border border-line bg-surface px-4 py-3 text-sm text-ink-2">
          Nothing in this group.
        </p>
      )}
    </section>
  );
}
