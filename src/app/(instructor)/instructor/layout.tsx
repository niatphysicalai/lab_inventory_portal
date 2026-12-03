import { Building2 } from 'lucide-react';
import { requireInstructor } from '@/data-access/instructor-server';
import { getInstructorNavCounts } from '@/data-access/instructor/queries';
import { InstructorSidebar } from '@/components/instructor/InstructorSidebar';
import { SignOutButton } from '@/components/layout/SignOutButton';
import { ToastProvider } from '@/components/ui/Toast';

export const dynamic = 'force-dynamic';

function formatAssignedCampuses(assignedLabs: { name: string }[]): string {
  if (assignedLabs.length === 1) return assignedLabs[0]!.name;
  if (assignedLabs.length <= 3) return assignedLabs.map((l) => l.name).join(' · ');
  return `${assignedLabs.length} assigned campuses`;
}

/**
 * Instructor shell. Every /instructor page is guarded here and every service call re-checks role
 * and assigned campuses from the authenticated database session.
 */
export default async function InstructorLayout({ children }: { children: React.ReactNode }) {
  const { user, assignedLabs } = await requireInstructor();
  const counts = await getInstructorNavCounts();
  const campusSummary = formatAssignedCampuses(assignedLabs);
  const fullCampusList = assignedLabs.map((l) => l.name).join(', ');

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
          <InstructorSidebar
            pendingRequests={counts.pendingRequests}
            assignedLabs={assignedLabs}
            user={user}
          />
          <div className="flex min-w-0 flex-1 flex-col overflow-y-auto">
            <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-4 border-b border-line bg-surface/95 px-4 backdrop-blur-[2px] sm:px-6">
              <div
                className="flex min-w-0 items-center gap-2 text-sm font-medium text-ink"
                title={fullCampusList}
              >
                <Building2
                  aria-hidden="true"
                  size={16}
                  strokeWidth={1.75}
                  className="shrink-0 text-ink-3"
                />
                <span className="truncate tabular">{campusSummary}</span>
              </div>
              <div className="ml-auto flex shrink-0 items-center gap-3 text-sm text-ink-2">
                <span className="hidden truncate sm:inline">{user.name}</span>
                <SignOutButton />
              </div>
            </header>
            <main
              id="main"
              tabIndex={-1}
              className="mx-auto w-full max-w-[1440px] min-w-0 flex-1 px-4 pt-5 pb-12 focus:outline-none sm:px-6"
            >
              {children}
            </main>
          </div>
        </div>
      </div>
    </ToastProvider>
  );
}
