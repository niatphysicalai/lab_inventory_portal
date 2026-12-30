'use client';

import { homePathFor } from '@/contracts/auth/home-path';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { signIn } from '@/data-access/client';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Field, TextInput, describedBy } from '@/components/ui/Field';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { focusFirstInvalid } from '@/components/ui/FieldError';

export function SignInForm() {
  const router = useRouter();
  const [niatId, setNiatId] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ niatId?: string; password?: string }>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <form
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        const next: typeof errors = {};
        if (!niatId.trim()) next.niatId = 'Enter your NIAT ID.';
        if (!password) next.password = 'Enter your password.';
        setErrors(next);
        setFailure(null);
        if (next.niatId || next.password) return focusFirstInvalid();
        setPending(true);
        try {
          const result = await signIn(niatId.trim(), password);
          if (result.ok) {
            // Let users enter the portal directly with their normal/initial password;
            // phone number is enforced when raising requests, and password can be changed anytime in Account security.
            router.replace(homePathFor(result.data.user.role) ?? '/sign-in?reason=role');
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
      <Field id="niat-id" label="NIAT ID" error={errors.niatId}>
        <TextInput
          {...describedBy('niat-id', errors.niatId)}
          type="text"
          autoComplete="username"
          placeholder="e.g. N24H01B0001"
          value={niatId}
          onChange={(e) => setNiatId(e.target.value)}
        />
      </Field>
      <Field id="password" label="Password" error={errors.password}>
        <PasswordInput
          {...describedBy('password', errors.password)}
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </Field>
      <div className="-mt-2 mb-5 flex justify-end">
        <Link
          href={
            niatId.trim()
              ? `/forgot-password?niatId=${encodeURIComponent(niatId.trim())}`
              : '/forgot-password'
          }
          className="cursor-pointer text-sm font-medium text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
        >
          Forgot password?
        </Link>
      </div>
      <Button
        type="submit"
        variant="primary"
        className="h-[52px]! w-full text-base!"
        pending={pending}
        pendingLabel="Signing in…"
      >
        Sign in
      </Button>
    </form>
  );
}
