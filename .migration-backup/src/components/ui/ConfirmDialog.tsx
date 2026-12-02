'use client';

import type { ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { CommandErrorBanner } from '@/components/ui/CommandErrorBanner';
import { Modal } from '@/components/ui/Modal';
import type { CommandError } from '@/client/use-command';

/**
 * One confirmation per state change (PRD §7). Stays open on failure with the server's message;
 * cannot be dismissed while pending.
 */
export function ConfirmDialog({
  open,
  onClose,
  title,
  children,
  confirmLabel,
  pendingLabel,
  onConfirm,
  pending,
  error,
  danger = false,
  confirmDisabled = false,
  size = 'md',
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  confirmLabel: string;
  pendingLabel: string;
  onConfirm: () => void;
  pending: boolean;
  error: CommandError | null;
  danger?: boolean;
  confirmDisabled?: boolean;
  size?: 'sm' | 'md' | 'lg';
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      dismissible={!pending}
      alert={danger}
      size={size}
      footer={
        <>
          <Button onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button
            variant={danger ? 'danger' : 'primary'}
            onClick={onConfirm}
            pending={pending}
            pendingLabel={pendingLabel}
            disabled={confirmDisabled}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <CommandErrorBanner error={error} className="mb-3" />
      {children}
    </Modal>
  );
}
