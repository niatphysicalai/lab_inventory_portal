import { homePathFor } from '@/contracts/auth/home-path';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getPageAccess } from '@/data-access/server';
import { BrandLogo } from '@/components/layout/BrandLogo';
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
                  Staff sign in
                </h1>
                <p className="mb-6 text-sm text-ink-2">
                  Sign in with your NxtWave work email to manage lab inventory.
                </p>
                {reason === 'no-lab' ? (
                  <Banner
                    tone="info"
                    title="You are not assigned to an active lab."
                    className="mb-5"
                  >
                    Ask the Central Manager to assign you to a lab, then sign in again.
                  </Banner>
                ) : reason === 'role' || access.kind === 'wrong-role' ? (
                  <Banner
                    tone="info"
                    title="This page is not part of your workspace."
                    className="mb-5"
                  >
                    Sign in with the account for that role. Screens for Instructors and students are
                    not available yet.
                  </Banner>
                ) : null}
                <SignInForm />
                <p className="mt-5 border-t border-line pt-4 text-xs text-ink-3">
                  Students sign in through the NxtWave learning portal.
                </p>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
