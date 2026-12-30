'use client';

import { Phone } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { parseRecoveryEmail, parseRecoveryPhone } from '@/contracts/auth/recovery';
import { updateRecoveryContact } from '@/data-access/client';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Field, TextInput, describedBy } from '@/components/ui/Field';
import { focusFirstInvalid } from '@/components/ui/FieldError';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';

/**
 * Shown when a signed-in user without a saved phone number tries to raise a request.
 * Saves the compulsory phone number (and optional email) to their account, then immediately
 * continues the request flow.
 */
export function PhoneRequiredModal({
  open,
  onClose,
  initialEmail,
  onSaved,
  continueLabel = 'Save & continue',
}: {
  open: boolean;
  onClose: () => void;
  initialEmail?: string | null;
  onSaved: (phone: string) => void;
  continueLabel?: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState(initialEmail ?? '');
  const [errors, setErrors] = useState<{ phone?: string; email?: string }>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const handleClose = () => {
    if (pending) return;
    setErrors({});
    setFailure(null);
    onClose();
  };

  const submit = async () => {
    const found: { phone?: string; email?: string } = {};
    if (!phone.trim()) {
      found.phone = 'Enter your phone number.';
    } else {
      const parsedPhone = parseRecoveryPhone(phone);
      if ('error' in parsedPhone) found.phone = parsedPhone.error;
    }
    const parsedEmail = parseRecoveryEmail(email);
    if ('error' in parsedEmail) found.email = parsedEmail.error;

    setErrors(found);
    setFailure(null);
    if (found.phone || found.email) return focusFirstInvalid();

    setPending(true);
    try {
      const r = await updateRecoveryContact({
        phone: phone.trim(),
        email: email.trim() || null,
      });
      if (r.ok) {
        const saved = r.data.user.phone ?? phone.trim();
        setPending(false);
        setErrors({});
        setFailure(null);
        toast('Phone number saved.');
        router.refresh();
        onSaved(saved);
        return;
      }
      const field = r.error.fieldErrors?.[0];
      if (field?.path === 'phone') setErrors({ phone: field.message });
      else if (field?.path === 'email') setErrors({ email: field.message });
      else setFailure(r.error.message);
    } catch {
      setFailure('Something went wrong. Check your connection and try again.');
    }
    setPending(false);
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Phone number required"
      description="Add your mobile number before raising a request so lab staff can contact you about equipment."
      dismissible={!pending}
      footer={
        <>
          <Button onClick={handleClose} disabled={pending}>
            Cancel
          </Button>
          <Button
            variant="primary"
            icon={Phone}
            onClick={() => void submit()}
            pending={pending}
            pendingLabel="Saving…"
          >
            {continueLabel}
          </Button>
        </>
      }
    >
      {failure ? <Banner tone="danger" title={failure} className="mb-4" /> : null}

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Field
          id="req-phone-number"
          label="Phone number"
          help="Required. 10-digit mobile number or international format (+91…)."
          error={errors.phone}
        >
          <TextInput
            {...describedBy('req-phone-number', errors.phone, true)}
            type="tel"
            autoComplete="tel"
            placeholder="e.g. 9876543210"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </Field>
        <Field id="req-recovery-email" label="Recovery email" optional error={errors.email}>
          <TextInput
            {...describedBy('req-recovery-email', errors.email)}
            type="email"
            autoComplete="email"
            placeholder="name@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
        <button type="submit" className="sr-only">
          {continueLabel}
        </button>
      </form>
    </Modal>
  );
}
