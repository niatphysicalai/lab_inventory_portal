'use client';

import { Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { createStudent } from '@/data-access/client';
import { useCommand } from '@/client/use-command';
import type { LabOption } from '@/data-access/views';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { CommandErrorBanner } from '@/components/ui/CommandErrorBanner';
import { Field, Select, TextInput, describedBy } from '@/components/ui/Field';
import { focusFirstInvalid } from '@/components/ui/FieldError';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';

const EMAIL = /^\S+@\S+\.\S+$/;

export function StudentFormDrawer({ labs }: { labs: LabOption[] }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [niatId, setNiatId] = useState('');
  const [labId, setLabId] = useState('');
  const [email, setEmail] = useState('');
  const [local, setLocal] = useState<Record<string, string>>({});
  const cmd = useCommand(createStudent);

  const activeLabs = labs.filter((l) => l.lifecycle !== 'DEACTIVATED');
  const fieldError = (k: string) => local[k] ?? cmd.fieldError(k);

  const close = () => {
    setOpen(false);
    setLocal({});
    cmd.reset();
  };

  const clearErr = (k: string) => {
    if (!local[k]) return;
    setLocal((prev) => {
      const next = { ...prev };
      delete next[k];
      return next;
    });
  };

  const submit = async () => {
    const errs: Record<string, string> = {};
    if (!name.trim()) errs.name = 'Enter the student’s full name.';
    if (!niatId.trim()) errs.niatId = 'Enter the student’s NIAT ID.';
    if (!labId) errs.labId = 'Select a campus lab.';
    if (email.trim() && !EMAIL.test(email.trim())) errs.email = 'Enter a valid email address.';
    setLocal(errs);
    if (Object.keys(errs).length) return focusFirstInvalid();
    const r = await cmd.run({
      name: name.trim(),
      niatId: niatId.trim(),
      labId,
      email: email.trim() ? email.trim().toLowerCase() : null,
    });
    if (!r.ok) return;
    close();
    setName('');
    setNiatId('');
    setLabId('');
    setEmail('');
    toast(`${r.data.student.name} (${r.data.student.niatId}) added with default password nxtwave.`);
    router.refresh();
  };

  return (
    <>
      <Button
        variant="primary"
        icon={Plus}
        onClick={() => {
          setLocal({});
          cmd.reset();
          setOpen(true);
        }}
      >
        Add student
      </Button>
      <Modal
        open={open}
        onClose={close}
        variant="drawer"
        size="lg"
        title="Add student"
        description="Create a student account for NIAT ID sign-in."
        dismissible={!cmd.pending}
        footer={
          <>
            <Button onClick={close} disabled={cmd.pending}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => void submit()}
              pending={cmd.pending}
              pendingLabel="Adding…"
            >
              Add student
            </Button>
          </>
        }
      >
        <CommandErrorBanner error={cmd.error} className="mb-4" />

        <Field id="student-name" label="Full name" error={fieldError('name')}>
          <TextInput
            {...describedBy('student-name', fieldError('name'))}
            placeholder="e.g. Divya Sinha"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              clearErr('name');
            }}
          />
        </Field>

        <Field
          id="student-niat-id"
          label="NIAT ID"
          error={fieldError('niatId')}
          help="Each NIAT ID can be used once. They sign in with this ID."
        >
          <TextInput
            {...describedBy('student-niat-id', fieldError('niatId'), true)}
            placeholder="e.g. N24H01B0042"
            value={niatId}
            onChange={(e) => {
              setNiatId(e.target.value);
              clearErr('niatId');
            }}
          />
        </Field>

        <Field id="student-lab" label="Campus lab" error={fieldError('labId')}>
          <Select
            {...describedBy('student-lab', fieldError('labId'))}
            value={labId}
            onChange={(e) => {
              setLabId(e.target.value);
              clearErr('labId');
            }}
          >
            <option value="">Select campus lab…</option>
            {activeLabs.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name} ({l.collegeName})
              </option>
            ))}
          </Select>
        </Field>

        <Field
          id="student-email"
          label="Email address"
          optional
          error={fieldError('email')}
          help="Optional contact email."
        >
          <TextInput
            {...describedBy('student-email', fieldError('email'), true)}
            type="email"
            placeholder="student@nxtwave.tech"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              clearErr('email');
            }}
          />
        </Field>

        <Banner tone="info" title="Sign-in details">
          The student account starts with the default password <strong>nxtwave</strong>. On first
          sign-in, they will be prompted to set their own password (or skip to keep the default).
        </Banner>
      </Modal>
    </>
  );
}
