'use client';

import { useCallback, useRef, useState } from 'react';
import type { ApiError } from '@/contracts';
import type { CommandResult } from '@/data-access/views';

export type CommandError = ApiError['error'];

/**
 * Runs one user intent (INTERACTION_PATTERNS §1):
 * - one idempotency key per intent, reused if the same attempt is retried after an unexpected failure;
 * - pending state while the command runs (never optimistic);
 * - the server's error is kept for display.
 */
export function useCommand<Args extends unknown[], T>(
  command: (...args: [...Args, string]) => Promise<CommandResult<T>>,
) {
  const keyRef = useRef<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<CommandError | null>(null);

  const run = useCallback(
    async (...args: Args): Promise<CommandResult<T>> => {
      keyRef.current ??= crypto.randomUUID();
      setPending(true);
      setError(null);
      try {
        const result = await command(...args, keyRef.current);
        if (!result.ok) setError(result.error);
        // A rejected request has no effect, so the next attempt is a new intent with a new key.
        keyRef.current = null;
        return result;
      } catch {
        const failure: CommandError = {
          code: 'INTERNAL',
          message: 'Something went wrong and nothing was changed.',
          action: 'Check your connection and try again.',
          requestId: 'client',
        };
        setError(failure);
        // Keep the key: if the request did reach the server, a retry replays instead of repeating it.
        return { ok: false, error: failure };
      } finally {
        setPending(false);
      }
    },
    [command],
  );

  const reset = useCallback(() => {
    keyRef.current = null;
    setError(null);
  }, []);

  /** Field errors keyed by path, for inline display. */
  const fieldError = (path: string) => error?.fieldErrors?.find((f) => f.path === path)?.message;

  return { run, pending, error, reset, fieldError };
}
