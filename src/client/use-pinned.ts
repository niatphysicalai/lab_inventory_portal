'use client';

import { useState, type MouseEvent } from 'react';

/**
 * Click shows one entry; Ctrl or Cmd + click pins several side by side.
 * When `allowEmpty` is false (default), falls back to the first entry.
 * When `allowEmpty` is true, unpinning the last item clears the selection cleanly.
 */
export function usePinned<T extends { id: string }>(
  entries: T[],
  initialId?: string | null,
  options?: { allowEmpty?: boolean },
) {
  const allowEmpty = options?.allowEmpty ?? false;
  // `null` = initial untouched state (auto-shows first entry when available); `[]` = explicitly cleared.
  const [ids, setIds] = useState<string[] | null>(initialId ? [initialId] : null);

  const chosen = ids === null ? entries.slice(0, 1) : entries.filter((e) => ids.includes(e.id));
  const pinned = chosen.length > 0 ? chosen : allowEmpty && ids !== null ? [] : entries.slice(0, 1);
  const pinnedIds = pinned.map((e) => e.id);

  return {
    pinned,
    isPinned: (id: string) => pinnedIds.includes(id),
    select: (id: string, e: MouseEvent) => {
      if (!e.ctrlKey && !e.metaKey) return setIds([id]);
      if (!pinnedIds.includes(id)) return setIds([...pinnedIds, id]);
      if (allowEmpty || pinnedIds.length > 1) setIds(pinnedIds.filter((x) => x !== id));
    },
    unpin: (id: string) => {
      const next = pinnedIds.filter((x) => x !== id);
      setIds(allowEmpty ? next : next.length > 0 ? next : null);
    },
  };
}
