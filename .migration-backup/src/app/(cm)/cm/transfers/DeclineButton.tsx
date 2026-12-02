'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { declineTransferRequest } from '@/data-access/client';
import { useCommand } from '@/client/use-command';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Field, Textarea, describedBy } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toast';

/** Decline a transfer request with a required note to the Lab Associate (FR-11; INTERACTION_PATTERNS 2.15). */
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
  const close = () => {
    setOpen(false);
    setError(undefined);
    cmd.reset();
  };
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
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
        <p className="mb-3">
          <span className="font-medium">{request.labName}</span> · {request.requestedBy}
          <span className="block text-ink-2">{request.items}</span>
        </p>
        <Field
          id={`decline-${request.id}`}
          label="Note to the Lab Associate"
          error={error ?? cmd.fieldError('note')}
          help={`${request.requestedBy} will see this note.`}
          className="mb-0"
        >
          <Textarea
            {...describedBy(`decline-${request.id}`, error, true)}
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
      </ConfirmDialog>
    </>
  );
}
