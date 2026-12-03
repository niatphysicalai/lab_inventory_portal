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
                  Staff sign in
                </h1>
                <p className="mb-6 text-sm text-ink-2">
                  Sign in with your NxtWave work email to manage lab inventory.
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
                        Student sign in (NxtWave SSO)
                      </h2>
                      <p className="mt-1 text-xs leading-relaxed text-ink-2">
                        Students sign in through NxtWave SSO via the NxtWave learning portal.
                        NxtWave SSO configuration is handled by the NxtWave learning portal
                        integration and does not use a separate password here.
                      </p>
                    </div>
                  </div>
                </section>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
