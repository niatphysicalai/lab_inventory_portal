'use client';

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
  return (
    <Modal
      open={!!issued}
      onClose={() => {
        setCopied(false);
        onClose();
      }}
      title={issued ? `Temporary password for ${issued.name}` : ''}
      footer={
        <Button
          variant="primary"
          onClick={() => {
            setCopied(false);
            onClose();
          }}
        >
          I have given it to them
        </Button>
      }
    >
      {issued ? (
        <>
          <p className="text-ink-2">
            Give this to {issued.name} in person. They sign in with <strong>{issued.email}</strong>{' '}
            and this password, then choose their own.
          </p>
          <div className="mt-3 flex items-center gap-2">
            <code
              aria-label="Temporary password"
              className="flex-1 rounded-sm border border-line bg-subtle px-3 py-2 font-mono text-base select-all"
            >
              {issued.password}
            </code>
            <Button
              size="sm"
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
          <Banner tone="warning" title="This is shown only once." className="mt-3">
            The portal doesn&apos;t keep it and sends no email. If it is lost, give them a new
            temporary password from their page.
          </Banner>
        </>
      ) : null}
    </Modal>
  );
}
