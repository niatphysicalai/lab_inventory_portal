'use client';

import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { cn } from '@/components/ui/cn';

/**
 * Dialog and drawer built on the native <dialog> element (modal, inert background, Esc handling).
 * Focus returns to the element that opened it (COMPONENT_SPECIFICATIONS §13, §15).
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
        'flex-col overflow-hidden bg-surface p-0 text-ink shadow-overlay open:flex',
        width,
        variant === 'drawer'
          ? 'animate-drawer-in fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-dvh max-w-[calc(100vw-48px)] border-l border-line'
          : 'm-auto max-h-[calc(100dvh-64px)] max-w-[calc(100vw-48px)] rounded-md',
      )}
    >
      <header
        className={cn(
          'flex shrink-0 items-start gap-3 px-5',
          variant === 'drawer' ? 'h-[52px] items-center border-b border-line' : 'pt-4 pb-2',
        )}
      >
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="text-lg font-semibold">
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
          className="grid size-7 place-items-center rounded-sm text-ink-2 hover:bg-subtle disabled:text-ink-disabled"
        >
          <X aria-hidden size={16} strokeWidth={1.5} />
        </button>
      </header>
      <div
        className={cn(
          'min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-5 text-sm',
          variant === 'drawer' ? 'py-5' : 'pb-4',
        )}
      >
        {open ? children : null}
      </div>
      {footer ? (
        <footer className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-line bg-surface px-5 py-3">
          {footer}
        </footer>
      ) : null}
    </dialog>
  );
}
