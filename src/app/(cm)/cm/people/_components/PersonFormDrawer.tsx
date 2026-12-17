'use client';

import { Pencil, Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { CreatableStaffRole } from '@/contracts';
import { assignLabStaff, createStaff, updateStaff } from '@/data-access/client';
import { useCommand } from '@/client/use-command';
import type { LabOption } from '@/data-access/views';
import { displayRole } from '@/components/copy/labels';
import { Badge } from '@/components/ui/Badge';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { CommandErrorBanner } from '@/components/ui/CommandErrorBanner';
import { Combobox } from '@/components/ui/Combobox';
import { Field, TextInput, describedBy } from '@/components/ui/Field';
import { focusFirstInvalid } from '@/components/ui/FieldError';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/components/ui/cn';
import { TemporaryPasswordDialog } from '@/app/(cm)/cm/people/_components/TemporaryPasswordDialog';

const EMAIL = /^\S+@\S+\.\S+$/;

const ROLE_DESCRIPTIONS: Record<CreatableStaffRole, string> = {
  LAB_ASSOCIATE: 'Manages day-to-day stock, student requests, and audits for one lab.',
  INSTRUCTOR: 'Oversees lab sessions and can be assigned across multiple labs.',
};

/** Add or edit a Lab Manager / Instructor (FR-04; design S-03). Role is fixed after creation (Q-28). */
export function PersonFormDrawer({
  mode,
  person,
  labs,
  trigger = 'button',
}: {
  mode: 'create' | 'edit';
  person?: {
    id: string;
    name: string;
    niatId: string;
    email: string | null;
    role: CreatableStaffRole;
    version: number;
  };
  labs: (LabOption & { version: number })[];
  trigger?: 'button' | 'ghost';
}) {
  const router = useRouter();
  const toast = useToast();
  const [issued, setIssued] = useState<{ name: string; niatId: string; password: string } | null>(
    null,
  );
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(person?.name ?? '');
  const [niatId, setNiatId] = useState(person?.niatId ?? '');
  const [email, setEmail] = useState(person?.email ?? '');
  const [role, setRole] = useState<CreatableStaffRole>(person?.role ?? 'LAB_ASSOCIATE');
  const [labId, setLabId] = useState('');
  const [local, setLocal] = useState<Record<string, string>>({});
  const create = useCommand(createStaff);
  const update = useCommand(updateStaff);
  const assign = useCommand(assignLabStaff);
  const pending = create.pending || update.pending || assign.pending;
  const fieldError = (k: string) => local[k] ?? create.fieldError(k) ?? update.fieldError(k);
  // Lab Manager → only labs without a Lab Manager; Instructor → any lab that is not deactivated.
  const labChoices = labs.filter(
    (l) => l.lifecycle !== 'DEACTIVATED' && (role === 'INSTRUCTOR' || !l.labAssociate),
  );

  const openDrawer = () => {
    if (mode === 'edit' && person) {
      setName(person.name);
      setNiatId(person.niatId);
      setEmail(person.email ?? '');
      setRole(person.role);
    }
    setLocal({});
    create.reset();
    update.reset();
    assign.reset();
    setOpen(true);
  };

  const close = () => {
    setOpen(false);
    setLocal({});
    create.reset();
    update.reset();
    assign.reset();
  };

  const clearLocalError = (key: string) => {
    if (!local[key]) return;
    setLocal((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const submit = async () => {
    const errs: Record<string, string> = {};
    if (!name.trim()) errs.name = 'Enter the person’s name.';
    if (!niatId.trim()) errs.niatId = 'Enter the person’s NIAT ID.';
    if (email.trim() && !EMAIL.test(email.trim())) errs.email = 'Enter a valid email address.';
    setLocal(errs);
    if (Object.keys(errs).length) return focusFirstInvalid();
    const normalizedEmail = email.trim() ? email.trim().toLowerCase() : null;
    if (mode === 'edit' && person) {
      const r = await update.run(person.id, {
        expectedVersion: person.version,
        name: name.trim(),
        niatId: niatId.trim(),
        email: normalizedEmail,
      });
      if (!r.ok) return;
      close();
      toast('Person updated.');
      router.refresh();
      return;
    }
    const r = await create.run({
      name: name.trim(),
      niatId: niatId.trim(),
      email: normalizedEmail,
      role,
    });
    if (!r.ok) return;
    if (r.data.temporaryPassword)
      setIssued({
        name: r.data.staff.name,
        niatId: r.data.staff.niatId,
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
    setNiatId('');
    setEmail('');
    setLabId('');
    toast(`${r.data.staff.name} added.`);
    router.refresh();
  };

  return (
    <>
      <TemporaryPasswordDialog issued={issued} onClose={() => setIssued(null)} />
      {mode === 'create' ? (
        <Button variant="primary" icon={Plus} onClick={openDrawer}>
          Add person
        </Button>
      ) : (
        <Button
          variant={trigger === 'ghost' ? 'ghost' : 'secondary'}
          size={trigger === 'ghost' ? 'sm' : 'md'}
          icon={trigger === 'ghost' ? undefined : Pencil}
          onClick={openDrawer}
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
        description={
          mode === 'create'
            ? 'Create a Lab Manager or Instructor account.'
            : 'Update this person’s name, NIAT ID, or email.'
        }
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

        <Field id="person-name" label="Full name" error={fieldError('name')}>
          <TextInput
            {...describedBy('person-name', fieldError('name'))}
            autoComplete="name"
            placeholder="e.g. Priya Sharma"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              clearLocalError('name');
            }}
          />
        </Field>

        <Field
          id="person-niat-id"
          label="NIAT ID"
          error={fieldError('niatId')}
          help="Each NIAT ID can be used once. They sign in with this ID."
        >
          <TextInput
            {...describedBy('person-niat-id', fieldError('niatId'), true)}
            autoComplete="username"
            placeholder="e.g. N24H01B0001"
            value={niatId}
            onChange={(e) => {
              setNiatId(e.target.value);
              clearLocalError('niatId');
            }}
          />
        </Field>

        <Field
          id="person-email"
          label="Email address"
          optional
          error={fieldError('email')}
          help="Optional contact email."
        >
          <TextInput
            {...describedBy('person-email', fieldError('email'), true)}
            type="email"
            autoComplete="email"
            placeholder="name@nxtwave.tech"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              clearLocalError('email');
            }}
          />
        </Field>

        {mode === 'create' ? (
          <>
            <fieldset className="mb-4 min-w-0">
              <legend className="mb-2 text-sm font-medium text-ink">Role</legend>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {(['LAB_ASSOCIATE', 'INSTRUCTOR'] as const).map((r) => {
                  const selected = role === r;
                  return (
                    <label
                      key={r}
                      className={cn(
                        'flex cursor-pointer items-start gap-2.5 rounded-md border p-3 transition-colors duration-150',
                        selected
                          ? 'border-accent bg-accent-subtle/60'
                          : 'border-line bg-surface hover:border-line-strong hover:bg-subtle/40',
                      )}
                    >
                      <input
                        type="radio"
                        name="role"
                        value={r}
                        checked={selected}
                        onChange={() => {
                          setRole(r);
                          setLabId('');
                        }}
                        className="mt-0.5 size-4 shrink-0 cursor-pointer accent-accent"
                      />
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-brand-navy">
                          {displayRole(r)}
                        </span>
                        <span className="mt-0.5 block text-xs text-ink-2">
                          {ROLE_DESCRIPTIONS[r]}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <Field
              id="person-lab"
              label="Assign to lab"
              optional
              help={
                role === 'LAB_ASSOCIATE'
                  ? 'Only labs without a Lab Manager are listed.'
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
              New accounts start with the default password <strong>nxtwave</strong>. On their first
              sign-in, they will be prompted to set their own password (or keep the default).
            </Banner>
          </>
        ) : person ? (
          <div className="rounded-md border border-line bg-subtle/60 px-3.5 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-ink-2">Role</span>
              <Badge tone={person.role === 'LAB_ASSOCIATE' ? 'info' : 'neutral'}>
                {displayRole(person.role)}
              </Badge>
            </div>
            <p className="mt-1.5 text-xs text-ink-3">
              The role can&apos;t be changed after the account is created.
            </p>
          </div>
        ) : null}
      </Modal>
    </>
  );
}
