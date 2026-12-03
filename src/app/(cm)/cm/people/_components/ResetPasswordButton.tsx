'use client';

import { KeyRound } from 'lucide-react';
import { useState } from 'react';
import { resetStaffPassword } from '@/data-access/client';
import { useCommand } from '@/client/use-command';
import { Button } from '@/components/ui/Button';
import { ChangeSummary } from '@/components/ui/ChangeSummary';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { TemporaryPasswordDialog } from '@/app/(cm)/cm/people/_components/TemporaryPasswordDialog';

/** Q-17 decision: give a person a new one-time temporary password (e.g. they forgot theirs). */
export function ResetPasswordButton({
  person,
}: {
  person: { id: string; name: string; email: string };
}) {
  const [open, setOpen] = useState(false);
  const [issued, setIssued] = useState<{ name: string; email: string; password: string } | null>(
    null,
  );
  const cmd = useCommand(resetStaffPassword);
  const close = () => {
    setOpen(false);
    cmd.reset();
  };
  return (
    <>
      <Button icon={KeyRound} onClick={() => setOpen(true)}>
        New temporary password
      </Button>
      <ConfirmDialog
        open={open}
        onClose={close}
        title={`Give ${person.name} a new temporary password?`}
        confirmLabel="Create password"
        pendingLabel="Creating…"
        pending={cmd.pending}
        error={cmd.error}
        onConfirm={async () => {
          const r = await cmd.run(person.id);
          if (r.ok && r.data.temporaryPassword) {
            close();
            setIssued({
              name: person.name,
              email: person.email,
              password: r.data.temporaryPassword,
            });
          }
        }}
      >
        <p className="text-sm text-ink-2">
          Their current password stops working immediately and any active sessions are signed out.
          They will sign in with the new temporary password and choose their own.
        </p>
        <ChangeSummary
          rows={[
            [
              'Account',
              <span key="e" className="font-medium text-ink">
                {person.email}
              </span>,
            ],
            ['Active sessions', 'Signed out immediately'],
            ['Next sign-in', 'One-time temporary password, then set a new password'],
          ]}
        />
      </ConfirmDialog>
      <TemporaryPasswordDialog issued={issued} onClose={() => setIssued(null)} />
    </>
  );
}
