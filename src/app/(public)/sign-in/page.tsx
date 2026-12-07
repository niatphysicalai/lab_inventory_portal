import Link from 'next/link';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { homePathFor } from '@/contracts/auth/home-path';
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
  // A signed-in user goes to their own workspace (D-030); role comes only from the session.
  const ownHome = access.kind === 'wrong-role' ? homePathFor(access.user.role) : null;
  if (ownHome && reason !== 'role' && reason !== 'no-lab') {
    redirect(ownHome);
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
                  Sign in
                </h1>
                <p className="mb-6 text-sm text-ink-2">Sign in with your email and password.</p>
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
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
