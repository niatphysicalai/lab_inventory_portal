'use client';

import { ArrowLeft, Mail, RefreshCw, Smartphone } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { OtpChannel, RecoveryChannelOption } from '@/contracts';
import {
  lookupRecoveryChannels,
  requestRecoveryOtp,
  verifyRecoveryOtp,
} from '@/data-access/client';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { cn } from '@/components/ui/cn';
import { Field, TextInput, describedBy } from '@/components/ui/Field';
import { focusFirstInvalid } from '@/components/ui/FieldError';

type Step = 'identify' | 'channel' | 'verify';

export function ForgotPasswordForm({ initialNiatId = '' }: { initialNiatId?: string }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>('identify');
  const [niatId, setNiatId] = useState(initialNiatId);
  const [channels, setChannels] = useState<RecoveryChannelOption[]>([]);
  const [selectedChannel, setSelectedChannel] = useState<OtpChannel>('EMAIL');
  const [maskedTarget, setMaskedTarget] = useState('');
  const [code, setCode] = useState('');
  const [devCode, setDevCode] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = window.setInterval(() => {
      setResendIn((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, [resendIn]);

  const sendOtp = async (id: string, channel: OtpChannel) => {
    setPending(true);
    setFailure(null);
    setFieldError(undefined);
    try {
      const res = await requestRecoveryOtp(id, channel);
      if (res.ok) {
        setSelectedChannel(res.data.channel);
        setMaskedTarget(res.data.masked);
        setResendIn(res.data.resendAfterSeconds);
        setDevCode(res.data.devCode ?? null);
        setCode('');
        setStep('verify');
      } else {
        setFailure(
          res.error.action ? `${res.error.message} ${res.error.action}` : res.error.message,
        );
      }
    } catch {
      setFailure('Something went wrong. Check your connection and try again.');
    }
    setPending(false);
  };

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = niatId.trim();
    if (!trimmed) {
      setFieldError('Enter your NIAT ID.');
      setFailure(null);
      return focusFirstInvalid();
    }
    setPending(true);
    setFieldError(undefined);
    setFailure(null);
    try {
      const res = await lookupRecoveryChannels(trimmed);
      if (!res.ok) {
        setFailure(
          res.error.action ? `${res.error.message} ${res.error.action}` : res.error.message,
        );
        setPending(false);
        return;
      }
      const available = res.data.channels;
      if (available.length === 0) {
        setFailure(
          'No recovery email or phone number is on file for this NIAT ID. Check your NIAT ID or contact the Central Manager.',
        );
        setPending(false);
        return;
      }
      setChannels(available);
      setSelectedChannel(available[0]!.channel);
      setStep('channel');
    } catch {
      setFailure('Something went wrong. Check your connection and try again.');
    }
    setPending(false);
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedCode = code.trim();
    if (!/^\d{6}$/.test(trimmedCode)) {
      setFieldError('Enter the 6-digit one-time code.');
      setFailure(null);
      return focusFirstInvalid();
    }
    setPending(true);
    setFieldError(undefined);
    setFailure(null);
    try {
      const res = await verifyRecoveryOtp(niatId.trim(), trimmedCode);
      if (res.ok) {
        // Signed in immediately via OTP — open the optional Change Password prompt first.
        router.replace('/sign-in?reason=change-password');
        router.refresh();
        return;
      }
      setFailure(res.error.action ? `${res.error.message} ${res.error.action}` : res.error.message);
    } catch {
      setFailure('Something went wrong. Check your connection and try again.');
    }
    setPending(false);
  };

  return (
    <div>
      <Link
        href="/sign-in"
        className="mb-5 inline-flex cursor-pointer items-center gap-1.5 text-sm font-medium text-ink-2 transition-colors duration-150 hover:text-ink"
      >
        <ArrowLeft aria-hidden="true" size={15} strokeWidth={1.75} />
        Back to sign in
      </Link>

      <h1 className="mb-1.5 text-[32px] leading-[1.1] font-medium tracking-[-0.03em] text-ink">
        {step === 'verify' ? 'Enter one-time code' : 'Forgot password'}
      </h1>
      <p className="mb-7 text-base text-ink-2">
        {step === 'identify'
          ? 'Enter your NIAT ID to receive a one-time sign-in code on your registered email or phone number.'
          : step === 'channel'
            ? 'Choose where to receive your 6-digit one-time sign-in code.'
            : `We sent a 6-digit code to ${maskedTarget}. Enter it below to sign in.`}
      </p>

      {failure ? <Banner tone="danger" title={failure} className="mb-5" /> : null}

      {step === 'identify' ? (
        <form noValidate onSubmit={(e) => void handleLookup(e)}>
          <Field id="fp-niat-id" label="NIAT ID" error={fieldError}>
            <TextInput
              {...describedBy('fp-niat-id', fieldError)}
              type="text"
              autoComplete="username"
              placeholder="e.g. N24H01B0001"
              value={niatId}
              onChange={(e) => setNiatId(e.target.value)}
            />
          </Field>
          <Button
            type="submit"
            variant="primary"
            className="h-[52px]! w-full text-base!"
            pending={pending}
            pendingLabel="Checking…"
          >
            Continue
          </Button>
        </form>
      ) : null}

      {step === 'channel' ? (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void sendOtp(niatId.trim(), selectedChannel);
          }}
        >
          <div className="mb-6 space-y-2.5" role="radiogroup" aria-label="Recovery contact method">
            {channels.map((opt) => {
              const active = selectedChannel === opt.channel;
              const Icon = opt.channel === 'EMAIL' ? Mail : Smartphone;
              return (
                <label
                  key={opt.channel}
                  className={cn(
                    'flex cursor-pointer items-center gap-3.5 rounded-2xl border p-4 transition-colors duration-150',
                    active
                      ? 'border-ink bg-[#f4f5f1]'
                      : 'border-line bg-surface hover:border-line-strong',
                  )}
                >
                  <input
                    type="radio"
                    name="recovery-channel"
                    value={opt.channel}
                    checked={active}
                    onChange={() => setSelectedChannel(opt.channel)}
                    className="size-4 cursor-pointer accent-ink"
                  />
                  <span
                    aria-hidden="true"
                    className={cn(
                      'grid size-10 shrink-0 place-items-center rounded-xl text-ink',
                      opt.channel === 'EMAIL' ? 'bg-sky-soft' : 'bg-sage/65',
                    )}
                  >
                    <Icon size={18} strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-ink">
                      {opt.channel === 'EMAIL' ? 'Send to email' : 'Send to phone number'}
                    </div>
                    <div className="truncate font-mono text-xs text-ink-2">{opt.masked}</div>
                  </div>
                </label>
              );
            })}
          </div>

          <div className="space-y-2.5">
            <Button
              type="submit"
              variant="primary"
              className="h-[52px]! w-full text-base!"
              pending={pending}
              pendingLabel="Sending code…"
            >
              Send one-time code
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="h-[46px]! w-full"
              disabled={pending}
              onClick={() => {
                setFailure(null);
                setStep('identify');
              }}
            >
              Use a different NIAT ID
            </Button>
          </div>
        </form>
      ) : null}

      {step === 'verify' ? (
        <form noValidate onSubmit={(e) => void handleVerify(e)}>
          {devCode ? (
            <Banner tone="info" title="Development preview code" className="mb-5">
              No live Email/SMS provider is configured in local development. Use code{' '}
              <strong className="font-mono text-base tracking-widest text-ink">{devCode}</strong>.
            </Banner>
          ) : null}

          <Field
            id="fp-otp"
            label="6-digit code"
            help="Expires in 10 minutes. After verification, you'll sign in and can optionally set a new password."
            error={fieldError}
          >
            <TextInput
              {...describedBy('fp-otp', fieldError, true)}
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="000000"
              className="font-mono text-lg! tracking-[0.25em]"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            />
          </Field>

          <Button
            type="submit"
            variant="primary"
            className="h-[52px]! w-full text-base!"
            pending={pending}
            pendingLabel="Verifying…"
          >
            Verify and sign in
          </Button>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
            <button
              type="button"
              disabled={pending || resendIn > 0}
              onClick={() => void sendOtp(niatId.trim(), selectedChannel)}
              className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-accent transition-colors duration-150 hover:text-accent-hover disabled:cursor-not-allowed disabled:text-ink-3"
            >
              <RefreshCw aria-hidden="true" size={14} strokeWidth={1.75} />
              {resendIn > 0 ? `Resend code in ${resendIn}s` : 'Resend code'}
            </button>

            {channels.length > 1 ? (
              <button
                type="button"
                disabled={pending}
                onClick={() => {
                  setFailure(null);
                  setFieldError(undefined);
                  setStep('channel');
                }}
                className="cursor-pointer font-medium text-ink-2 underline underline-offset-2 hover:text-ink"
              >
                Try another method
              </button>
            ) : null}
          </div>
        </form>
      ) : null}
    </div>
  );
}
