import { GraduationCap } from 'lucide-react';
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
    <div className="flex min-h-dvh flex-col bg-canvas">
      <div className="h-1 w-full bg-brand-navy" aria-hidden />
      <main className="grid flex-1 place-items-center p-6">
        <div className="w-full max-w-[420px] overflow-hidden rounded-lg border border-line bg-surface shadow-card">
          <div className="border-b border-line bg-brand-surface/70 px-8 py-5">
            <BrandLogo variant="full" subtitle="Robotics Lab Portal" />
          </div>
          <div className="p-8">
            {mustChange ? (
              <>
                <h1 className="mb-1.5 text-2xl font-semibold tracking-[-0.02em] text-brand-navy">
                  Set a new password
                </h1>
                <p className="mb-6 text-sm text-ink-2">
                  You signed in with a temporary password. Choose your own password to continue.
                </p>
                <ChangePasswordForm email={access.user.email} />
              </>
            ) : (
              <>
                <h1 className="mb-1 text-2xl font-semibold tracking-[-0.02em] text-brand-navy">
                  Sign in
                </h1>
                <p className="mb-6 text-sm text-ink-2">
                  Staff sign in with a work email. Students use NxtWave SSO or the development
                  preview below.
                </p>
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
                <h2 className="mb-3 text-sm font-semibold text-ink">Staff sign in</h2>
                <SignInForm />
                <section
                  aria-labelledby="student-sso-heading"
                  className="mt-6 rounded-md border border-line bg-brand-surface/60 p-4"
                >
                  <div className="flex items-start gap-2.5">
                    <GraduationCap
                      aria-hidden="true"
                      size={17}
                      strokeWidth={1.75}
                      className="mt-0.5 shrink-0 text-accent"
                    />
                    <div className="min-w-0">
                      <h2
                        id="student-sso-heading"
                        className="text-sm font-semibold text-brand-navy"
                      >
                        Student sign in (real accounts)
                      </h2>
                      <p className="mt-1 text-xs leading-relaxed text-ink-2">
                        Real students use NxtWave SSO, but provider login is not configured in this
                        portal yet. For development testing, choose a Demo Campus account below.
                      </p>
                    </div>
                  </div>
                </section>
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
      </main>
    </div>
  );
}
