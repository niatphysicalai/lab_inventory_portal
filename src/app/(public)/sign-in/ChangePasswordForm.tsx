'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { MIN_PASSWORD_LENGTH } from '@/contracts/api/auth';
import { changePassword, signOut } from '@/data-access/client';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Field, TextInput, describedBy } from '@/components/ui/Field';
import { focusFirstInvalid } from '@/components/ui/FieldError';

/** First sign-in with a temporary password (Q-17 decision): the person sets their own before anything else. */
export function ChangePasswordForm({ email }: { email: string | null }) {
  const router = useRouter();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<{ current?: string; next?: string; confirm?: string }>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <form
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        const found: typeof errors = {};
        if (!current) found.current = 'Enter the temporary password you signed in with.';
        if (next.length < MIN_PASSWORD_LENGTH)
          found.next = `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
        else if (email && next.trim().toLowerCase() === email.toLowerCase())
          found.next = "Your password can't be your email address.";
        if (confirm !== next) found.confirm = "The two passwords don't match.";
        setErrors(found);
        setFailure(null);
        if (found.current || found.next || found.confirm) return focusFirstInvalid();
        setPending(true);
        try {
          const r = await changePassword(current, next);
          if (r.ok) {
            router.replace('/cm');
            router.refresh();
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
      }}
    >
      {failure ? <Banner tone="danger" title={failure} className="mb-4" /> : null}
      <Field id="current" label="Temporary password" error={errors.current}>
        <TextInput
          {...describedBy('current', errors.current)}
          type="password"
          autoComplete="current-password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
        />
      </Field>
      <Field
        id="next"
        label="New password"
        help={`At least ${MIN_PASSWORD_LENGTH} characters. A short sentence works well.`}
        error={errors.next}
      >
        <TextInput
          {...describedBy('next', errors.next)}
          type="password"
          autoComplete="new-password"
          value={next}
          onChange={(e) => setNext(e.target.value)}
        />
      </Field>
      <Field id="confirm" label="Type the new password again" error={errors.confirm}>
        <TextInput
          {...describedBy('confirm', errors.confirm)}
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
      </Field>
      <Button
        type="submit"
        variant="primary"
        className="w-full"
        pending={pending}
        pendingLabel="Saving…"
      >
        Save password and continue
      </Button>
      <button
        type="button"
        className="mt-3 w-full text-sm text-ink-3 underline"
        onClick={() => void signOut()}
      >
        Sign out
      </button>
    </form>
  );
}
