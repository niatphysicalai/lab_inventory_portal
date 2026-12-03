'use client';

import { Check, Copy, KeyRound } from 'lucide-react';
import { useState } from 'react';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';

/**
 * Shows a one-time temporary password (Q-17 decision 2026-12-02). It is displayed only here, only once: the
 * portal stores only its hash and sends no email. The person must choose their own password at first sign-in.
 */
export function TemporaryPasswordDialog({
  issued,
  onClose,
}: {
  issued: { name: string; email: string; password: string } | null;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);

  const handleClose = () => {
    setCopied(false);
    onClose();
  };

  return (
    <Modal
      open={!!issued}
      onClose={handleClose}
      title={issued ? `Temporary password for ${issued.name}` : ''}
      description={issued ? 'Share these sign-in details in person.' : undefined}
      footer={
        <Button variant="primary" onClick={handleClose}>
          I have given it to them
        </Button>
      }
    >
      {issued ? (
        <div className="min-w-0 space-y-4">
          <p className="text-sm text-ink-2">
            Give this temporary password to{' '}
            <span className="font-medium text-ink">{issued.name}</span> in person. They will sign in
            with their email and this password, then choose their own password immediately.
          </p>

          <div className="min-w-0 rounded-lg border border-accent-line bg-brand-surface p-4">
            <div className="mb-3 flex min-w-0 flex-col gap-0.5 border-b border-accent-line/70 pb-3">
              <span className="text-xs font-medium text-ink-3">Sign-in email</span>
              <span className="truncate font-medium text-brand-navy select-all">
                {issued.email}
              </span>
            </div>

            <div className="flex min-w-0 flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-3">
                  <KeyRound aria-hidden size={13} strokeWidth={1.75} className="text-accent" />
                  One-time temporary password
                </span>
                <span aria-live="polite" className="text-xs font-medium text-success-fg">
                  {copied ? 'Copied to clipboard' : ''}
                </span>
              </div>

              <div className="flex min-w-0 flex-wrap items-stretch gap-2 sm:flex-nowrap">
                <code
                  aria-label="Temporary password"
                  className="min-w-0 flex-1 overflow-x-auto rounded-md border border-line-strong bg-surface px-3.5 py-2.5 font-mono text-base font-semibold tracking-[0.06em] text-brand-navy select-all"
                >
                  {issued.password}
                </code>
                <Button
                  size="md"
                  variant="secondary"
                  icon={copied ? Check : Copy}
                  className={
                    copied
                      ? 'shrink-0 border-success-line bg-success-bg text-success-fg hover:border-success-line hover:bg-success-bg'
                      : 'shrink-0'
                  }
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(issued.password);
                      setCopied(true);
                    } catch {
                      setCopied(false);
                    }
                  }}
                >
                  {copied ? 'Copied' : 'Copy'}
                </Button>
              </div>
            </div>
          </div>

          <Banner tone="warning" title="This password is shown only once.">
            The portal stores only its hash and sends no email. If it is lost, generate a new
            temporary password from their profile page.
          </Banner>
        </div>
      ) : null}
    </Modal>
  );
}
