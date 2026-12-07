'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

export function StudentPreviewNotice() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function endPreview() {
    setPending(true);
    setError(null);
    try {
      const response = await fetch('/api/dev/student-preview/exit', {
        method: 'POST',
        credentials: 'same-origin',
      });
      if (!response.ok) {
        setError('Could not end the preview. Use Sign out to leave this session.');
        setPending(false);
        return;
      }
      router.push('/sign-in');
    } catch {
      setError('Could not reach the portal. Use Sign out to leave this session.');
      setPending(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-warning-line bg-warning-bg px-4 py-3 text-sm sm:px-6">
      <div>
        <p className="font-semibold text-warning-fg">Development student preview</p>
        <p className="mt-0.5 text-warning-fg/90">
          This is a Demo Campus account. No student password was used.
        </p>
        {error ? (
          <p role="alert" className="mt-1 font-medium text-danger-fg">
            {error}
          </p>
        ) : null}
      </div>
      <button
        type="button"
        disabled={pending}
        onClick={() => void endPreview()}
        className="inline-flex min-h-9 items-center justify-center rounded-md border border-warning-line bg-surface px-3 py-1.5 text-sm font-medium text-ink transition-colors hover:bg-warning-bg disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? 'Ending…' : 'End preview'}
      </button>
    </div>
  );
}
