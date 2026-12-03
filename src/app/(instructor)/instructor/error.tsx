'use client';

import { CircleAlert } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';

/** Page-level load failure. Plain language with no technical details beyond a reference. */
export default function InstructorError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <EmptyState
      icon={CircleAlert}
      title="This page couldn’t be loaded"
      action={
        <Button variant="primary" onClick={reset}>
          Try again
        </Button>
      }
    >
      Nothing was changed. Check your connection and try again.
      {error.digest ? (
        <span className="mt-2 block text-xs text-ink-3">Reference: {error.digest}</span>
      ) : null}
    </EmptyState>
  );
}
