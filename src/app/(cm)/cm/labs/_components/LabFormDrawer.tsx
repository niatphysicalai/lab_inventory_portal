'use client';

import { Building2, Pencil, Plus, UserCog } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useId, useState } from 'react';
import type { PersonRef } from '@/contracts';
import { assignLabStaff, createLab, updateLab } from '@/data-access/client';
import { useCommand } from '@/client/use-command';
import { displayRole } from '@/components/copy/labels';
import { Button } from '@/components/ui/Button';
import { CommandErrorBanner } from '@/components/ui/CommandErrorBanner';
import { Combobox } from '@/components/ui/Combobox';
import { Field, TextInput, describedBy } from '@/components/ui/Field';
import { focusFirstInvalid } from '@/components/ui/FieldError';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';

export interface StaffOption extends PersonRef {
  assignedLab: string | null;
}

interface LabValues {
  id: string;
  version: number;
  name: string;
  collegeName: string;
  location: string;
}

/** Create lab (S-02a) or edit its details. Staff assignment on create is optional; editing staff uses AssignStaffDrawer. */
export function LabFormDrawer({
  mode,
  lab,
  labAssociates = [],
  instructors = [],
}: {
  mode: 'create' | 'edit';
  lab?: LabValues;
  labAssociates?: StaffOption[];
  instructors?: PersonRef[];
}) {
  const router = useRouter();
  const toast = useToast();
  const formId = useId();
  const labManagerLabel = displayRole('LAB_ASSOCIATE');
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState({
    name: lab?.name ?? '',
    collegeName: lab?.collegeName ?? '',
    location: lab?.location ?? '',
    labAssociateId: '',
    instructorId: '',
  });
  const [local, setLocal] = useState<Record<string, string>>({});
  const create = useCommand(createLab);
  const update = useCommand(updateLab);
  const assign = useCommand(assignLabStaff);
  const pending = create.pending || update.pending || assign.pending;
  const error = create.error ?? update.error ?? assign.error;
  const fieldError = (k: string) => local[k] ?? create.fieldError(k) ?? update.fieldError(k);

  const openDrawer = () => {
    setValues({
      name: lab?.name ?? '',
      collegeName: lab?.collegeName ?? '',
      location: lab?.location ?? '',
      labAssociateId: '',
      instructorId: '',
    });
    setLocal({});
    create.reset();
    update.reset();
    assign.reset();
    setOpen(true);
  };

  const set = (k: keyof typeof values) => (e: { target: { value: string } }) => {
    const nextVal = e.target.value;
    setValues((v) => ({ ...v, [k]: nextVal }));
    setLocal((prev) => {
      if (!prev[k]) return prev;
      const next = { ...prev };
      delete next[k];
      return next;
    });
  };

  const close = () => {
    setOpen(false);
    setLocal({});
    create.reset();
    update.reset();
    assign.reset();
  };

  const submit = async () => {
    const errs: Record<string, string> = {};
    if (!values.name.trim()) errs.name = 'Enter the lab name.';
    if (!values.collegeName.trim()) errs.collegeName = 'Enter the college name.';
    if (!values.location.trim()) errs.location = 'Enter the location.';
    setLocal(errs);
    if (Object.keys(errs).length) return focusFirstInvalid();

    if (mode === 'create') {
      const created = await create.run({
        name: values.name,
        collegeName: values.collegeName,
        location: values.location,
      });
      if (!created.ok) return;
      if (values.labAssociateId || values.instructorId) {
        const assigned = await assign.run(created.data.id, {
          expectedVersion: created.data.version,
          labAssociateId: values.labAssociateId || null,
          instructorId: values.instructorId || null,
        });
        if (!assigned.ok) {
          toast('Lab created, but the staff could not be assigned.');
          router.push(`/cm/labs/${created.data.id}?tab=staff`);
          return;
        }
      }
      close();
      toast('Lab created.');
      router.push(`/cm/labs/${created.data.id}`);
      return;
    }

    if (!lab) return;
    const updated = await update.run(lab.id, {
      expectedVersion: lab.version,
      name: values.name,
      collegeName: values.collegeName,
      location: values.location,
    });
    if (!updated.ok) return;
    close();
    toast('Lab updated.');
    router.refresh();
  };

  return (
    <>
      {mode === 'create' ? (
        <Button variant="primary" icon={Plus} onClick={openDrawer}>
          Create lab
        </Button>
      ) : (
        <Button icon={Pencil} onClick={openDrawer}>
          Edit
        </Button>
      )}

      <Modal
        open={open}
        onClose={close}
        variant="drawer"
        size="lg"
        title={mode === 'create' ? 'Create lab' : 'Edit lab'}
        description={
          mode === 'create'
            ? 'Set up a campus robotics lab and optionally assign initial staff.'
            : 'Update the campus lab name, college name, or location.'
        }
        dismissible={!pending}
        footer={
          <>
            <Button onClick={close} disabled={pending}>
              Cancel
            </Button>
            <Button
              type="submit"
              form={formId}
              variant="primary"
              pending={pending}
              pendingLabel={mode === 'create' ? 'Creating…' : 'Saving…'}
            >
              {mode === 'create' ? 'Create lab' : 'Save changes'}
            </Button>
          </>
        }
      >
        <form
          id={formId}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <CommandErrorBanner error={error} className="mb-4" />

          <section aria-labelledby={`${formId}-details`} className="rounded-2xl bg-[#f4f5f1] p-5">
            <div className="mb-4 flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-sky text-ink">
                <Building2 aria-hidden size={18} strokeWidth={1.75} />
              </span>
              <h3 id={`${formId}-details`} className="text-base font-semibold text-ink">
                Lab details
              </h3>
            </div>

            <Field id="lab-name" label="Lab name" error={fieldError('name')}>
              <TextInput
                {...describedBy('lab-name', fieldError('name'))}
                placeholder="e.g. Hyderabad Main Robotics Lab"
                value={values.name}
                onChange={set('name')}
              />
            </Field>

            <Field
              id="lab-college-name"
              label="College name"
              error={fieldError('collegeName')}
              help="One lab per college. Students of this college are linked to the lab through NxtWave sign-in."
            >
              <TextInput
                {...describedBy('lab-college-name', fieldError('collegeName'), true)}
                placeholder="e.g. NxtWave Institute of Technology"
                value={values.collegeName}
                onChange={set('collegeName')}
              />
            </Field>

            <Field
              id="lab-location"
              label="Location"
              error={fieldError('location')}
              className="mb-0!"
            >
              <TextInput
                {...describedBy('lab-location', fieldError('location'))}
                placeholder="e.g. Hyderabad, Telangana"
                value={values.location}
                onChange={set('location')}
              />
            </Field>
          </section>

          {mode === 'create' ? (
            <section
              aria-labelledby={`${formId}-staff`}
              className="mt-4 rounded-2xl bg-[#f4f5f1] p-5"
            >
              <div className="mb-4 flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-lilac text-ink">
                  <UserCog aria-hidden size={18} strokeWidth={1.75} />
                </span>
                <div className="min-w-0">
                  <h3 id={`${formId}-staff`} className="text-base font-semibold text-ink">
                    Staff assignment
                  </h3>
                  <p className="mt-0.5 text-xs text-ink-2">
                    Optional now — you can assign or update staff later from the lab&apos;s Staff
                    tab.
                  </p>
                </div>
              </div>

              <Field
                id="lab-la"
                label={labManagerLabel}
                optional
                help={`Each ${labManagerLabel} looks after one lab.`}
              >
                <Combobox
                  {...describedBy('lab-la', undefined, true)}
                  searchable
                  searchPlaceholder={`Search ${labManagerLabel}s`}
                  placeholder="Assign later"
                  value={values.labAssociateId}
                  onChange={(v) => setValues((x) => ({ ...x, labAssociateId: v }))}
                  options={[
                    { value: '', label: 'Assign later' },
                    ...labAssociates.map((p) => ({
                      value: p.id,
                      label: p.name,
                      hint: p.assignedLab ? `Already assigned to ${p.assignedLab}` : undefined,
                      disabled: !!p.assignedLab,
                    })),
                  ]}
                />
              </Field>

              <Field id="lab-instructor" label="Instructor" optional className="mb-0!">
                <Combobox
                  id="lab-instructor"
                  searchable
                  searchPlaceholder="Search Instructors"
                  placeholder="Assign later"
                  value={values.instructorId}
                  onChange={(v) => setValues((x) => ({ ...x, instructorId: v }))}
                  options={[
                    { value: '', label: 'Assign later' },
                    ...instructors.map((p) => ({ value: p.id, label: p.name })),
                  ]}
                />
              </Field>
            </section>
          ) : null}
        </form>
      </Modal>
    </>
  );
}
