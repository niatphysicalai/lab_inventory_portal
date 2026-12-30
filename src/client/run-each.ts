import type { CommandError } from '@/client/use-command';
import type { CommandResult } from '@/data-access/views';

export interface FailedPart<T> {
  part: T;
  error: CommandError;
}

/**
 * Runs one command per part, one after another, and reports each result. A refused part does not
 * stop the others. `keys` holds the idempotency keys: a part whose outcome is unknown keeps its key,
 * so trying again cannot send it twice.
 */
export async function runEach<T>(
  parts: readonly T[],
  keyOf: (part: T) => string,
  keys: Map<string, string>,
  command: (part: T, idempotencyKey: string) => Promise<CommandResult<unknown>>,
): Promise<{ done: T[]; failed: FailedPart<T>[] }> {
  const done: T[] = [];
  const failed: FailedPart<T>[] = [];
  for (const part of parts) {
    const id = keyOf(part);
    const key = keys.get(id) ?? crypto.randomUUID();
    keys.set(id, key);
    try {
      const result = await command(part, key);
      keys.delete(id);
      if (result.ok) done.push(part);
      else failed.push({ part, error: result.error });
    } catch {
      failed.push({
        part,
        error: {
          code: 'INTERNAL',
          message: 'The connection was lost, so this part may not have been sent.',
          action: 'Check your connection and try again. It will not be sent twice.',
          requestId: 'client',
        },
      });
    }
  }
  return { done, failed };
}
