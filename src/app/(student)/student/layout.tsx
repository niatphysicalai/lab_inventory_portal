import { Building2 } from 'lucide-react';
import { requireStudent } from '@/data-access/student-server';
import { getStudentNavCounts } from '@/data-access/student/queries';
import { StudentSidebar } from '@/components/student/StudentSidebar';
import { SignOutButton } from '@/components/layout/SignOutButton';
import { ToastProvider } from '@/components/ui/Toast';
import {
  isDemoStudentPreviewEmail,
  isDemoStudentPreviewEnabled,
} from '@/server/auth/dev-student-preview';
import { StudentPreviewNotice } from './StudentPreviewNotice';

export const dynamic = 'force-dynamic';

/**
 * Student Portal shell. Every /student page is guarded here and scoped strictly to the
 * signed-in student's own records and campus lab.
 */
export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const { user, lab } = await requireStudent();
  const counts = await getStudentNavCounts();
  const labLabel = lab ? lab.name : 'No campus lab assigned';
  const isDemoPreview = isDemoStudentPreviewEnabled() && isDemoStudentPreviewEmail(user.email);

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
          <StudentSidebar
            awaitingAcceptance={counts.awaitingAcceptance}
            labName={lab?.name ?? null}
            user={user}
          />
          <div className="flex min-w-0 flex-1 flex-col overflow-y-auto">
            <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-4 border-b border-line bg-surface/95 px-4 backdrop-blur-[2px] sm:px-6">
              <div className="flex min-w-0 items-center gap-2 text-sm font-medium text-ink">
                <Building2
                  aria-hidden="true"
                  size={16}
                  strokeWidth={1.75}
                  className="shrink-0 text-ink-3"
                />
                <span className="truncate">{labLabel}</span>
              </div>
              <div className="ml-auto flex shrink-0 items-center gap-3 text-sm text-ink-2">
                <span className="hidden truncate sm:inline">{user.name}</span>
                <SignOutButton />
              </div>
            </header>
            {isDemoPreview ? <StudentPreviewNotice /> : null}
            <main
              id="main"
              tabIndex={-1}
              className="mx-auto w-full max-w-[1200px] min-w-0 flex-1 px-4 pt-5 pb-12 focus:outline-none sm:px-6"
            >
              {children}
            </main>
          </div>
        </div>
      </div>
    </ToastProvider>
  );
}
