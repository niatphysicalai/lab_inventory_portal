'use client';

import { Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { CreatableStaffRole } from '@/contracts';
import { assignLabStaff, createStaff, updateStaff } from '@/data-access/client';
import { useCommand } from '@/client/use-command';
import type { LabOption } from '@/data-access/views';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { CommandErrorBanner } from '@/components/ui/CommandErrorBanner';
import { Combobox } from '@/components/ui/Combobox';
import { Field, TextInput, describedBy } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { TemporaryPasswordDialog } from '@/app/(cm)/cm/people/_components/TemporaryPasswordDialog';
import { focusFirstInvalid } from '@/components/ui/FieldError';

const EMAIL = /^\S+@\S+\.\S+$/;

/** Add or edit a Lab Associate / Instructor (FR-04; design S-03). Role is fixed after creation (Q-28). */
export function PersonFormDrawer({
  mode,
  person,
  labs,
  trigger = 'button',
}: {
  mode: 'create' | 'edit';
  person?: { id: string; name: string; email: string; role: CreatableStaffRole; version: number };
  labs: (LabOption & { version: number })[];
  trigger?: 'button' | 'ghost';
}) {
  const router = useRouter();
  const toast = useToast();
  const [issued, setIssued] = useState<{ name: string; email: string; password: string } | null>(
    null,
  );
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(person?.name ?? '');
  const [email, setEmail] = useState(person?.email ?? '');
  const [role, setRole] = useState<CreatableStaffRole>(person?.role ?? 'LAB_ASSOCIATE');
  const [labId, setLabId] = useState('');
  const [local, setLocal] = useState<Record<string, string>>({});
  const create = useCommand(createStaff);
  const update = useCommand(updateStaff);
  const assign = useCommand(assignLabStaff);
  const pending = create.pending || update.pending || assign.pending;
  const fieldError = (k: string) => local[k] ?? create.fieldError(k) ?? update.fieldError(k);
  // LA → only labs without a Lab Associate; Instructor → any lab that is not deactivated.
  const labChoices = labs.filter(
    (l) => l.lifecycle !== 'DEACTIVATED' && (role === 'INSTRUCTOR' || !l.labAssociate),
  );

  const close = () => {
    setOpen(false);
    setLocal({});
    create.reset();
    update.reset();
    assign.reset();
  };

  const submit = async () => {
    const errs: Record<string, string> = {};
    if (!name.trim()) errs.name = 'Enter the person’s name.';
    if (!EMAIL.test(email.trim())) errs.email = 'Enter a valid email address.';
    setLocal(errs);
    if (Object.keys(errs).length) return focusFirstInvalid();
    if (mode === 'edit' && person) {
      const r = await update.run(person.id, {
        expectedVersion: person.version,
        name: name.trim(),
        email: email.trim().toLowerCase(),
      });
      if (!r.ok) return;
      close();
      toast('Person updated.');
      router.refresh();
      return;
    }
    const r = await create.run({ name: name.trim(), email: email.trim().toLowerCase(), role });
    if (!r.ok) return;
    // Q-17: the one-time temporary password is shown once, after the drawer closes.
    if (r.data.temporaryPassword)
      setIssued({
        name: r.data.staff.name,
        email: r.data.staff.email,
        password: r.data.temporaryPassword,
      });
    const lab = labs.find((l) => l.id === labId);
    if (lab) {
      const a = await assign.run(lab.id, {
        expectedVersion: lab.version,
        labAssociateId: role === 'LAB_ASSOCIATE' ? r.data.staff.id : (lab.labAssociate?.id ?? null),
        instructorId: role === 'INSTRUCTOR' ? r.data.staff.id : (lab.instructor?.id ?? null),
      });
      if (!a.ok) {
        toast(`${r.data.staff.name} was added, but could not be assigned to ${lab.name}.`);
        router.refresh();
        return;
      }
    }
    close();
    setName('');
    setEmail('');
    setLabId('');
    toast(`${r.data.staff.name} added.`);
    router.refresh();
  };

  return (
    <>
      <TemporaryPasswordDialog issued={issued} onClose={() => setIssued(null)} />
      {mode === 'create' ? (
        <Button variant="primary" icon={Plus} onClick={() => setOpen(true)}>
          Add person
        </Button>
      ) : (
        <Button
          variant={trigger === 'ghost' ? 'ghost' : 'secondary'}
          size={trigger === 'ghost' ? 'sm' : 'md'}
          onClick={() => setOpen(true)}
        >
          Edit
        </Button>
      )}
      <Modal
        open={open}
        onClose={close}
        variant="drawer"
        size="lg"
        title={mode === 'create' ? 'Add person' : `Edit ${person?.name}`}
        dismissible={!pending}
        footer={
          <>
            <Button onClick={close} disabled={pending}>
              Cancel
            </Button>
            <Button variant="primary" onClick={submit} pending={pending} pendingLabel="Saving…">
              {mode === 'create' ? 'Add person' : 'Save changes'}
            </Button>
          </>
        }
      >
        <CommandErrorBanner error={create.error ?? update.error ?? assign.error} className="mb-4" />
        <Field id="person-name" label="Name" error={fieldError('name')}>
          <TextInput
            {...describedBy('person-name', fieldError('name'))}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <Field
          id="person-email"
          label="Email"
          error={fieldError('email')}
          help="Each email can be used once. They sign in with it."
        >
          <TextInput
            {...describedBy('person-email', fieldError('email'), true)}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
        {mode === 'create' ? (
          <>
            <fieldset className="mb-4">
              <legend className="mb-1.5 text-sm font-medium">Role</legend>
              {(['LAB_ASSOCIATE', 'INSTRUCTOR'] as const).map((r) => (
                <label key={r} className="mt-1 flex items-center gap-2">
                  <input
                    type="radio"
                    name="role"
                    value={r}
                    checked={role === r}
                    onChange={() => {
                      setRole(r);
                      setLabId('');
                    }}
                    className="accent-accent"
                  />
                  {r === 'LAB_ASSOCIATE' ? 'Lab Associate' : 'Instructor'}
                </label>
              ))}
            </fieldset>
            <Field
              id="person-lab"
              label="Assign to lab"
              optional
              help={
                role === 'LAB_ASSOCIATE'
                  ? 'Only labs without a Lab Associate are listed.'
                  : 'An Instructor can look after several labs.'
              }
            >
              <Combobox
                id="person-lab"
                aria-describedby="person-lab-help"
                searchable
                searchPlaceholder="Search labs"
                value={labId}
                onChange={setLabId}
                options={[
                  { value: '', label: 'Assign later' },
                  ...labChoices.map((l) => ({
                    value: l.id,
                    label: l.name,
                    hint:
                      role === 'INSTRUCTOR' && l.instructor
                        ? `Replaces ${l.instructor.name}`
                        : l.collegeName,
                  })),
                ]}
              />
            </Field>
            <Banner tone="info" title="Sign-in details">
              After you add them, the portal shows a temporary password once. Give it to them in
              person; they choose their own the first time they sign in.
            </Banner>
          </>
        ) : (
          <p className="text-sm text-ink-2">
            The role can&apos;t be changed after the account is created.
          </p>
        )}
      </Modal>
    </>
  );
}
