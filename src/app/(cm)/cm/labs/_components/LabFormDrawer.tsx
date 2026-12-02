'use client';

import { Plus } from 'lucide-react';

import { useRouter } from 'next/navigation';

import { useState } from 'react';

import type { PersonRef } from '@/contracts';

import { assignLabStaff, createLab, updateLab } from '@/data-access/client';

import { useCommand } from '@/client/use-command';

import { Button } from '@/components/ui/Button';

import { CommandErrorBanner } from '@/components/ui/CommandErrorBanner';

import { Combobox } from '@/components/ui/Combobox';

import { Field, TextInput, describedBy } from '@/components/ui/Field';

import { Modal } from '@/components/ui/Modal';

import { useToast } from '@/components/ui/Toast';

import { focusFirstInvalid } from '@/components/ui/FieldError';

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

  const set = (k: keyof typeof values) => (e: { target: { value: string } }) =>
    setValues((v) => ({ ...v, [k]: e.target.value }));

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
        <Button variant="primary" icon={Plus} onClick={() => setOpen(true)}>
          Create lab
        </Button>
      ) : (
        <Button onClick={() => setOpen(true)}>Edit</Button>
      )}

      <Modal
        open={open}

        onClose={close}

        variant="drawer"

        size="lg"

        title={mode === 'create' ? 'Create lab' : 'Edit lab'}

        dismissible={!pending}

        footer={
          <>
            <Button onClick={close} disabled={pending}>
              Cancel
            </Button>

            <Button
              variant="primary"

              onClick={submit}

              pending={pending}

              pendingLabel={mode === 'create' ? 'Creating…' : 'Saving…'}
            >
              {mode === 'create' ? 'Create lab' : 'Save changes'}
            </Button>
          </>
        }
      >
        <CommandErrorBanner error={error} className="mb-4" />

        <Field id="lab-name" label="Lab name" error={fieldError('name')}>
          <TextInput
            {...describedBy('lab-name', fieldError('name'))}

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

            value={values.collegeName}

            onChange={set('collegeName')}
          />
        </Field>

        <Field id="lab-location" label="Location" error={fieldError('location')}>
          <TextInput
            {...describedBy('lab-location', fieldError('location'))}

            value={values.location}

            onChange={set('location')}
          />
        </Field>

        {mode === 'create' ? (
          <>
            <Field
              id="lab-la"

              label="Lab Associate"

              optional

              help="Each Lab Associate looks after one lab."
            >
              <Combobox
                {...describedBy('lab-la', undefined, true)}

                aria-describedby="lab-la-help"

                searchable

                searchPlaceholder="Search Lab Associates"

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

            <Field id="lab-instructor" label="Instructor" optional>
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
          </>
        ) : null}
      </Modal>
    </>
  );
}
