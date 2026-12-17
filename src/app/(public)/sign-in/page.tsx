import Link from 'next/link';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { homePathFor } from '@/contracts/auth/home-path';
import { getPageAccess } from '@/data-access/server';
import { BrandLogo } from '@/components/layout/BrandLogo';
import { Banner } from '@/components/ui/Banner';
import { SignInForm } from '@/app/(public)/sign-in/SignInForm';
import { ChangePasswordForm } from '@/app/(public)/sign-in/ChangePasswordForm';
import { StudentPreviewPicker } from '@/components/student/StudentPreviewPicker';
import {
  isDemoStudentPreviewEnabled,
  listDemoStudentPreviewAccounts,
} from '@/server/auth/dev-student-preview';
import { getHttpRuntime } from '@/server/http/runtime';

export const metadata: Metadata = { title: 'Sign in' };
export const dynamic = 'force-dynamic';

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string }>;
}) {
  const { reason } = await searchParams;
  const access = await getPageAccess();
  if (access.kind === 'allowed') redirect('/cm');
  // A signed-in user goes to their own workspace (D-030); role comes only from the session.
  const ownHome = access.kind === 'wrong-role' ? homePathFor(access.user.role) : null;
  if (ownHome && reason !== 'role' && reason !== 'no-lab') {
    redirect(ownHome);
  }
  const mustChange = access.kind === 'change-password';
  const demoStudentsEnabled = isDemoStudentPreviewEnabled();
  const demoStudents = demoStudentsEnabled
    ? await listDemoStudentPreviewAccounts((await getHttpRuntime()).deps.db)
    : [];
  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-canvas">
      <div className="h-1 w-full bg-brand-navy" aria-hidden />

      <main className="relative z-10 mx-auto grid w-full max-w-5xl flex-1 grid-cols-1 items-center gap-8 p-6 md:grid-cols-[minmax(0,400px)_auto_1fr] md:gap-10 md:px-10">
        <div className="w-full max-w-[400px] justify-self-center rounded-lg border border-line bg-surface p-8 shadow-card md:justify-self-start">
          <div className="mb-6">
            <BrandLogo variant="full" />
          </div>
          <div>
            {mustChange ? (
              <>
                <h1 className="mb-1.5 text-2xl font-semibold tracking-[-0.02em] text-brand-navy">
                  Set a new password
                </h1>
                <p className="mb-6 text-sm text-ink-2">
                  You signed in with the default password. Choose your own password, or skip for now
                  to continue.
                </p>
                <ChangePasswordForm niatId={access.user.niatId} email={access.user.email} />
              </>
            ) : (
              <>
                <h1 className="mb-1 text-2xl font-semibold tracking-[-0.02em] text-brand-navy">
                  Sign in
                </h1>
                <p className="mb-6 text-sm text-ink-2">Sign in with your NIAT ID and password.</p>
                {reason === 'no-lab' ? (
                  <Banner
                    tone="info"
                    title="You are not assigned to an active campus lab."
                    className="mb-5"
                  >
                    Ask the Central Manager to assign you to an active campus lab, then sign in
                    again.
                  </Banner>
                ) : reason === 'role' || access.kind === 'wrong-role' ? (
                  <Banner
                    tone="info"
                    title="This page is not part of your workspace."
                    className="mb-5"
                    actions={
                      ownHome ? (
                        <Link
                          href={ownHome}
                          className="cursor-pointer text-sm font-medium text-accent underline underline-offset-2 transition-colors duration-150 hover:text-accent-hover"
                        >
                          Return to your workspace
                        </Link>
                      ) : undefined
                    }
                  >
                    Sign in with the account for that role, or return to your own workspace.
                  </Banner>
                ) : null}
                <SignInForm />
                {demoStudentsEnabled ? (
                  <section
                    aria-labelledby="student-preview-heading"
                    className="mt-5 rounded-md border border-warning-line bg-warning-bg/35 p-4"
                  >
                    <h2 id="student-preview-heading" className="text-sm font-semibold text-ink">
                      Test the student interface
                    </h2>
                    <p className="mt-1 mb-3 text-xs leading-relaxed text-ink-2">
                      Development-only demo access. Anyone with this preview link can open one of
                      these test student accounts. No password or real SSO is used.
                    </p>
                    <StudentPreviewPicker
                      variant="compact"
                      students={demoStudents.map(({ id, name, email }) => ({
                        id,
                        name,
                        email: email ?? '',
                      }))}
                    />
                  </section>
                ) : null}
              </>
            )}
          </div>
        </div>

        {/* Collab × divider between sign-in card and title */}
        <div
          aria-hidden="true"
          className="signin-collab-cross pointer-events-none hidden items-center justify-center select-none md:flex"
        >
          <svg
            width="28"
            height="28"
            viewBox="0 0 28 28"
            fill="none"
            className="text-brand-navy/30"
          >
            <path
              d="M6 6L22 22M22 6L6 22"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
        </div>

        {/* Clean static editorial typography on the right side */}
        <div
          aria-hidden="true"
          className="pointer-events-none hidden select-none md:flex md:flex-col md:items-start md:justify-center md:text-left"
        >
          <p className="signin-backdrop-title text-[clamp(2.25rem,4.2vw,3.75rem)] leading-[1.04] font-semibold tracking-[-0.035em]">
            Robotics
            <br />
            Lab Portal
          </p>
          <div className="signin-backdrop-rule mt-4 h-px w-20 bg-gradient-to-r from-brand-navy/25 to-transparent" />
        </div>
      </main>
    </div>
  );
}
