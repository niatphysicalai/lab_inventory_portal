import type { z } from 'zod';

export type RawSearchParams = Record<string, string | string[] | undefined>;

/** Parses page search params with a contract schema; invalid values fall back to the schema defaults. */
export function parseQuery<S extends z.ZodType>(schema: S, raw: RawSearchParams): z.infer<S> {
  const flat: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (value === undefined || value === '') continue;
    flat[key] = value;
  }
  const parsed = schema.safeParse(flat);
  if (parsed.success) return parsed.data;
  // Drop only the invalid keys and try again, so one bad filter does not reset everything.
  for (const issue of parsed.error.issues) {
    const key = issue.path[0];
    if (typeof key === 'string') delete flat[key];
  }
  const retry = schema.safeParse(flat);
  return retry.success ? retry.data : schema.parse({});
}

export function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Builds a URL with updated params (null/'' removes a key). Page resets to 1 unless set. */
export function withParams(
  path: string,
  current: RawSearchParams,
  changes: Record<string, string | null | undefined>,
): string {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(current)) {
    if (value === undefined) continue;
    for (const v of Array.isArray(value) ? value : [value]) sp.append(key, v);
  }
  if (!('page' in changes)) sp.delete('page');
  for (const [key, value] of Object.entries(changes)) {
    sp.delete(key);
    if (value) sp.set(key, value);
  }
  const qs = sp.toString();
  return qs ? `${path}?${qs}` : path;
}
