'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';

type StudentOption = { id: string; name: string; email: string };

export function StudentPreviewPicker({
  students,
  variant = 'list',
}: {
  students: StudentOption[];
  variant?: 'list' | 'compact';
}) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function openPreview(studentId: string) {
    setPendingId(studentId);
    setError(null);
    try {
      const response = await fetch('/api/dev/student-preview', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentId }),
      });
      if (!response.ok) {
        const result = (await response.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        setError(result?.error?.message ?? 'Could not open the student preview. Try again.');
        setPendingId(null);
        return;
      }
      router.push('/student');
    } catch {
      setError('Could not reach the portal. Check your connection and try again.');
      setPendingId(null);
    }
  }

  return (
    <div>
      {error ? (
        <p
          role="alert"
          className="mb-4 rounded-md border border-danger-line bg-danger-bg px-3 py-2 text-sm text-danger-fg"
        >
          {error}
        </p>
      ) : null}
      {students.length ? (
        variant === 'compact' ? (
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (selectedId) void openPreview(selectedId);
            }}
          >
            <label className="sr-only" htmlFor="demo-student-select">
              Choose a demo student
            </label>
            <select
              id="demo-student-select"
              value={selectedId}
              disabled={pendingId !== null}
              onChange={(event) => setSelectedId(event.target.value)}
              className="min-h-10 w-full rounded-md border border-line bg-surface px-3 py-2 text-sm text-ink"
            >
              <option value="">Choose a demo student</option>
              {students.map((student) => (
                <option key={student.id} value={student.id}>
                  {student.name} — {student.email}
                </option>
              ))}
            </select>
            <Button
              type="submit"
              variant="primary"
              disabled={!selectedId}
              pending={pendingId !== null}
              pendingLabel="Opening…"
              className="min-h-10 w-full"
            >
              Open as student
            </Button>
          </form>
        ) : (
          <ul className="divide-y divide-line">
            {students.map((student) => (
              <li
                key={student.id}
                className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="font-medium text-ink">{student.name}</p>
                  <p className="mt-0.5 text-sm text-ink-2">{student.email}</p>
                </div>
                <button
                  type="button"
                  disabled={pendingId !== null}
                  onClick={() => void openPreview(student.id)}
                  className="inline-flex min-h-10 items-center justify-center rounded-md border border-line bg-surface px-3 py-2 text-sm font-medium text-brand-navy transition-colors hover:bg-brand-surface disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {pendingId === student.id ? 'Opening…' : 'Open student preview'}
                </button>
              </li>
            ))}
          </ul>
        )
      ) : (
        <p className="text-sm text-ink-2">
          No eligible demo student records were found. The preview only recognizes the five
          designated Demo Campus accounts.
        </p>
      )}
    </div>
  );
}
