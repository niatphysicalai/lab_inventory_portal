'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { PersonRef } from '@/contracts';
import { assignLabStaff, deactivateStaff } from '@/data-access/client';
import { units } from '@/client/format';
import { useCommand } from '@/client/use-command';
import { Banner } from '@/components/ui/Banner';
import { Button, LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Change, ChangeSummary } from '@/components/ui/ChangeSummary';
import { Combobox } from '@/components/ui/Combobox';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Field } from '@/components/ui/Field';
import { Stepper } from '@/components/ui/Stepper';
import { useToast } from '@/components/ui/Toast';

/**
 * W10 Replace a Lab Manager. Assigning the new person (PUT /labs/:id/staff) also moves everything the old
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
    <div className="dot-board min-w-0 rounded-[24px] p-5 xl:p-8">
      <div className="mx-auto max-w-[760px]">
        <div className="mb-5 rounded-[24px] border border-line bg-surface px-5 py-3 shadow-card [&>ol]:mb-0 [&>ol]:justify-between">
          <Stepper
            steps={['New person', 'Old account', 'Items and tasks', 'Review']}
            current={step}
          />
        </div>
        <Card className="p-6">
          {step === 1 ? (
            <>
              {candidates.length ? (
                <Field
                  id="replace-new"
                  label={`Who replaces ${oldPerson.name} at ${lab.name}?`}
                  help="Only Lab Managers without a lab are listed."
                >
                  <Combobox
                    id="replace-new"
                    aria-describedby="replace-new-help"
                    searchable
                    searchPlaceholder="Search Lab Managers"
                    placeholder="Choose a Lab Manager"
                    value={newId}
                    onChange={setNewId}
                    options={candidates.map((c) => ({ value: c.id, label: c.name }))}
                  />
                </Field>
              ) : (
                <Banner
                  tone="info"
                  title="No unassigned Lab Manager is available."
                  className="mb-4"
                >
                  Add the new Lab Manager in People first, then come back to this page.
                </Banner>
              )}
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
                <LinkButton href="/cm/people">Add a new person in People</LinkButton>
                <Button variant="primary" disabled={!newId} onClick={() => setStep(2)}>
                  Continue
                </Button>
              </div>
            </>
          ) : step === 2 ? (
            <>
              <h2 className="mb-1 text-lg font-semibold text-ink">
                What should happen to {oldPerson.name}&apos;s account?
              </h2>
              <p className="mb-4 text-sm text-ink-2">
                Choose whether to deactivate their portal access once the lab hand-over completes.
              </p>
              <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-brand-surface p-5 transition-colors duration-150 hover:bg-subtle">
                <input
                  type="checkbox"
                  className="mt-0.5 size-4 shrink-0 cursor-pointer accent-ink"
                  checked={deactivateOld}
                  onChange={(e) => setDeactivateOld(e.target.checked)}
                />
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-ink">
                    Deactivate {oldPerson.name}&apos;s account after the hand-over
                  </span>
                  <span className="mt-1 block text-xs text-ink-2">
                    They will be signed out immediately and can&apos;t sign in again. Their name
                    stays in history.
                  </span>
                </span>
              </label>
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
                <Button onClick={() => setStep(1)}>Back</Button>
                <Button variant="primary" onClick={() => setStep(3)}>
                  Continue
                </Button>
              </div>
            </>
          ) : step === 3 ? (
            <>
              <h2 className="mb-3 text-lg font-semibold text-ink">Items and open tasks</h2>
              <Banner tone="info" title={`Items and open tasks move to ${newName}.`}>
                Everything {oldPerson.name} is responsible for at {lab.name} (
                <span className="tabular font-medium text-ink">
                  {units(oldPerson.responsibleUnits)}
                </span>
                ) moves to {newName} in one step, whatever its status, and each move is written to
                the item&apos;s history. Open tasks such as incoming shipments and transfers to ship
                belong to the lab, so {newName} sees them.
              </Banner>
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
                <Button onClick={() => setStep(2)}>Back</Button>
                <Button variant="primary" onClick={() => setStep(4)}>
                  Continue
                </Button>
              </div>
            </>
          ) : (
            <>
              <h2 className="text-lg font-semibold text-ink">Review</h2>
              <p className="mt-1 text-sm text-ink-2">
                Confirm the hand-over details before applying changes.
              </p>
              <ChangeSummary
                rows={[
                  [lab.name, <Change key="la" from={oldPerson.name} to={newName} />],
                  [
                    'Old account',
                    deactivateOld
                      ? `${oldPerson.name} is deactivated`
                      : `${oldPerson.name} stays active, without a lab`,
                  ],
                  [
                    'Items',
                    <span key="items" className="tabular">
                      {units(oldPerson.responsibleUnits)} move from {oldPerson.name} to {newName}
                    </span>,
                  ],
                ]}
              />
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
                <Button onClick={() => setStep(3)}>Back</Button>
                <Button variant="primary" onClick={() => setConfirm(true)}>
                  Replace {oldPerson.name}
                </Button>
              </div>
            </>
          )}
        </Card>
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
        <p className="text-sm text-ink-2">
          <span className="font-medium text-ink">{newName}</span> becomes the Lab Manager of{' '}
          <span className="font-medium text-ink">{lab.name}</span> and becomes responsible for
          everything {oldPerson.name} holds there
          {deactivateOld ? `. ${oldPerson.name}'s account is then deactivated` : ''}.
        </p>
      </ConfirmDialog>
    </div>
  );
}
