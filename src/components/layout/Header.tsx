import { ChangePasswordButton } from '@/components/layout/ChangePasswordButton';
import { GlobalSearch } from '@/components/layout/GlobalSearch';
import { SignOutButton } from '@/components/layout/SignOutButton';

/** Top utility header: global item search and account session action. */
export function Header({ userName }: { userName: string }) {
  return (
    <header className="sticky top-0 z-10 flex h-16 shrink-0 items-center gap-4 bg-canvas/90 px-4 backdrop-blur-[6px] sm:px-6">
      <GlobalSearch className="w-full max-w-[420px] min-w-0" />
      <div className="ml-auto flex shrink-0 items-center gap-2 text-sm">
        <span className="sr-only">{userName}</span>
        <ChangePasswordButton />
        <SignOutButton />
      </div>
    </header>
  );
}
