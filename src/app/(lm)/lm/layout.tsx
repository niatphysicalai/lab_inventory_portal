import { requireLabManager } from '@/data-access/lm-server';
import { getLmNavCounts } from '@/data-access/lm/home';
import { LabManagerSidebar } from '@/components/lm/LabManagerSidebar';
import { ChangePasswordButton } from '@/components/layout/ChangePasswordButton';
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
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[70] focus:rounded-md focus:border focus:border-accent focus:bg-surface focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-brand-navy focus:shadow-overlay"
      >
        Skip to content
      </a>
      <div className="flex h-dvh flex-col bg-canvas">
        <div className="flex min-h-0 flex-1">
          <LabManagerSidebar
            labName={lab.name}
            closing={lab.lifecycle === 'CLOSING'}
            counts={counts}
            user={user}
          />
          <div className="flex min-w-0 flex-1 flex-col overflow-y-auto">
            <header className="sticky top-0 z-10 flex h-16 shrink-0 items-center justify-end gap-2 bg-canvas/90 px-4 text-sm backdrop-blur-[6px] sm:px-6">
              <ChangePasswordButton />
              <SignOutButton />
            </header>
            <main
              id="main"
              tabIndex={-1}
              className="mx-auto w-full max-w-[1560px] min-w-0 flex-1 px-4 pt-3 pb-12 focus:outline-none sm:px-6"
            >
              {children}
            </main>
          </div>
        </div>
      </div>
    </ToastProvider>
  );
}
