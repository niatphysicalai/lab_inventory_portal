'use client';

import { CheckCircle2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { resolveProblem } from '@/data-access/client';
import { useCommand } from '@/client/use-command';
import { Button } from '@/components/ui/Button';
import { CommandErrorBanner } from '@/components/ui/CommandErrorBanner';
import { Field, Textarea, describedBy } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/components/ui/cn';

type ResolutionKind = 'REPAIRED' | 'WRITTEN_OFF' | 'DISMISSED';

const OPTIONS: { kind: ResolutionKind; label: string; help: string }[] = [
  {
    kind: 'REPAIRED',
    label: 'Repaired — return to active stock',
    help: 'If currently Flagged, returns the item to In lab (or Central Store).',
  },
  {
    kind: 'WRITTEN_OFF',
    label: 'Written off — retired from use',
    help: 'Closes the problem and records the item as permanently written off.',
  },
  {
    kind: 'DISMISSED',
    label: 'Dismissed — no stock change',
    help: 'Closes the report (e.g. false alarm or resolved externally).',
  },
];

export function ResolveProblemButton({
  problem,
}: {
  problem: { id: string; itemName: string; quantity: number };
}) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<ResolutionKind>('REPAIRED');
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState<string | undefined>();
  const cmd = useCommand(resolveProblem);

  const close = () => {
    setOpen(false);
    setNote('');
    setNoteError(undefined);
    cmd.reset();
  };

  const submit = async () => {
    if (!note.trim()) {
      setNoteError('Enter a resolution note.');
      return;
    }
    setNoteError(undefined);
    const r = await cmd.run(problem.id, { resolutionKind: kind, note: note.trim() });
    if (r.ok) {
      close();
      toast(`Problem resolved for ${problem.itemName}.`);
      router.refresh();
    }
  };

  return (
    <>
      <Button
        size="sm"
        variant="secondary"
        icon={CheckCircle2}
        onClick={() => {
          cmd.reset();
          setOpen(true);
        }}
      >
        Resolve
      </Button>
      <Modal
        open={open}
        onClose={close}
        variant="drawer"
        size="lg"
        title="Resolve problem"
        description={`${problem.itemName} × ${problem.quantity}`}
        dismissible={!cmd.pending}
        footer={
          <>
            <Button onClick={close} disabled={cmd.pending}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => void submit()}
              pending={cmd.pending}
              pendingLabel="Resolving…"
            >
              Mark resolved
            </Button>
          </>
        }
      >
        <CommandErrorBanner error={cmd.error} className="mb-4" />

        <fieldset className="mb-4 space-y-2">
          <legend className="mb-2 text-sm font-medium text-ink">Resolution</legend>
          {OPTIONS.map((opt) => {
            const selected = kind === opt.kind;
            return (
              <label
                key={opt.kind}
                className={cn(
                  'flex cursor-pointer items-start gap-2.5 rounded-md border p-3 transition-colors',
                  selected
                    ? 'border-accent bg-accent-subtle/60'
                    : 'border-line bg-surface hover:bg-subtle/50',
                )}
              >
                <input
                  type="radio"
                  name="resolutionKind"
                  value={opt.kind}
                  checked={selected}
                  onChange={() => setKind(opt.kind)}
                  className="mt-0.5 size-4 shrink-0 cursor-pointer accent-accent"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-brand-navy">{opt.label}</span>
                  <span className="mt-0.5 block text-xs text-ink-2">{opt.help}</span>
                </span>
              </label>
            );
          })}
        </fieldset>

        <Field
          id="problem-resolution-note"
          label="Resolution note"
          error={noteError ?? cmd.fieldError('note')}
          help="Explain what action was taken."
        >
          <Textarea
            {...describedBy('problem-resolution-note', noteError ?? cmd.fieldError('note'), true)}
            rows={3}
            placeholder="e.g. Replaced broken jumper pins and tested unit — back in working order."
            value={note}
            onChange={(e) => {
              setNote(e.target.value);
              setNoteError(undefined);
            }}
          />
        </Field>
      </Modal>
    </>
  );
}
