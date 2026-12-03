import { GlobalSearch } from '@/components/layout/GlobalSearch';
import { SignOutButton } from '@/components/layout/SignOutButton';

/** Top utility header: global item search and account session action. */
export function Header({ userName }: { userName: string }) {
  return (
    <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-4 border-b border-line bg-surface/95 px-4 backdrop-blur-[2px] sm:px-6">
      <GlobalSearch className="w-full max-w-[380px] min-w-0" />
      <div className="ml-auto flex shrink-0 items-center gap-3 text-sm">
        <span className="hidden items-center gap-2 text-ink-2 md:inline-flex">
          <span className="rounded-md border border-accent-line bg-accent-subtle px-2 py-0.5 text-xs font-medium text-brand-navy">
            Central Manager
          </span>
          <span className="sr-only">{userName}</span>
        </span>
        <SignOutButton />
      </div>
    </header>
  );
}
