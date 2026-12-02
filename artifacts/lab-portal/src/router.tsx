/**
 * Local browser routing module (replaces `next/navigation` after the Vite migration).
 * Plain `<a href>` links are intercepted globally and turned into client-side navigations.
 */
import { useMemo, useSyncExternalStore } from 'react';

const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');

export interface LocationState {
  pathname: string;
  search: string;
  /** Increments on router.refresh() so loaders re-run without a URL change. */
  tick: number;
}

function stripBase(pathname: string): string {
  if (BASE && pathname.startsWith(BASE)) return pathname.slice(BASE.length) || '/';
  return pathname || '/';
}

function readLocation(tick: number): LocationState {
  return { pathname: stripBase(window.location.pathname), search: window.location.search, tick };
}

let state: LocationState = readLocation(0);
const listeners = new Set<() => void>();

function emit(next: LocationState) {
  state = next;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function toUrl(href: string): URL {
  const url = new URL(href, window.location.href);
  if (href.startsWith('/') && BASE && !url.pathname.startsWith(BASE)) {
    url.pathname = BASE + url.pathname;
  }
  return url;
}

export function navigate(href: string, options: { replace?: boolean; scroll?: boolean } = {}) {
  const url = toUrl(href);
  if (url.origin !== window.location.origin) {
    window.location.assign(url.href);
    return;
  }
  const target = url.pathname + url.search + url.hash;
  if (options.replace) window.history.replaceState(null, '', target);
  else window.history.pushState(null, '', target);
  emit(readLocation(state.tick));
  if (options.scroll !== false && !url.hash) {
    window.scrollTo(0, 0);
    document.getElementById('main')?.parentElement?.scrollTo(0, 0);
  }
}

export function refresh() {
  emit(readLocation(state.tick + 1));
}

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => emit(readLocation(state.tick)));
  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const anchor = (event.target as Element | null)?.closest?.('a');
    if (!anchor || !anchor.hasAttribute('href')) return;
    if (anchor.target && anchor.target !== '_self') return;
    if (anchor.hasAttribute('download')) return;
    const raw = anchor.getAttribute('href') ?? '';
    if (raw.startsWith('#') || /^(mailto|tel):/i.test(raw)) return;
    const url = new URL(anchor.href, window.location.href);
    if (url.origin !== window.location.origin) return;
    if (url.pathname.startsWith(`${BASE}/api/`)) return;
    event.preventDefault();
    navigate(url.pathname + url.search + url.hash);
  });
}

export function useLocationState(): LocationState {
  return useSyncExternalStore(subscribe, () => state);
}

export interface AppRouterInstance {
  push(href: string, options?: { scroll?: boolean }): void;
  replace(href: string, options?: { scroll?: boolean }): void;
  refresh(): void;
  back(): void;
  forward(): void;
  prefetch(href: string): void;
}

const router: AppRouterInstance = {
  push: (href, options) => navigate(href, { scroll: options?.scroll }),
  replace: (href, options) => navigate(href, { replace: true, scroll: options?.scroll }),
  refresh,
  back: () => window.history.back(),
  forward: () => window.history.forward(),
  prefetch: () => {},
};

export function useRouter(): AppRouterInstance {
  return router;
}

export function usePathname(): string {
  return useLocationState().pathname;
}

export function useSearchParams(): URLSearchParams {
  const { search } = useLocationState();
  return useMemo(() => new URLSearchParams(search), [search]);
}

/** Thrown by `redirect()`; the route renderer turns it into a replace navigation. */
export class RedirectSignal extends Error {
  constructor(public readonly href: string) {
    super(`Redirect to ${href}`);
  }
}

/** Thrown by `notFound()`; the route renderer shows the nearest not-found view. */
export class NotFoundSignal extends Error {
  constructor() {
    super('Not found');
  }
}

export function redirect(href: string): never {
  throw new RedirectSignal(href);
}

export function notFound(): never {
  throw new NotFoundSignal();
}
