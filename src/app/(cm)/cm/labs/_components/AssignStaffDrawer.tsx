'use client';

import { UserCog } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { PersonRef } from '@/contracts';
import { assignLabStaff } from '@/data-access/client';
import { useCommand } from '@/client/use-command';
import type { StaffOption } from '@/app/(cm)/cm/labs/_components/LabFormDrawer';
import { displayRole } from '@/components/copy/labels';
import { Button } from '@/components/ui/Button';
import { Change, ChangeSummary } from '@/components/ui/ChangeSummary';
import { CommandErrorBanner } from '@/components/ui/CommandErrorBanner';
import { Combobox } from '@/components/ui/Combobox';
import { Field } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';

/** Change a lab's Lab Manager / Instructor (FR-02) with a confirmation of what changes (INTERACTION_PATTERNS 2.3). */
export function AssignStaffDrawer({
  lab,
  labAssociates,
  instructors,
}: {
  lab: {
    id: string;
    name: string;
    version: number;
    labAssociate: PersonRef | null;
    instructor: PersonRef | null;
  };
  labAssociates: StaffOption[];
  instructors: PersonRef[];
}) {
  const router = useRouter();
  const toast = useToast();
  const labManagerLabel = displayRole('LAB_ASSOCIATE');
  const [step, setStep] = useState<'closed' | 'edit' | 'confirm'>('closed');
  const [la, setLa] = useState(lab.labAssociate?.id ?? '');
  const [ins, setIns] = useState(lab.instructor?.id ?? '');
  const cmd = useCommand(assignLabStaff);
  const nameOf = (list: PersonRef[], id: string) =>
    list.find((p) => p.id === id)?.name ?? 'Not assigned';
  const unchanged = la === (lab.labAssociate?.id ?? '') && ins === (lab.instructor?.id ?? '');

  const openEdit = () => {
    setLa(lab.labAssociate?.id ?? '');
    setIns(lab.instructor?.id ?? '');
    cmd.reset();
    setStep('edit');
  };

  const close = () => {
    setStep('closed');
    cmd.reset();
  };

  return (
    <>
      <Button size="sm" icon={UserCog} onClick={openEdit}>
        Change staff
      </Button>
      <Modal
        open={step !== 'closed'}
        onClose={close}
        variant={step === 'edit' ? 'drawer' : 'dialog'}
        size={step === 'edit' ? 'lg' : 'md'}
        title={step === 'edit' ? `Staff for ${lab.name}` : 'Change the lab’s staff?'}
        description={
          step === 'edit'
            ? `Assign or update the ${labManagerLabel} and Instructor for this lab.`
            : 'Review the staff and responsibility changes before saving.'
        }
        dismissible={!cmd.pending}
        footer={
          step === 'edit' ? (
            <>
              <Button onClick={close}>Cancel</Button>
              <Button variant="primary" disabled={unchanged} onClick={() => setStep('confirm')}>
                Review change
              </Button>
            </>
          ) : (
            <>
              <Button onClick={() => setStep('edit')} disabled={cmd.pending}>
                Back
              </Button>
              <Button
                variant="primary"
                pending={cmd.pending}
                pendingLabel="Saving…"
                onClick={async () => {
                  const r = await cmd.run(lab.id, {
                    expectedVersion: lab.version,
                    labAssociateId: la || null,
                    instructorId: ins || null,
                  });
                  if (r.ok) {
                    close();
                    toast('Staff updated.');
                    router.refresh();
                  }
                }}
              >
                Save changes
              </Button>
            </>
          )
        }
      >
        {step === 'edit' ? (
          <>
            <Field
              id="assign-la"
              label={labManagerLabel}
              help={`${labManagerLabel}s already looking after another lab can't be chosen.`}
              className="rounded-2xl bg-[#f4f5f1] p-5"
            >
              <Combobox
                id="assign-la"
                aria-describedby="assign-la-help"
                searchable
                searchPlaceholder={`Search ${labManagerLabel}s`}
                value={la}
                onChange={setLa}
                options={[
                  { value: '', label: 'Not assigned' },
                  ...labAssociates.map((p) => {
                    const elsewhere = !!p.assignedLab && p.assignedLab !== lab.name;
                    return {
                      value: p.id,
                      label: p.name,
                      hint: elsewhere ? `Already assigned to ${p.assignedLab}` : undefined,
                      disabled: elsewhere,
                    };
                  }),
                ]}
              />
            </Field>
            <Field
              id="assign-ins"
              label="Instructor"
              className="mb-0! rounded-2xl bg-[#f4f5f1] p-5"
            >
              <Combobox
                id="assign-ins"
                searchable
                searchPlaceholder="Search Instructors"
                value={ins}
                onChange={setIns}
                options={[
                  { value: '', label: 'Not assigned' },
                  ...instructors.map((p) => ({ value: p.id, label: p.name })),
                ]}
              />
            </Field>
          </>
        ) : (
          <>
            <CommandErrorBanner error={cmd.error} className="mb-3" />
            <p className="text-sm text-ink-2">These changes apply to {lab.name} immediately.</p>
            <ChangeSummary
              rows={[
                [
                  labManagerLabel,
                  <Change
                    key="la"
                    from={lab.labAssociate?.name ?? 'Not assigned'}
                    to={nameOf(labAssociates, la)}
                  />,
                ],
                [
                  'Instructor',
                  <Change
                    key="ins"
                    from={lab.instructor?.name ?? 'Not assigned'}
                    to={nameOf(instructors, ins)}
                  />,
                ],
                [
                  'Items',
                  `If the ${labManagerLabel} changes, everything the current one is responsible for at this lab moves to the new one, with a history line for each. Removing a ${labManagerLabel} without a replacement moves nothing.`,
                ],
              ]}
            />
          </>
        )}
      </Modal>
    </>
  );
}
