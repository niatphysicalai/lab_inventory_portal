'use client';

import { RotateCcw } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useCommand } from '@/client/use-command';
import { cancelHandOver } from '@/data-access/lm-client/borrowing';
import { Button } from '@/components/ui/Button';
import { CommandErrorBanner } from '@/components/ui/CommandErrorBanner';
import { Field, Textarea, describedBy } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';

export function CancelHandOverButton({
  request,
}: {
  request: { id: string; version: number; itemName: string; studentName: string };
}) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState<string | undefined>();
  const cmd = useCommand(cancelHandOver);

  const close = () => {
    setOpen(false);
    setNote('');
    setNoteError(undefined);
    cmd.reset();
  };

  const submit = async () => {
    if (!note.trim()) {
      setNoteError('Explain why the handover is being cancelled.');
      return;
    }
    setNoteError(undefined);
    const r = await cmd.run(request.id, { version: request.version, note: note.trim() });
    if (r.ok) {
      close();
      toast(`Handover cancelled. ${request.itemName} returned to In lab.`);
      router.refresh();
    }
  };

  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        icon={RotateCcw}
        onClick={() => {
          cmd.reset();
          setOpen(true);
        }}
      >
        Cancel handover
      </Button>
      <Modal
        open={open}
        onClose={close}
        title="Cancel handover and reclaim item?"
        description={`Use this if ${request.studentName} did not take or accept ${request.itemName}.`}
        dismissible={!cmd.pending}
        footer={
          <>
            <Button onClick={close} disabled={cmd.pending}>
              Keep waiting
            </Button>
            <Button
              variant="danger"
              onClick={() => void submit()}
              pending={cmd.pending}
              pendingLabel="Cancelling…"
            >
              Cancel handover
            </Button>
          </>
        }
      >
        <CommandErrorBanner error={cmd.error} className="mb-4" />
        <Field
          id="cancel-handover-note"
          label="Reason"
          error={noteError ?? cmd.fieldError('note')}
          help="Recorded in the item history."
        >
          <Textarea
            {...describedBy('cancel-handover-note', noteError ?? cmd.fieldError('note'), true)}
            rows={3}
            placeholder="e.g. Student did not collect the item and walked away."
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
