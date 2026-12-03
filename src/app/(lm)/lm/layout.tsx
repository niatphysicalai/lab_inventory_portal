import { requireLabManager } from '@/data-access/lm-server';
import { getLmNavCounts } from '@/data-access/lm/home';
import { LabManagerSidebar } from '@/components/lm/LabManagerSidebar';
import { SignOutButton } from '@/components/layout/SignOutButton';
import { ToastProvider } from '@/components/ui/Toast';

export const dynamic = 'force-dynamic';

/**
 * Lab Manager shell (D-030). Every /lm page is guarded here and every service call re-checks role and lab from
 * the session. There is no global item search: the existing search is not lab-scoped, so it is left out rather
 * than risk showing another campus's items.
 */
export default async function LabManagerLayout({ children }: { children: React.ReactNode }) {
  const { user, lab } = await requireLabManager();
  const counts = await getLmNavCounts();
  return (
    <ToastProvider>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[70] focus:rounded-sm focus:bg-surface focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <div className="flex h-dvh flex-col">
        <div className="flex min-h-0 flex-1">
          <LabManagerSidebar
            labName={lab.name}
            closing={lab.lifecycle === 'CLOSING'}
            counts={counts}
            user={user}
          />
          <div className="flex min-w-0 flex-1 flex-col overflow-y-auto">
            <header className="sticky top-0 z-10 flex h-[52px] shrink-0 items-center gap-4 border-b border-line bg-surface px-6">
              <p className="min-w-0 truncate text-sm font-medium">{lab.name}</p>
              <div className="ml-auto flex shrink-0 items-center gap-3 text-sm text-ink-2">
                <span className="truncate">{user.name}</span>
                <SignOutButton />
              </div>
            </header>
            <main
              id="main"
              tabIndex={-1}
              className="min-w-0 flex-1 px-6 pt-5 pb-12 focus:outline-none"
            >
              {children}
            </main>
          </div>
        </div>
      </div>
    </ToastProvider>
  );
}
