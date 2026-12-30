'use client';

import { ShieldCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { MIN_PASSWORD_LENGTH } from '@/contracts/api/auth';
import { parseRecoveryEmail, parseRecoveryPhone } from '@/contracts/auth/recovery';
import { changePassword, signOut, skipPasswordChange } from '@/data-access/client';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Field, TextInput, describedBy } from '@/components/ui/Field';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { focusFirstInvalid } from '@/components/ui/FieldError';

/**
 * Password & recovery setup screen shown:
 * - On first sign-in with an initial/default password (asks current + new password + recovery email/phone), OR
 * - Right after OTP sign-in (`viaOtp`: no current password needed; user can set a new password or skip directly into their workspace).
 */
export function ChangePasswordForm({
  niatId,
  email: initialEmail,
  phone: initialPhone,
  viaOtp = false,
}: {
  niatId: string | null;
  email: string | null;
  phone: string | null;
  viaOtp?: boolean;
}) {
  const router = useRouter();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [recoveryEmail, setRecoveryEmail] = useState(initialEmail ?? '');
  const [recoveryPhone, setRecoveryPhone] = useState(initialPhone ?? '');
  const [errors, setErrors] = useState<{
    current?: string;
    next?: string;
    confirm?: string;
    email?: string;
    phone?: string;
  }>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [skipping, setSkipping] = useState(false);

  const validateRecoveryFields = (): { email?: string; phone?: string } => {
    const out: { email?: string; phone?: string } = {};
    const parsedEmail = parseRecoveryEmail(recoveryEmail);
    if ('error' in parsedEmail) out.email = parsedEmail.error;
    const parsedPhone = parseRecoveryPhone(recoveryPhone);
    if ('error' in parsedPhone) out.phone = parsedPhone.error;
    return out;
  };

  const contactPatchIfEdited = () => {
    const patch: { email?: string | null; phone?: string | null } = {};
    const nextEmail = recoveryEmail.trim() || null;
    const nextPhone = recoveryPhone.trim() || null;
    if (nextEmail !== (initialEmail ?? null)) patch.email = nextEmail;
    if (nextPhone !== (initialPhone ?? null)) patch.phone = nextPhone;
    return patch;
  };

  const handleSkip = async () => {
    const contactErrors = validateRecoveryFields();
    if (contactErrors.email || contactErrors.phone) {
      setErrors(contactErrors);
      setFailure(null);
      return focusFirstInvalid();
    }
    setSkipping(true);
    setFailure(null);
    try {
      const patch = contactPatchIfEdited();
      const r = await skipPasswordChange(Object.keys(patch).length > 0 ? patch : undefined);
      if (r.ok) {
        router.replace('/');
        router.refresh();
        return;
      }
      const field = r.error.fieldErrors?.[0];
      if (field?.path === 'email') setErrors({ email: field.message });
      else if (field?.path === 'phone') setErrors({ phone: field.message });
      else setFailure(r.error.message);
    } catch {
      setFailure('Something went wrong. Check your connection and try again.');
    }
    setSkipping(false);
  };

  return (
    <form
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        const found: typeof errors = { ...validateRecoveryFields() };
        if (!viaOtp && !current) found.current = 'Enter the password you signed in with.';
        if (next.length < MIN_PASSWORD_LENGTH)
          found.next = `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
        else if (niatId && next.trim().toLowerCase() === niatId.trim().toLowerCase())
          found.next = "Your password can't be your NIAT ID.";
        else if (
          (recoveryEmail.trim() || initialEmail) &&
          next.trim().toLowerCase() === (recoveryEmail.trim() || initialEmail || '').toLowerCase()
        )
          found.next = "Your password can't be your email address.";
        if (confirm !== next) found.confirm = "The two passwords don't match.";
        setErrors(found);
        setFailure(null);
        if (found.current || found.next || found.confirm || found.email || found.phone)
          return focusFirstInvalid();

        setPending(true);
        try {
          const patch = contactPatchIfEdited();
          const r = await changePassword({
            ...(viaOtp ? {} : { currentPassword: current }),
            newPassword: next,
            ...patch,
          });
          if (r.ok) {
            router.replace('/');
            router.refresh();
            return;
          }
          const field = r.error.fieldErrors?.[0];
          if (field?.path === 'currentPassword') setErrors({ current: field.message });
          else if (field?.path === 'newPassword') setErrors({ next: field.message });
          else if (field?.path === 'email') setErrors({ email: field.message });
          else if (field?.path === 'phone') setErrors({ phone: field.message });
          else setFailure(r.error.message);
        } catch {
          setFailure('Something went wrong. Check your connection and try again.');
        }
        setPending(false);
      }}
    >
      {viaOtp ? (
        <Banner tone="success" title="Verified via one-time code" className="mb-5">
          Set a new password below, or click Skip for now to continue straight to your workspace.
        </Banner>
      ) : null}

      {failure ? <Banner tone="danger" title={failure} className="mb-4" /> : null}

      {!viaOtp ? (
        <Field id="current" label="Current password" error={errors.current}>
          <PasswordInput
            {...describedBy('current', errors.current)}
            autoComplete="current-password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
          />
        </Field>
      ) : null}

      <Field
        id="next"
        label="New password"
        help={`At least ${MIN_PASSWORD_LENGTH} characters. A short sentence works well.`}
        error={errors.next}
      >
        <PasswordInput
          {...describedBy('next', errors.next, true)}
          autoComplete="new-password"
          value={next}
          onChange={(e) => setNext(e.target.value)}
        />
      </Field>
      <Field id="confirm" label="Type the new password again" error={errors.confirm}>
        <PasswordInput
          {...describedBy('confirm', errors.confirm)}
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
      </Field>

      {!viaOtp ? (
        <div className="mb-6 rounded-2xl border border-line bg-[#f4f5f1] p-4">
          <div className="mb-3 flex items-start gap-2.5">
            <ShieldCheck
              aria-hidden="true"
              size={16}
              strokeWidth={2}
              className="mt-0.5 shrink-0 text-accent"
            />
            <div>
              <h2 className="text-sm font-semibold text-ink">Account recovery details</h2>
              <p className="mt-0.5 text-xs text-ink-2">
                Add an email or phone number so we can send you a one-time code if you forget your
                password.
              </p>
            </div>
          </div>

          <Field
            id="recovery-phone"
            label="Phone number"
            help="Required before raising requests. 10-digit mobile number or international format (+91…)."
            error={errors.phone}
            className="mb-3!"
          >
            <TextInput
              {...describedBy('recovery-phone', errors.phone, true)}
              type="tel"
              autoComplete="tel"
              placeholder="e.g. 9876543210"
              value={recoveryPhone}
              onChange={(e) => setRecoveryPhone(e.target.value)}
            />
          </Field>

          <Field
            id="recovery-email"
            label="Recovery email"
            optional
            error={errors.email}
            className="mb-0!"
          >
            <TextInput
              {...describedBy('recovery-email', errors.email)}
              type="email"
              autoComplete="email"
              placeholder="name@example.com"
              value={recoveryEmail}
              onChange={(e) => setRecoveryEmail(e.target.value)}
            />
          </Field>
        </div>
      ) : null}

      <div className="space-y-2.5">
        <Button
          type="submit"
          variant="primary"
          className="h-[52px]! w-full text-base!"
          pending={pending}
          disabled={skipping}
          pendingLabel="Saving…"
        >
          Save password and continue
        </Button>
        <Button
          type="button"
          variant="secondary"
          className="h-[52px]! w-full text-base!"
          pending={skipping}
          disabled={pending}
          pendingLabel="Continuing…"
          onClick={() => void handleSkip()}
        >
          Skip for now
        </Button>
      </div>
      <button
        type="button"
        className="mt-3 w-full cursor-pointer text-sm text-ink-3 underline"
        onClick={() => void signOut()}
      >
        Sign out
      </button>
    </form>
  );
}
