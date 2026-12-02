'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { LabLifecycle } from '@/contracts';
import { deactivateLab, reactivateLab } from '@/data-access/client';
import { plural } from '@/client/format';
import { useCommand } from '@/client/use-command';
import { LabStatusBadge } from '@/components/domain/StatusBadge';
import { Button } from '@/components/ui/Button';
import { Change, ChangeSummary } from '@/components/ui/ChangeSummary';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/Toast';

/** Deactivate (Active → Closing) or Reactivate (Deactivated → Active) with a confirmation (FR-03, INTERACTION_PATTERNS 2.4/2.6). */
export function LabLifecycleButton({
  lab,
  unitsWithStudents,
}: {
  lab: {
    id: string;
    name: string;
    version: number;
    lifecycle: LabLifecycle;
    labAssociateName: string | null;
    collegeName: string;
  };
  unitsWithStudents: number;
}) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const deactivate = useCommand(deactivateLab);
  const reactivate = useCommand(reactivateLab);
  if (lab.lifecycle === 'CLOSING') return null;
  const isDeactivate = lab.lifecycle === 'ACTIVE';
  const cmd = isDeactivate ? deactivate : reactivate;
  const close = () => {
    setOpen(false);
    cmd.reset();
  };

  return (
    <>
      <Button variant={isDeactivate ? 'danger-text' : 'primary'} onClick={() => setOpen(true)}>
        {isDeactivate ? 'Deactivate lab' : 'Reactivate lab'}
      </Button>
      <ConfirmDialog
        open={open}
        onClose={close}
        danger={isDeactivate}
        title={isDeactivate ? `Deactivate ${lab.name}?` : `Reactivate ${lab.name}?`}
        confirmLabel={isDeactivate ? 'Deactivate lab' : 'Reactivate lab'}
        pendingLabel={isDeactivate ? 'Deactivating…' : 'Reactivating…'}
        pending={cmd.pending}
        error={cmd.error}
        onConfirm={async () => {
          const r = await cmd.run(lab.id, { expectedVersion: lab.version });
          if (r.ok) {
            close();
            toast(
              !isDeactivate
                ? `${lab.name} is active again.`
                : r.data.lifecycle === 'DEACTIVATED'
                  ? `${lab.name} had nothing to hand back, so it is now Deactivated.`
                  : `${lab.name} is closing.`,
            );
            router.refresh();
          }
        }}
      >
        {isDeactivate ? (
          <>
            <p>
              The lab starts closing. It becomes Deactivated when you have accepted every item
              handed back, or straight away if it holds nothing. Labs are never deleted.
            </p>
            <ChangeSummary
              rows={[
                [
                  'Lab',
                  <Change
                    key="l"
                    from={<LabStatusBadge lifecycle="ACTIVE" />}
                    to={<LabStatusBadge lifecycle="CLOSING" />}
                  />,
                ],
                [
                  'Lab Associate',
                  lab.labAssociateName
                    ? `${lab.labAssociateName} is alerted to ship every item back to you`
                    : 'No Lab Associate is assigned, so nobody can ship items back yet',
                ],
                [
                  'Students',
                  unitsWithStudents
                    ? `Must return items they hold (currently ${plural(unitsWithStudents, 'unit')})`
                    : 'No items are with students',
                ],
                [
                  'Requests and reservations',
                  'How these are handled is awaiting a product decision',
                ],
              ]}
            />
          </>
        ) : (
          <ChangeSummary
            rows={[
              [
                'Lab',
                <Change
                  key="l"
                  from={<LabStatusBadge lifecycle="DEACTIVATED" />}
                  to={<LabStatusBadge lifecycle="ACTIVE" />}
                />,
              ],
              ['Students', `Students of ${lab.collegeName} see the lab again`],
              ['Next', 'Send stock to the lab from Send to lab'],
            ]}
          />
        )}
      </ConfirmDialog>
    </>
  );
}
