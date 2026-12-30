'use client';

import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { cn } from '@/components/ui/cn';

/**
 * Dialog and drawer built on native <dialog> (modal, inert background, Esc handling).
 * Focus returns to the element that opened it.
 */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  variant = 'dialog',
  size = 'md',
  dismissible = true,
  alert = false,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  variant?: 'dialog' | 'drawer';
  size?: 'sm' | 'md' | 'lg';
  /** False while a command is pending: Esc and the close button do nothing. */
  dismissible?: boolean;
  alert?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<Element | null>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      opener.current = document.activeElement;
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
      if (opener.current instanceof HTMLElement) opener.current.focus();
    }
  }, [open]);

  const width =
    variant === 'drawer'
      ? size === 'lg'
        ? 'w-[560px]'
        : 'w-[480px]'
      : size === 'sm'
        ? 'w-[420px]'
        : size === 'lg'
          ? 'w-[720px]'
          : 'w-[560px]';

  return (
    <dialog
      ref={ref}
      data-variant={variant}
      role={alert ? 'alertdialog' : undefined}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onCancel={(e) => {
        e.preventDefault();
        if (dismissible) onClose();
      }}
      className={cn(
        'flex-col overflow-hidden bg-surface p-0 text-left whitespace-normal text-ink shadow-overlay open:flex',
        width,
        variant === 'drawer'
          ? 'animate-drawer-in fixed inset-y-3 right-3 left-auto m-0 h-[calc(100dvh-24px)] max-h-none max-w-[calc(100vw-48px)] rounded-lg border border-line'
          : 'm-auto max-h-[calc(100dvh-64px)] max-w-[calc(100vw-48px)] rounded-lg border border-line',
      )}
    >
      <header
        className={cn(
          'flex shrink-0 items-start gap-3 border-b border-line px-6',
          variant === 'drawer' ? 'min-h-14 items-center py-3.5' : 'py-4',
        )}
      >
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="text-lg font-semibold tracking-[-0.01em] text-brand-navy">
            {title}
          </h2>
          {description ? (
            <p id={descId} className="mt-0.5 text-sm text-ink-2">
              {description}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={() => dismissible && onClose()}
          disabled={!dismissible}
          aria-label="Close"
          className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-full text-ink-2 transition-colors hover:bg-subtle hover:text-brand-navy disabled:cursor-not-allowed disabled:text-ink-disabled"
        >
          <X aria-hidden size={16} strokeWidth={1.75} />
        </button>
      </header>
      <div className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-6 py-5 text-sm">
        {open ? children : null}
      </div>
      {footer ? (
        <footer className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-line bg-brand-surface px-6 py-3.5">
          {footer}
        </footer>
      ) : null}
    </dialog>
  );
}
