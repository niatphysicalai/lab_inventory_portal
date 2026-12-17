'use client';

import { KeyRound } from 'lucide-react';
import { useState } from 'react';
import { MIN_PASSWORD_LENGTH } from '@/contracts/api/auth';
import { changePassword } from '@/data-access/client';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Field, TextInput, describedBy } from '@/components/ui/Field';
import { focusFirstInvalid } from '@/components/ui/FieldError';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';

/** In-app password change button + modal, available in the top utility bar for every role. */
export function ChangePasswordButton() {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<{ current?: string; next?: string; confirm?: string }>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const reset = () => {
    setCurrent('');
    setNext('');
    setConfirm('');
    setErrors({});
    setFailure(null);
    setPending(false);
  };

  const close = () => {
    setOpen(false);
    reset();
  };

  const submit = async () => {
    const found: typeof errors = {};
    if (!current) found.current = 'Enter your current password.';
    if (next.length < MIN_PASSWORD_LENGTH)
      found.next = `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
    else if (next === current) found.next = 'Choose a password different from your current one.';
    if (confirm !== next) found.confirm = "The two passwords don't match.";
    setErrors(found);
    setFailure(null);
    if (found.current || found.next || found.confirm) return focusFirstInvalid();
    setPending(true);
    try {
      const r = await changePassword(current, next);
      if (r.ok) {
        close();
        toast('Password updated.');
        return;
      }
      const field = r.error.fieldErrors?.[0];
      if (field?.path === 'currentPassword') setErrors({ current: field.message });
      else if (field?.path === 'newPassword') setErrors({ next: field.message });
      else setFailure(r.error.message);
    } catch {
      setFailure('Something went wrong. Check your connection and try again.');
    }
    setPending(false);
  };

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        icon={KeyRound}
        onClick={() => {
          reset();
          setOpen(true);
        }}
      >
        Change password
      </Button>
      <Modal
        open={open}
        onClose={close}
        title="Change password"
        description="Update the password you use to sign in with your NIAT ID."
        dismissible={!pending}
        footer={
          <>
            <Button onClick={close} disabled={pending}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => void submit()}
              pending={pending}
              pendingLabel="Saving…"
            >
              Update password
            </Button>
          </>
        }
      >
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          {failure ? <Banner tone="danger" title={failure} className="mb-4" /> : null}
          <Field id="cp-current" label="Current password" error={errors.current}>
            <TextInput
              {...describedBy('cp-current', errors.current)}
              type="password"
              autoComplete="current-password"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
            />
          </Field>
          <Field
            id="cp-next"
            label="New password"
            help={`At least ${MIN_PASSWORD_LENGTH} characters.`}
            error={errors.next}
          >
            <TextInput
              {...describedBy('cp-next', errors.next, true)}
              type="password"
              autoComplete="new-password"
              value={next}
              onChange={(e) => setNext(e.target.value)}
            />
          </Field>
          <Field id="cp-confirm" label="Confirm new password" error={errors.confirm}>
            <TextInput
              {...describedBy('cp-confirm', errors.confirm)}
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </Field>
          <button type="submit" className="sr-only">
            Update password
          </button>
        </form>
      </Modal>
    </>
  );
}
