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
    <div className="dot-board flex min-h-dvh flex-col">
      <header className="mx-auto w-full max-w-[1160px] px-8 py-6">
        <BrandLogo variant="full" />
      </header>

      <main className="mx-auto grid w-full max-w-[1160px] flex-1 grid-cols-1 items-center gap-8 px-8 pb-14 md:grid-cols-[minmax(0,520px)_auto_1fr] md:gap-10">
        <div className="w-full max-w-[520px] justify-self-center rounded-[28px] border border-line-strong bg-surface p-10 shadow-[0_20px_60px_rgb(0_0_0/0.06)] md:justify-self-start">
          <div>
            {mustChange ? (
              <>
                <h1 className="mb-1.5 text-[32px] leading-[1.1] font-medium tracking-[-0.03em] text-ink">
                  Set a new password
                </h1>
                <p className="mb-7 text-base text-ink-2">
                  {access.viaOtp
                    ? 'You signed in with a one-time code. Choose a new password now, or skip to go straight to your workspace.'
                    : 'You signed in with the default password. Choose your own password and add a recovery email or phone number, or skip for now.'}
                </p>
                <ChangePasswordForm
                  niatId={access.user.niatId}
                  email={access.user.email}
                  phone={access.user.phone}
                  viaOtp={access.viaOtp}
                />
              </>
            ) : (
              <>
                <h1 className="mb-1 text-[32px] leading-[1.1] font-medium tracking-[-0.03em] text-ink">
                  Sign in
                </h1>
                <p className="mb-7 text-base text-ink-2">Sign in with your NIAT ID and password.</p>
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
