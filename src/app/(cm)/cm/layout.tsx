import { getDataSource, requireCentralManagerContext } from '@/data-access/server';
import { getHttpRuntime } from '@/server/http/runtime';
import { countOpenStudentIssues } from '@/server/services/overview/student-issues-service';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { ToastProvider } from '@/components/ui/Toast';

export const dynamic = 'force-dynamic';

/** Central Manager shell. Every /cm page is guarded here (and every command re-checks server-side). */
export default async function CentralManagerLayout({ children }: { children: React.ReactNode }) {
  const { user, ctx } = await requireCentralManagerContext();
  const data = getDataSource();
  // Incoming = hand-backs and campus-request shipments in transit (D-030); Requests = Waiting Lab Manager
  // requests; Problems = every record (never resolved in the portal, Q-02, Q-31). One query, same as Home.
  const runtime = await getHttpRuntime();
  const [counts, openStudentIssues] = await Promise.all([
    data.getNavCounts(),
    countOpenStudentIssues(runtime.deps.db, ctx),
  ]);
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
          <Sidebar
            incoming={counts.incoming}
            transferRequests={counts.requests}
            problems={counts.problems}
            studentIssues={openStudentIssues}
            user={user}
          />
          <div className="flex min-w-0 flex-1 flex-col overflow-y-auto">
            <Header userName={user.name} />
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
