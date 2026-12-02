'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { deactivateStaff } from '@/data-access/client';
import { plural } from '@/client/format';
import { useCommand } from '@/client/use-command';
import { AccountBadge } from '@/components/domain/StatusBadge';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Change, ChangeSummary } from '@/components/ui/ChangeSummary';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/Toast';

/** Deactivate a staff account (FR-04; INTERACTION_PATTERNS 2.8). Never deletes; history keeps the name. */
export function DeactivatePersonButton({
  person,
  size = 'md',
}: {
  person: { id: string; name: string; version: number; labs: string[]; responsibleUnits?: number };
  size?: 'sm' | 'md';
}) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const cmd = useCommand(deactivateStaff);
  const close = () => {
    setOpen(false);
    cmd.reset();
  };
  const obligations = [
    person.labs.length ? `assigned to ${person.labs.join(', ')}` : null,
    person.responsibleUnits ? `responsible for ${plural(person.responsibleUnits, 'unit')}` : null,
  ].filter(Boolean);
  return (
    <>
      <Button
        variant={size === 'sm' ? 'ghost' : 'danger-text'}
        size={size}
        className={size === 'sm' ? 'text-danger-fg' : undefined}
        onClick={() => setOpen(true)}
      >
        Deactivate
      </Button>
      <ConfirmDialog
        open={open}
        onClose={close}
        danger
        title={`Deactivate ${person.name}?`}
        confirmLabel="Deactivate"
        pendingLabel="Deactivating…"
        pending={cmd.pending}
        error={cmd.error}
        onConfirm={async () => {
          const r = await cmd.run(person.id, { expectedVersion: person.version });
          if (r.ok) {
            close();
            toast(`${person.name} deactivated.`);
            router.refresh();
          }
        }}
      >
        <ChangeSummary
          rows={[
            [
              'Account',
              <Change
                key="a"
                from={<AccountBadge status="ACTIVE" />}
                to={<AccountBadge status="DEACTIVATED" />}
              />,
            ],
            ['Sign-in', 'Signed out now and can’t sign in again'],
            ['History', 'Their name stays in history. Accounts are never deleted.'],
          ]}
        />
        {obligations.length ? (
          <Banner tone="warning" title="Check before deactivating" className="mt-3">
            {person.name} is {obligations.join(' and ')}. Deactivating doesn&apos;t move anything:
            use Replace… to hand the lab and its items to someone else.
          </Banner>
        ) : null}
      </ConfirmDialog>
    </>
  );
}
