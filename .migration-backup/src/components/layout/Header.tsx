import { GlobalSearch } from '@/components/layout/GlobalSearch';
import { SignOutButton } from '@/components/layout/SignOutButton';

/** Header: item search + sign out (COMPONENT_SPECIFICATIONS §2). Breadcrumbs sit in each PageHeader. */
export function Header({ userName }: { userName: string }) {
  return (
    <header className="sticky top-0 z-10 flex h-[52px] shrink-0 items-center gap-4 border-b border-line bg-surface px-6">
      <GlobalSearch />
      <div className="ml-auto flex items-center gap-3 text-sm text-ink-2">
        <span>{userName}</span>
        <SignOutButton />
      </div>
    </header>
  );
}
