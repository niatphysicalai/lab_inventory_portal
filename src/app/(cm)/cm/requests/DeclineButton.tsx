'use client';

import { XCircle } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { declineTransferRequest } from '@/data-access/client';
import { useCommand } from '@/client/use-command';
import { displayRole } from '@/components/copy/labels';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Field, Textarea, describedBy } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toast';

/** Decline a transfer request with a required note to the Lab Manager (FR-11; INTERACTION_PATTERNS 2.15). */
export function DeclineButton({
  request,
}: {
  request: { id: string; version: number; labName: string; requestedBy: string; items: string };
}) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | undefined>();
  const cmd = useCommand(declineTransferRequest);
  const labManagerRole = displayRole('LAB_ASSOCIATE');

  const close = () => {
    setOpen(false);
    setError(undefined);
    cmd.reset();
  };

  const activeError = error ?? cmd.fieldError('note');

  return (
    <>
      <Button size="sm" variant="danger-text" icon={XCircle} onClick={() => setOpen(true)}>
        Decline
      </Button>
      <ConfirmDialog
        open={open}
        onClose={close}
        title="Decline this request?"
        confirmLabel="Decline request"
        pendingLabel="Declining…"
        pending={cmd.pending}
        error={cmd.error}
        danger
        onConfirm={async () => {
          if (!note.trim()) {
            setError('Add a note explaining why.');
            return;
          }
          const r = await cmd.run(request.id, {
            expectedVersion: request.version,
            note: note.trim(),
          });
          if (r.ok) {
            close();
            setNote('');
            toast('Request declined.');
            router.refresh();
          }
        }}
      >
        <div className="mb-4 rounded-md border border-line bg-subtle p-3 text-sm">
          <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
            <span className="font-semibold text-brand-navy">{request.labName}</span>
            <span aria-hidden className="text-ink-3">
              ·
            </span>
            <span className="text-ink-2">
              {request.requestedBy} ({labManagerRole})
            </span>
          </div>
          <p className="mt-1 text-xs break-words text-ink-2">{request.items}</p>
        </div>
        <Field
          id={`decline-${request.id}`}
          label={`Note to the ${labManagerRole}`}
          error={activeError}
          help={
            <span className="flex items-center justify-between gap-2">
              <span>{request.requestedBy} will see this note.</span>
              <span className="tabular shrink-0">{note.length}/500</span>
            </span>
          }
          className="mb-0"
        >
          <Textarea
            {...describedBy(`decline-${request.id}`, activeError, true)}
            maxLength={500}
            placeholder="Explain why this request cannot be fulfilled right now…"
            value={note}
            onChange={(e) => {
              const v = e.target.value;
              setNote(v);
              if (error && v.trim()) setError(undefined);
            }}
          />
        </Field>
      </ConfirmDialog>
    </>
  );
}
