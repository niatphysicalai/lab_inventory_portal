'use client';

import { KeyRound, ShieldCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { MIN_PASSWORD_LENGTH } from '@/contracts/api/auth';
import { parseRecoveryEmail, parseRecoveryPhone } from '@/contracts/auth/recovery';
import { changePassword, getSession, updateRecoveryContact } from '@/data-access/client';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { cn } from '@/components/ui/cn';
import { Field, TextInput, describedBy } from '@/components/ui/Field';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { focusFirstInvalid } from '@/components/ui/FieldError';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';

type ModalTab = 'password' | 'recovery';

/**
 * In-app Password & Recovery Contact modal in the top utility bar across all 4 roles
 * (Central Manager, Lab Manager, Instructor, Student).
 */
export function ChangePasswordButton() {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<ModalTab>('password');

  // Password fields
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [pwErrors, setPwErrors] = useState<{ current?: string; next?: string; confirm?: string }>(
    {},
  );

  // Recovery contact fields
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [loadingContact, setLoadingContact] = useState(false);
  const [contactErrors, setContactErrors] = useState<{ email?: string; phone?: string }>({});

  const [failure, setFailure] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const reset = () => {
    setTab('password');
    setCurrent('');
    setNext('');
    setConfirm('');
    setPwErrors({});
    setContactErrors({});
    setFailure(null);
    setPending(false);
  };

  const openModal = () => {
    reset();
    setOpen(true);
    setLoadingContact(true);
    void getSession()
      .then((res) => {
        if (res.ok) {
          setEmail(res.data.user.email ?? '');
          setPhone(res.data.user.phone ?? '');
        }
      })
      .finally(() => setLoadingContact(false));
  };

  const close = () => {
    setOpen(false);
    reset();
  };

  const submitPassword = async () => {
    const found: typeof pwErrors = {};
    if (!current) found.current = 'Enter your current password.';
    if (next.length < MIN_PASSWORD_LENGTH)
      found.next = `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
    else if (next === current) found.next = 'Choose a password different from your current one.';
    if (confirm !== next) found.confirm = "The two passwords don't match.";
    setPwErrors(found);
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
      if (field?.path === 'currentPassword') setPwErrors({ current: field.message });
      else if (field?.path === 'newPassword') setPwErrors({ next: field.message });
      else setFailure(r.error.message);
    } catch {
      setFailure('Something went wrong. Check your connection and try again.');
    }
    setPending(false);
  };

  const submitRecovery = async () => {
    const found: typeof contactErrors = {};
    const parsedEmail = parseRecoveryEmail(email);
    if ('error' in parsedEmail) found.email = parsedEmail.error;
    if (!phone.trim()) {
      found.phone = 'Enter your phone number.';
    } else {
      const parsedPhone = parseRecoveryPhone(phone);
      if ('error' in parsedPhone) found.phone = parsedPhone.error;
    }
    setContactErrors(found);
    setFailure(null);
    if (found.email || found.phone) return focusFirstInvalid();

    setPending(true);
    try {
      const r = await updateRecoveryContact({
        email: email.trim() || null,
        phone: phone.trim(),
      });
      if (r.ok) {
        close();
        toast('Contact details saved.');
        router.refresh();
        return;
      }
      const field = r.error.fieldErrors?.[0];
      if (field?.path === 'email') setContactErrors({ email: field.message });
      else if (field?.path === 'phone') setContactErrors({ phone: field.message });
      else setFailure(r.error.message);
    } catch {
      setFailure('Something went wrong. Check your connection and try again.');
    }
    setPending(false);
  };

  return (
    <>
      <Button type="button" variant="ghost" size="sm" icon={KeyRound} onClick={openModal}>
        Account security
      </Button>
      <Modal
        open={open}
        onClose={close}
        title="Account security"
        description="Manage your sign-in password and recovery contact for one-time sign-in codes."
        dismissible={!pending}
        footer={
          <>
            <Button onClick={close} disabled={pending}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => void (tab === 'password' ? submitPassword() : submitRecovery())}
              pending={pending}
              disabled={tab === 'recovery' && loadingContact}
              pendingLabel="Saving…"
            >
              {tab === 'password' ? 'Update password' : 'Save recovery details'}
            </Button>
          </>
        }
      >
        <div
          role="tablist"
          aria-label="Security settings"
          className="mb-5 flex w-fit gap-1 rounded-full border border-line bg-neutral-bg p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'password'}
            onClick={() => {
              setTab('password');
              setFailure(null);
            }}
            className={cn(
              'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-colors duration-150',
              tab === 'password' ? 'bg-[#3c3c39] text-white' : 'text-ink-2 hover:text-ink',
            )}
          >
            <KeyRound aria-hidden="true" size={13} strokeWidth={2} />
            Password
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'recovery'}
            onClick={() => {
              setTab('recovery');
              setFailure(null);
            }}
            className={cn(
              'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-colors duration-150',
              tab === 'recovery' ? 'bg-[#3c3c39] text-white' : 'text-ink-2 hover:text-ink',
            )}
          >
            <ShieldCheck aria-hidden="true" size={13} strokeWidth={2} />
            Recovery contact
          </button>
        </div>

        {failure ? <Banner tone="danger" title={failure} className="mb-4" /> : null}

        {tab === 'password' ? (
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              void submitPassword();
            }}
          >
            <Field id="cp-current" label="Current password" error={pwErrors.current}>
              <PasswordInput
                {...describedBy('cp-current', pwErrors.current)}
                autoComplete="current-password"
                value={current}
                onChange={(e) => setCurrent(e.target.value)}
              />
            </Field>
            <Field
              id="cp-next"
              label="New password"
              help={`At least ${MIN_PASSWORD_LENGTH} characters.`}
              error={pwErrors.next}
            >
              <PasswordInput
                {...describedBy('cp-next', pwErrors.next, true)}
                autoComplete="new-password"
                value={next}
                onChange={(e) => setNext(e.target.value)}
              />
            </Field>
            <Field id="cp-confirm" label="Confirm new password" error={pwErrors.confirm}>
              <PasswordInput
                {...describedBy('cp-confirm', pwErrors.confirm)}
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            </Field>
            <button type="submit" className="sr-only">
              Update password
            </button>
          </form>
        ) : (
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              void submitRecovery();
            }}
          >
            <p className="mb-4 text-sm text-ink-2">
              Your phone number is required to raise equipment requests and receive one-time sign-in
              codes. Recovery email is optional.
            </p>
            <Field
              id="rc-phone"
              label="Phone number"
              help="Required. 10-digit mobile number or international format (+91…)."
              error={contactErrors.phone}
            >
              <TextInput
                {...describedBy('rc-phone', contactErrors.phone, true)}
                type="tel"
                autoComplete="tel"
                placeholder="e.g. 9876543210"
                disabled={loadingContact}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </Field>
            <Field id="rc-email" label="Recovery email" optional error={contactErrors.email}>
              <TextInput
                {...describedBy('rc-email', contactErrors.email)}
                type="email"
                autoComplete="email"
                placeholder="name@example.com"
                disabled={loadingContact}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>
            <button type="submit" className="sr-only">
              Save recovery details
            </button>
          </form>
        )}
      </Modal>
    </>
  );
}
