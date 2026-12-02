/**
 * Renders the async Next.js-style pages and the /cm layout in the browser. Loaders run in effects; results are
 * kept while a refresh is in flight (like Next), stale results are discarded, and redirect/notFound/errors map to
 * the original redirect, not-found.tsx and error.tsx behaviour.
 */
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import CentralManagerLayout from '@/app/(cm)/cm/layout';
import CentralManagerError from '@/app/(cm)/cm/error';
import Loading from '@/app/(cm)/cm/loading';
import CmNotFound from '@/app/(cm)/cm/not-found';
import { RootNotFound } from '@/app/root-not-found';
import { matchRoute, toSearchRecord } from '@/app/routes';
import { NotFoundSignal, RedirectSignal, navigate, useLocationState } from '@/router';

const SITE = 'Lab Portal';
const PageSlotContext = createContext<ReactNode>(null);

function PageSlot() {
  return <>{useContext(PageSlotContext)}</>;
}

function isCmPath(pathname: string) {
  return pathname === '/cm' || pathname.startsWith('/cm/');
}

function asError(e: unknown): Error {
  return e instanceof Error ? e : new Error(String(e));
}

interface PageState {
  url: string;
  node: ReactNode;
}

export function AppRouter() {
  const { pathname, search, tick } = useLocationState();
  const url = pathname + search;
  const cm = isCmPath(pathname);
  const [retry, setRetry] = useState(0);
  const [layout, setLayout] = useState<ReactNode | null>(null);
  const [layoutError, setLayoutError] = useState<Error | null>(null);
  const [page, setPage] = useState<PageState | null>(null);
  const layoutLoadedRef = useRef(false);

  const reset = () => setRetry((r) => r + 1);

  // /cm layout: guard + sidebar counts. Re-runs on entering /cm, refresh and retry.
  useEffect(() => {
    if (!cm) {
      layoutLoadedRef.current = false;
      setLayout(null);
      setLayoutError(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const node = await CentralManagerLayout({ children: <PageSlot /> });
        if (cancelled) return;
        layoutLoadedRef.current = true;
        setLayout(node);
        setLayoutError(null);
      } catch (e) {
        if (cancelled) return;
        if (e instanceof RedirectSignal) navigate(e.href, { replace: true });
        else setLayoutError(asError(e));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [cm, tick, retry]);

  // Page loader: re-runs on URL change, refresh and retry.
  useEffect(() => {
    let cancelled = false;
    const match = matchRoute(pathname);
    if (!match) {
      document.title = cm ? SITE : `404: This page could not be found. · ${SITE}`;
      setPage({ url, node: cm ? <CmNotFound /> : <RootNotFound /> });
      return;
    }
    const title = match.route.module.metadata?.title;
    (async () => {
      try {
        const node = await match.route.module.default({
          params: Promise.resolve(match.params),
          searchParams: Promise.resolve(toSearchRecord(search)),
        });
        if (cancelled) return;
        document.title = title ? `${title} · ${SITE}` : SITE;
        setPage({ url, node });
      } catch (e) {
        if (cancelled) return;
        if (e instanceof RedirectSignal) {
          navigate(e.href, { replace: true });
        } else if (e instanceof NotFoundSignal) {
          setPage({ url, node: cm ? <CmNotFound /> : <RootNotFound /> });
        } else {
          const error = asError(e);
          console.error(error);
          setPage({
            url,
            node: cm ? (
              <CentralManagerError error={error} reset={reset} />
            ) : (
              <RootError error={error} reset={reset} />
            ),
          });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, tick, retry]);

  // A different URL shows loading.tsx (inside the layout) until the new page resolves.
  const content = page && page.url === url ? page.node : cm ? <Loading /> : null;

  if (!cm) return <>{content}</>;
  if (layoutError) {
    return (
      <main className="px-6 pt-5 pb-12">
        <CentralManagerError error={layoutError} reset={reset} />
      </main>
    );
  }
  if (!layout) return null;
  return <PageSlotContext.Provider value={content}>{layout}</PageSlotContext.Provider>;
}

function RootError({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <CentralManagerError error={error} reset={reset} />
    </main>
  );
}
