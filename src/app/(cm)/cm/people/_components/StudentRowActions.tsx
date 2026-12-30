'use client';

import { KeyRound, UserX } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { deactivateStudent, resetStudentPassword } from '@/data-access/client';
import { useCommand } from '@/client/use-command';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/Toast';

export function StudentRowActions({
  student,
}: {
  student: { id: string; name: string; niatId: string; version: number };
}) {
  const router = useRouter();
  const toast = useToast();
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);
  const resetCmd = useCommand(resetStudentPassword);
  const deactivateCmd = useCommand(deactivateStudent);

  return (
    <>
      <div className="inline-flex items-center justify-end gap-2">
        <Button
          size="sm"
          variant="ghost"
          icon={KeyRound}
          className="border-line! text-ink! hover:border-line-strong!"
          onClick={() => {
            resetCmd.reset();
            setConfirmReset(true);
          }}
        >
          Reset
        </Button>
        <Button
          size="sm"
          variant="ghost"
          icon={UserX}
          className="border-line! text-danger-fg! hover:border-danger-line! hover:bg-danger-bg!"
          onClick={() => {
            deactivateCmd.reset();
            setConfirmDeactivate(true);
          }}
        >
          Deactivate
        </Button>
      </div>

      <ConfirmDialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title={`Reset password for ${student.name}?`}
        confirmLabel="Reset to nxtwave"
        pendingLabel="Resetting…"
        pending={resetCmd.pending}
        error={resetCmd.error}
        onConfirm={async () => {
          const r = await resetCmd.run(student.id);
          if (r.ok) {
            setConfirmReset(false);
            toast(`Password reset to nxtwave for ${student.name} (${student.niatId}).`);
            router.refresh();
          }
        }}
      >
        <p className="text-sm text-ink-2">
          Active sessions for <strong className="text-ink">{student.niatId}</strong> will be signed
          out and their password will be reset to <strong className="text-ink">nxtwave</strong>.
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={confirmDeactivate}
        onClose={() => setConfirmDeactivate(false)}
        title={`Deactivate ${student.name}?`}
        confirmLabel="Deactivate"
        pendingLabel="Deactivating…"
        danger
        pending={deactivateCmd.pending}
        error={deactivateCmd.error}
        onConfirm={async () => {
          const r = await deactivateCmd.run(student.id, student.version);
          if (r.ok) {
            setConfirmDeactivate(false);
            toast(`${student.name} deactivated.`);
            router.refresh();
          }
        }}
      >
        <p className="text-sm text-ink-2">
          <strong className="text-ink">{student.name}</strong> ({student.niatId}) will no longer be
          able to sign in. Their borrowing history is kept.
        </p>
      </ConfirmDialog>
    </>
  );
}
