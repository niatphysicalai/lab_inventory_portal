import { requireStudent } from '@/data-access/student-server';
import { getStudentNavCounts } from '@/data-access/student/queries';
import { StudentSidebar } from '@/components/student/StudentSidebar';
import { ChangePasswordButton } from '@/components/layout/ChangePasswordButton';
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
            <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center justify-end gap-2 border-b border-line bg-surface/95 px-4 backdrop-blur-[2px] sm:px-6">
              <ChangePasswordButton />
              <SignOutButton />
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
