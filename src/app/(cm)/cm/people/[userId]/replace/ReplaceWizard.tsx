'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { PersonRef } from '@/contracts';
import { assignLabStaff, deactivateStaff } from '@/data-access/client';
import { units } from '@/client/format';
import { useCommand } from '@/client/use-command';
import { Banner } from '@/components/ui/Banner';
import { Button, LinkButton } from '@/components/ui/Button';
import { Change, ChangeSummary } from '@/components/ui/ChangeSummary';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Field, Select } from '@/components/ui/Field';
import { Stepper } from '@/components/ui/Stepper';
import { useToast } from '@/components/ui/Toast';

/**
 * W10 Replace a Lab Associate. Assigning the new person (PUT /labs/:id/staff) also moves everything the old
 * one holds for the lab, with a history line each (Q-12 decision 2026-12-02); then the old account may be
 * deactivated.
 */
export function ReplaceWizard({
  oldPerson,
  lab,
  candidates,
}: {
  oldPerson: { id: string; name: string; version: number; responsibleUnits: number };
  lab: { id: string; name: string; version: number; instructorId: string | null };
  candidates: PersonRef[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [step, setStep] = useState(1);
  const [newId, setNewId] = useState('');
  const [deactivateOld, setDeactivateOld] = useState(true);
  const [confirm, setConfirm] = useState(false);
  const assign = useCommand(assignLabStaff);
  const deactivate = useCommand(deactivateStaff);
  const newName = candidates.find((c) => c.id === newId)?.name ?? '';
  const pending = assign.pending || deactivate.pending;

  return (
    <div className="max-w-[720px]">
      <Stepper steps={['New person', 'Old account', 'Items and tasks', 'Review']} current={step} />
      <div className="rounded-md border border-line bg-surface p-5">
        {step === 1 ? (
          <>
            {candidates.length ? (
              <Field
                id="replace-new"
                label={`Who replaces ${oldPerson.name} at ${lab.name}?`}
                help="Only Lab Associates without a lab are listed."
              >
                <Select
                  id="replace-new"
                  aria-describedby="replace-new-help"
                  value={newId}
                  onChange={(e) => setNewId(e.target.value)}
                >
                  <option value="">Choose a person</option>
                  {candidates.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </Field>
            ) : (
              <Banner
                tone="info"
                title="No unassigned Lab Associate is available."
                className="mb-4"
              >
                Add the new person in People first, then come back to this page.
              </Banner>
            )}
            <div className="flex justify-between">
              <LinkButton href="/cm/people">Add a new person in People</LinkButton>
              <Button variant="primary" disabled={!newId} onClick={() => setStep(2)}>
                Continue
              </Button>
            </div>
          </>
        ) : step === 2 ? (
          <>
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                className="mt-1 accent-accent"
                checked={deactivateOld}
                onChange={(e) => setDeactivateOld(e.target.checked)}
              />
              <span>
                Deactivate {oldPerson.name}&apos;s account after the hand-over
                <span className="block text-sm text-ink-3">
                  They will be signed out and can&apos;t sign in again. Their name stays in history.
                </span>
              </span>
            </label>
            <div className="mt-5 flex justify-between">
              <Button onClick={() => setStep(1)}>Back</Button>
              <Button variant="primary" onClick={() => setStep(3)}>
                Continue
              </Button>
            </div>
          </>
        ) : step === 3 ? (
          <>
            <Banner tone="info" title={`Items and open tasks move to ${newName}.`}>
              Everything {oldPerson.name} is responsible for at {lab.name} (
              {units(oldPerson.responsibleUnits)}) moves to {newName} in one step, whatever its
              status, and each move is written to the item&apos;s history. Open tasks such as
              incoming shipments and transfers to ship belong to the lab, so {newName} sees them.
            </Banner>
            <div className="mt-5 flex justify-between">
              <Button onClick={() => setStep(2)}>Back</Button>
              <Button variant="primary" onClick={() => setStep(4)}>
                Continue
              </Button>
            </div>
          </>
        ) : (
          <>
            <h2 className="text-lg font-semibold">Review</h2>
            <ChangeSummary
              rows={[
                [`${lab.name}`, <Change key="la" from={oldPerson.name} to={newName} />],
                [
                  'Old account',
                  deactivateOld
                    ? `${oldPerson.name} is deactivated`
                    : `${oldPerson.name} stays active, without a lab`,
                ],
                [
                  'Items',
                  `${units(oldPerson.responsibleUnits)} move from ${oldPerson.name} to ${newName}`,
                ],
              ]}
            />
            <div className="mt-5 flex justify-between">
              <Button onClick={() => setStep(3)}>Back</Button>
              <Button variant="primary" onClick={() => setConfirm(true)}>
                Replace {oldPerson.name}
              </Button>
            </div>
          </>
        )}
      </div>
      <ConfirmDialog
        open={confirm}
        onClose={() => {
          setConfirm(false);
          assign.reset();
          deactivate.reset();
        }}
        title={`Replace ${oldPerson.name} with ${newName}?`}
        confirmLabel="Replace"
        pendingLabel="Replacing…"
        pending={pending}
        error={assign.error ?? deactivate.error}
        onConfirm={async () => {
          const a = await assign.run(lab.id, {
            expectedVersion: lab.version,
            labAssociateId: newId,
            instructorId: lab.instructorId,
          });
          if (!a.ok) return;
          if (deactivateOld) {
            const d = await deactivate.run(oldPerson.id, { expectedVersion: oldPerson.version });
            if (!d.ok) {
              toast(
                `${newName} now looks after ${lab.name}, but ${oldPerson.name} could not be deactivated.`,
              );
              router.push(`/cm/people/${oldPerson.id}`);
              return;
            }
          }
          toast(`${newName} now looks after ${lab.name}.`);
          router.push(`/cm/labs/${lab.id}?tab=staff`);
        }}
      >
        <p>
          {newName} becomes the Lab Associate of {lab.name} and becomes responsible for everything{' '}
          {oldPerson.name} holds there
          {deactivateOld ? `. ${oldPerson.name}'s account is then deactivated` : ''}.
        </p>
      </ConfirmDialog>
    </div>
  );
}
