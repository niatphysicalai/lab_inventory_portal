'use client';

import { AlertTriangle, Power, PowerOff } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { LabLifecycle } from '@/contracts';
import { deactivateLab, reactivateLab } from '@/data-access/client';
import { plural } from '@/client/format';
import { useCommand } from '@/client/use-command';
import { displayRole } from '@/components/copy/labels';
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
  const labManagerLabel = displayRole('LAB_ASSOCIATE');
  const [open, setOpen] = useState(false);
  const deactivate = useCommand(deactivateLab);
  const reactivate = useCommand(reactivateLab);
  if (lab.lifecycle === 'CLOSING') return null;
  const isDeactivate = lab.lifecycle === 'ACTIVE';
  const cmd = isDeactivate ? deactivate : reactivate;
  const hasAttention = isDeactivate && (!lab.labAssociateName || unitsWithStudents > 0);
  const close = () => {
    setOpen(false);
    cmd.reset();
  };

  return (
    <>
      <Button
        variant={isDeactivate ? 'danger-text' : 'primary'}
        icon={isDeactivate ? PowerOff : Power}
        onClick={() => setOpen(true)}
      >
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
            <p className="text-sm text-ink-2">
              The lab starts closing. It becomes Deactivated automatically once you have accepted
              every item handed back, or straight away if it holds nothing. Labs are never deleted.
            </p>
            <ChangeSummary
              rows={[
                [
                  'Lab status',
                  <Change
                    key="l"
                    from={<LabStatusBadge lifecycle="ACTIVE" />}
                    to={<LabStatusBadge lifecycle="CLOSING" />}
                  />,
                ],
                [
                  labManagerLabel,
                  lab.labAssociateName ? (
                    `${lab.labAssociateName} is alerted to ship every item back to you`
                  ) : (
                    <span className="text-warning-fg">
                      No {labManagerLabel} is assigned, so nobody can ship items back yet
                    </span>
                  ),
                ],
                [
                  'Students',
                  unitsWithStudents ? (
                    <span className="font-medium text-warning-fg">
                      Must return items they hold (currently {plural(unitsWithStudents, 'unit')})
                    </span>
                  ) : (
                    'No items are with students'
                  ),
                ],
              ]}
            />
            {hasAttention ? (
              <div className="mt-3 flex items-start gap-2 rounded-md border border-warning-line bg-warning-bg px-3 py-2.5 text-xs text-warning-fg">
                <AlertTriangle
                  aria-hidden
                  size={15}
                  strokeWidth={1.75}
                  className="mt-0.5 shrink-0"
                />
                <span>
                  Deactivation will pause in <strong>Closing</strong> until all outstanding blockers
                  shown on the lab page are resolved.
                </span>
              </div>
            ) : null}
          </>
        ) : (
          <>
            <p className="text-sm text-ink-2">
              Reactivating makes {lab.name} active for student requests and stock shipments again.
            </p>
            <ChangeSummary
              rows={[
                [
                  'Lab status',
                  <Change
                    key="l"
                    from={<LabStatusBadge lifecycle="DEACTIVATED" />}
                    to={<LabStatusBadge lifecycle="ACTIVE" />}
                  />,
                ],
                ['Students', `Students of ${lab.collegeName} see the lab again`],
                ['Next step', 'Send stock to the lab from Send to lab'],
              ]}
            />
          </>
        )}
      </ConfirmDialog>
    </>
  );
}
