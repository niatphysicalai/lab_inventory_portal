'use client';

import { homePathFor } from '@/contracts/auth/home-path';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { signIn } from '@/data-access/client';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Field, TextInput, describedBy } from '@/components/ui/Field';
import { focusFirstInvalid } from '@/components/ui/FieldError';

export function SignInForm() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <form
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        const next: typeof errors = {};
        if (!/^\S+@\S+\.\S+$/.test(email.trim())) next.email = 'Enter your work email address.';
        if (!password) next.password = 'Enter your password.';
        setErrors(next);
        setFailure(null);
        if (next.email || next.password) return focusFirstInvalid();
        setPending(true);
        try {
          const result = await signIn(email.trim().toLowerCase(), password);
          if (result.ok) {
            // A temporary password must be replaced first (Q-17); the sign-in page shows that step.
            router.replace(
              result.data.mustChangePassword
                ? '/sign-in?reason=change-password'
                : (homePathFor(result.data.user.role) ?? '/sign-in?reason=role'),
            );
            router.refresh();
            return;
          }
          setFailure(result.error.message);
        } catch {
          setFailure('Something went wrong. Check your connection and try again.');
        }
        setPending(false);
      }}
    >
      {failure ? <Banner tone="danger" title={failure} className="mb-4" /> : null}
      <Field id="email" label="Email" error={errors.email}>
        <TextInput
          {...describedBy('email', errors.email)}
          type="email"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </Field>
      <Field id="password" label="Password" error={errors.password}>
        <TextInput
          {...describedBy('password', errors.password)}
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </Field>
      <Button
        type="submit"
        variant="primary"
        className="w-full"
        pending={pending}
        pendingLabel="Signing in…"
      >
        Sign in
      </Button>
    </form>
  );
}
