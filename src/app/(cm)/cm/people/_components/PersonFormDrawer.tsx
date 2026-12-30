'use client';

import { Check, Pencil, Plus, Search, X } from 'lucide-react';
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
  const [selectedLabIds, setSelectedLabIds] = useState<string[]>([]);
  const [labSearch, setLabSearch] = useState('');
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
  const labQuery = labSearch.trim().toLowerCase();
  const filteredInstructorLabs = labChoices.filter(
    (l) =>
      !labQuery ||
      l.name.toLowerCase().includes(labQuery) ||
      l.collegeName.toLowerCase().includes(labQuery) ||
      (l.instructor?.name.toLowerCase().includes(labQuery) ?? false),
  );

  const toggleInstructorLab = (id: string) => {
    setSelectedLabIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const openDrawer = () => {
    if (mode === 'edit' && person) {
      setName(person.name);
      setNiatId(person.niatId);
      setEmail(person.email ?? '');
      setRole(person.role);
      setSelectedLabIds(
        person.role === 'INSTRUCTOR'
          ? labs.filter((l) => l.instructor?.id === person.id).map((l) => l.id)
          : [],
      );
    } else {
      setSelectedLabIds([]);
      setLabId('');
    }
    setLabSearch('');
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

      if (person.role === 'INSTRUCTOR') {
        const before = new Set(labs.filter((l) => l.instructor?.id === person.id).map((l) => l.id));
        const after = new Set(selectedLabIds);
        const failedLabs: string[] = [];
        for (const lab of labs) {
          const wasAssigned = before.has(lab.id);
          const nowAssigned = after.has(lab.id);
          if (wasAssigned === nowAssigned) continue;
          const a = await assign.run(lab.id, {
            expectedVersion: lab.version,
            labAssociateId: lab.labAssociate?.id ?? null,
            instructorId: nowAssigned ? person.id : null,
          });
          if (!a.ok) failedLabs.push(lab.name);
        }
        if (failedLabs.length > 0) {
          toast(`Profile saved, but lab assignment failed for: ${failedLabs.join(', ')}.`);
          router.refresh();
          return;
        }
      }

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

    const targetLabIds = role === 'INSTRUCTOR' ? selectedLabIds : labId ? [labId] : [];
    const failedLabs: string[] = [];
    for (const id of targetLabIds) {
      const lab = labs.find((l) => l.id === id);
      if (!lab) continue;
      const a = await assign.run(lab.id, {
        expectedVersion: lab.version,
        labAssociateId: role === 'LAB_ASSOCIATE' ? r.data.staff.id : (lab.labAssociate?.id ?? null),
        instructorId: role === 'INSTRUCTOR' ? r.data.staff.id : (lab.instructor?.id ?? null),
      });
      if (!a.ok) failedLabs.push(lab.name);
    }
    if (failedLabs.length > 0) {
      toast(
        `${r.data.staff.name} was added, but could not be assigned to: ${failedLabs.join(', ')}.`,
      );
      router.refresh();
      return;
    }

    close();
    setName('');
    setNiatId('');
    setEmail('');
    setLabId('');
    setSelectedLabIds([]);
    setLabSearch('');
    toast(
      targetLabIds.length > 1
        ? `${r.data.staff.name} added and assigned to ${targetLabIds.length} labs.`
        : `${r.data.staff.name} added.`,
    );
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
            <fieldset className="mb-5 min-w-0">
              <legend className="mb-2 text-sm font-medium text-ink">Role</legend>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {(['LAB_ASSOCIATE', 'INSTRUCTOR'] as const).map((r) => {
                  const selected = role === r;
                  return (
                    <label
                      key={r}
                      className={cn(
                        'group/role flex cursor-pointer items-start gap-3 rounded-2xl p-4 transition-colors duration-150',
                        selected ? 'bg-apricot' : 'bg-brand-surface hover:bg-subtle',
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
                          setSelectedLabIds([]);
                          setLabSearch('');
                        }}
                        className="mt-0.5 size-4 shrink-0 cursor-pointer accent-ink"
                      />
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-ink">
                          {displayRole(r)}
                        </span>
                        <span className="mt-1 block text-xs text-ink-2 group-has-checked/role:text-ink">
                          {ROLE_DESCRIPTIONS[r]}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            {role === 'LAB_ASSOCIATE' ? (
              <Field
                id="person-lab"
                label="Assign to lab"
                optional
                help="Only labs without a Lab Manager are listed."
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
                      hint: l.collegeName,
                    })),
                  ]}
                />
              </Field>
            ) : (
              <div className="mb-5">
                <div className="mb-1.5 flex items-baseline justify-between gap-2">
                  <label htmlFor="instructor-lab-search" className="text-sm font-medium text-ink">
                    Assign to labs <span className="font-normal text-ink-3">(Optional)</span>
                  </label>
                  {selectedLabIds.length > 0 ? (
                    <span className="text-xs font-medium text-ink-2">
                      {selectedLabIds.length} {selectedLabIds.length === 1 ? 'lab' : 'labs'}{' '}
                      selected
                    </span>
                  ) : null}
                </div>

                {selectedLabIds.length > 0 ? (
                  <div className="mb-2.5 flex flex-wrap gap-1.5">
                    {selectedLabIds.map((id) => {
                      const lab = labs.find((l) => l.id === id);
                      if (!lab) return null;
                      return (
                        <span
                          key={id}
                          className="inline-flex items-center gap-1 rounded-full border border-line-strong bg-[#fdf1d6] py-1 pr-1.5 pl-3 text-xs font-medium text-ink"
                        >
                          {lab.name}
                          <button
                            type="button"
                            aria-label={`Remove ${lab.name}`}
                            onClick={() => toggleInstructorLab(id)}
                            className="grid size-4 cursor-pointer place-items-center rounded-full text-ink-2 transition-colors hover:bg-black/10 hover:text-ink"
                          >
                            <X aria-hidden size={11} strokeWidth={2.25} />
                          </button>
                        </span>
                      );
                    })}
                  </div>
                ) : null}

                <div className="overflow-hidden rounded-2xl border border-line-strong bg-surface">
                  <div className="relative border-b border-line px-3 py-2">
                    <Search
                      aria-hidden
                      size={14}
                      strokeWidth={1.75}
                      className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-3"
                    />
                    <input
                      id="instructor-lab-search"
                      type="search"
                      value={labSearch}
                      onChange={(e) => setLabSearch(e.target.value)}
                      placeholder="Search labs…"
                      className="w-full bg-transparent py-0.5 pr-2 pl-6 text-sm text-ink placeholder:text-ink-3 focus:outline-none"
                    />
                  </div>
                  <div
                    role="group"
                    aria-label="Assign to labs"
                    className="max-h-52 space-y-0.5 overflow-y-auto p-1.5"
                  >
                    {filteredInstructorLabs.length > 0 ? (
                      filteredInstructorLabs.map((l) => {
                        const checked = selectedLabIds.includes(l.id);
                        return (
                          <label
                            key={l.id}
                            className={cn(
                              'flex cursor-pointer items-start gap-2.5 rounded-xl px-3 py-2 transition-colors duration-100',
                              checked ? 'bg-sky-soft/60' : 'hover:bg-subtle',
                            )}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleInstructorLab(l.id)}
                              className="sr-only"
                            />
                            <span
                              aria-hidden
                              className={cn(
                                'mt-0.5 grid size-4 shrink-0 place-items-center rounded border transition-colors',
                                checked
                                  ? 'border-ink bg-ink text-white'
                                  : 'border-line-strong bg-surface',
                              )}
                            >
                              {checked ? <Check size={11} strokeWidth={2.75} /> : null}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-medium text-ink">{l.name}</span>
                              <span className="block text-xs text-ink-2">
                                {l.instructor ? `Replaces ${l.instructor.name}` : l.collegeName}
                              </span>
                            </span>
                          </label>
                        );
                      })
                    ) : (
                      <p className="px-3 py-4 text-center text-xs text-ink-3">No matching labs.</p>
                    )}
                  </div>
                </div>
                <p className="mt-1.5 text-xs text-ink-3">
                  Select one or more campuses. Leave unchecked to assign later.
                </p>
              </div>
            )}

            <Banner tone="info" title="Sign-in details">
              New accounts start with the default password <strong>nxtwave</strong>. They can sign
              in immediately and update their password anytime in Account security.
            </Banner>
          </>
        ) : person ? (
          <>
            {person.role === 'INSTRUCTOR' ? (
              <div className="mb-5">
                <div className="mb-1.5 flex items-baseline justify-between gap-2">
                  <label
                    htmlFor="instructor-edit-lab-search"
                    className="text-sm font-medium text-ink"
                  >
                    Assigned labs <span className="font-normal text-ink-3">(Optional)</span>
                  </label>
                  <span className="text-xs font-medium text-ink-2">
                    {selectedLabIds.length} {selectedLabIds.length === 1 ? 'lab' : 'labs'} selected
                  </span>
                </div>

                {selectedLabIds.length > 0 ? (
                  <div className="mb-2.5 flex flex-wrap gap-1.5">
                    {selectedLabIds.map((id) => {
                      const lab = labs.find((l) => l.id === id);
                      if (!lab) return null;
                      return (
                        <span
                          key={id}
                          className="inline-flex items-center gap-1 rounded-full border border-line-strong bg-[#fdf1d6] py-1 pr-1.5 pl-3 text-xs font-medium text-ink"
                        >
                          {lab.name}
                          <button
                            type="button"
                            aria-label={`Remove ${lab.name}`}
                            onClick={() => toggleInstructorLab(id)}
                            className="grid size-4 cursor-pointer place-items-center rounded-full text-ink-2 transition-colors hover:bg-black/10 hover:text-ink"
                          >
                            <X aria-hidden size={11} strokeWidth={2.25} />
                          </button>
                        </span>
                      );
                    })}
                  </div>
                ) : null}

                <div className="overflow-hidden rounded-2xl border border-line-strong bg-surface">
                  <div className="relative border-b border-line px-3 py-2">
                    <Search
                      aria-hidden
                      size={14}
                      strokeWidth={1.75}
                      className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-3"
                    />
                    <input
                      id="instructor-edit-lab-search"
                      type="search"
                      value={labSearch}
                      onChange={(e) => setLabSearch(e.target.value)}
                      placeholder="Search labs…"
                      className="w-full bg-transparent py-0.5 pr-2 pl-6 text-sm text-ink placeholder:text-ink-3 focus:outline-none"
                    />
                  </div>
                  <div
                    role="group"
                    aria-label="Assigned labs"
                    className="max-h-52 space-y-0.5 overflow-y-auto p-1.5"
                  >
                    {filteredInstructorLabs.length > 0 ? (
                      filteredInstructorLabs.map((l) => {
                        const checked = selectedLabIds.includes(l.id);
                        const otherInstructor =
                          l.instructor && l.instructor.id !== person.id ? l.instructor.name : null;
                        return (
                          <label
                            key={l.id}
                            className={cn(
                              'flex cursor-pointer items-start gap-2.5 rounded-xl px-3 py-2 transition-colors duration-100',
                              checked ? 'bg-sky-soft/60' : 'hover:bg-subtle',
                            )}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleInstructorLab(l.id)}
                              className="sr-only"
                            />
                            <span
                              aria-hidden
                              className={cn(
                                'mt-0.5 grid size-4 shrink-0 place-items-center rounded border transition-colors',
                                checked
                                  ? 'border-ink bg-ink text-white'
                                  : 'border-line-strong bg-surface',
                              )}
                            >
                              {checked ? <Check size={11} strokeWidth={2.75} /> : null}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-medium text-ink">{l.name}</span>
                              <span className="block text-xs text-ink-2">
                                {otherInstructor
                                  ? `Replaces ${otherInstructor}`
                                  : l.instructor?.id === person.id
                                    ? 'Currently assigned'
                                    : l.collegeName}
                              </span>
                            </span>
                          </label>
                        );
                      })
                    ) : (
                      <p className="px-3 py-4 text-center text-xs text-ink-3">No matching labs.</p>
                    )}
                  </div>
                </div>
                <p className="mt-1.5 text-xs text-ink-3">
                  Check or uncheck campuses to update this Instructor&apos;s assigned labs.
                </p>
              </div>
            ) : null}

            <div className="rounded-2xl bg-brand-surface p-5">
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
          </>
        ) : null}
      </Modal>
    </>
  );
}
