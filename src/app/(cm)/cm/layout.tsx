import { getDataSource, requireCentralManager } from '@/data-access/server';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { ToastProvider } from '@/components/ui/Toast';

export const dynamic = 'force-dynamic';

/** Central Manager shell. Every /cm page is guarded here (and every command re-checks server-side). */
export default async function CentralManagerLayout({ children }: { children: React.ReactNode }) {
  const user = await requireCentralManager();
  const data = getDataSource();
  const [incoming, waiting, problems] = await Promise.all([
    data.listShipments({ kind: 'LAB_HANDBACK', state: 'IN_TRANSIT', page: 1, pageSize: 1 }),
    data.listTransferRequests({ state: 'WAITING', page: 1, pageSize: 1 }),
    // Problem records are never resolved in the portal, so every record is open (Q-02, Q-31).
    data.listProblems({ page: 1, pageSize: 1 }),
  ]);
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
          <Sidebar
            incoming={incoming.page.total}
            transferRequests={waiting.page.total}
            problems={problems.page.total}
            user={user}
          />
          <div className="flex min-w-0 flex-1 flex-col overflow-y-auto">
            <Header userName={user.name} />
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
