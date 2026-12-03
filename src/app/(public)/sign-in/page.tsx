import { homePathFor } from '@/contracts/auth/home-path';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getPageAccess } from '@/data-access/server';
import { Banner } from '@/components/ui/Banner';
import { SignInForm } from '@/app/(public)/sign-in/SignInForm';
import { ChangePasswordForm } from '@/app/(public)/sign-in/ChangePasswordForm';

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
  // A signed-in Lab Manager goes to their own workspace (D-030); role comes only from the session.
  if (access.kind === 'wrong-role' && reason !== 'role' && reason !== 'no-lab') {
    const home = homePathFor(access.user.role);
    if (home) redirect(home);
  }
  const mustChange = access.kind === 'change-password';
  return (
    <div className="flex min-h-dvh flex-col">
      <main className="grid flex-1 place-items-center p-6">
        <div className="w-[400px] rounded-md border border-line bg-surface p-8">
          <p className="mb-6 flex items-center gap-2 font-semibold">
            <span
              aria-hidden
              className="grid size-5 place-items-center rounded-sm border-[1.5px] border-ink text-[11px]"
            >
              L
            </span>
            NxtWave Lab Portal
          </p>
          {mustChange ? (
            <>
              <h1 className="mb-2 text-2xl font-semibold">Set a new password</h1>
              <p className="mb-5 text-sm text-ink-2">
                You signed in with a temporary password. Choose your own password to continue.
              </p>
              <ChangePasswordForm email={access.user.email} />
            </>
          ) : (
            <>
              <h1 className="mb-5 text-2xl font-semibold">Sign in</h1>
              {reason === 'no-lab' ? (
                <Banner tone="info" title="You are not assigned to an active lab." className="mb-4">
                  Ask the Central Manager to assign you to a lab, then sign in again.
                </Banner>
              ) : reason === 'role' || access.kind === 'wrong-role' ? (
                <Banner
                  tone="info"
                  title="This page is not part of your workspace."
                  className="mb-4"
                >
                  Sign in with the account for that role. Screens for Instructors and students are
                  not available yet.
                </Banner>
              ) : null}
              <SignInForm />
              <p className="mt-4 text-sm text-ink-3">
                Students sign in through the NxtWave learning portal.
              </p>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
