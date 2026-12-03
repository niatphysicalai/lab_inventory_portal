'use client';

import { TriangleAlert } from 'lucide-react';
import { useEffect } from 'react';

let pending = false;

/**
 * After a failed submit, move focus to the FIRST invalid field of the same form or dialog
 * (INTERACTION_PATTERNS "Validation failure", COMPONENT_SPECIFICATIONS §6, ACCESSIBILITY.md). Focusing the
 * field makes screen readers announce its error, which is linked with aria-describedby.
 * Runs once per frame even when several errors appear together, and never moves focus if the person is
 * already on an invalid field of that form.
 */
function focusInvalid(controlId: string | null, force: boolean) {
  if (pending) return;
  pending = true;
  requestAnimationFrame(() => {
    pending = false;
    const control = controlId ? document.getElementById(controlId) : null;
    const scope: ParentNode =
      control?.closest('dialog, form, [role="dialog"]') ??
      document.querySelector('dialog[open]') ??
      document;
    const active = document.activeElement;
    if (
      !force &&
      active?.getAttribute('aria-invalid') === 'true' &&
      (scope as Node).contains(active)
    )
      return;
    const first = scope.querySelector<HTMLElement>('[aria-invalid="true"]');
    if (!first) return;
    first.focus();
    first.scrollIntoView({ block: 'nearest' });
  });
}

/**
 * Call when a form's own validation fails (every attempt, including when the same errors are still shown):
 * focuses the first invalid field of the open dialog or the page.
 */
export function focusFirstInvalid() {
  focusInvalid(null, true);
}

/** The error line under a field. Appearing (i.e. a new error) triggers the first-error focus. */
export function FieldError({ id, children }: { id: string; children: React.ReactNode }) {
  useEffect(() => {
    focusInvalid(id, false); // new errors, e.g. returned by the server
  }, [id]);
  return (
    <p id={`${id}-error`} className="flex items-center gap-1 text-sm text-danger-fg">
      <TriangleAlert aria-hidden size={14} strokeWidth={1.5} />
      {children}
    </p>
  );
}
