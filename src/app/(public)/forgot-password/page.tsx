import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { homePathFor } from '@/contracts/auth/home-path';
import { getPageAccess } from '@/data-access/server';
import { BrandLogo } from '@/components/layout/BrandLogo';
import { ForgotPasswordForm } from '@/app/(public)/forgot-password/ForgotPasswordForm';

export const metadata: Metadata = { title: 'Forgot password' };
export const dynamic = 'force-dynamic';

export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ niatId?: string }>;
}) {
  const { niatId } = await searchParams;
  const access = await getPageAccess();
  if (access.kind === 'allowed') redirect('/cm');
  if (access.kind === 'change-password') redirect('/sign-in?reason=change-password');
  if (access.kind === 'wrong-role') {
    const ownHome = homePathFor(access.user.role);
    if (ownHome) redirect(ownHome);
  }

  return (
    <div className="dot-board flex min-h-dvh flex-col">
      <header className="mx-auto w-full max-w-[1160px] px-8 py-6">
        <BrandLogo variant="full" />
      </header>

      <main className="mx-auto grid w-full max-w-[1160px] flex-1 grid-cols-1 items-center gap-8 px-8 pb-14 md:grid-cols-[minmax(0,520px)_auto_1fr] md:gap-10">
        <div className="w-full max-w-[520px] justify-self-center rounded-[28px] border border-line-strong bg-surface p-10 shadow-[0_20px_60px_rgb(0_0_0/0.06)] md:justify-self-start">
          <ForgotPasswordForm initialNiatId={niatId ?? ''} />
        </div>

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
