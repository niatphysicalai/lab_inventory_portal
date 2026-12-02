'use client';

import {
  ArrowLeftRight,
  Boxes,
  Building2,
  ClipboardCheck,
  House,
  Inbox,
  ListChecks,
  Send,
  TriangleAlert,
  Upload,
  Users,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/components/ui/cn';

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Extra path prefixes that keep this item active (e.g. item pages belong to Stock). */
  also?: string[];
  count?: number;
}

/** Five groups, eleven PRD screens (INFORMATION_ARCHITECTURE §1). Counts mean work waiting for the CM. */
export function Sidebar({
  incoming,
  transferRequests,
  user,
}: {
  incoming: number;
  transferRequests: number;
  user: { name: string };
}) {
  const pathname = usePathname();
  const groups: { label: string | null; items: NavItem[] }[] = [
    { label: null, items: [{ href: '/cm', label: 'Home', icon: House }] },
    {
      label: 'Inventory',
      items: [
        { href: '/cm/stock', label: 'Stock', icon: Boxes, also: ['/cm/items'] },
        { href: '/cm/stock/upload', label: 'Upload stock', icon: Upload },
        { href: '/cm/problems', label: 'Problems', icon: TriangleAlert },
      ],
    },
    {
      label: 'Movement',
      items: [
        { href: '/cm/send', label: 'Send to lab', icon: Send },
        { href: '/cm/incoming', label: 'Incoming', icon: Inbox, count: incoming },
        {
          href: '/cm/transfers',
          label: 'Transfer requests',
          icon: ArrowLeftRight,
          count: transferRequests,
        },
      ],
    },
    {
      label: 'Labs',
      items: [
        { href: '/cm/labs', label: 'Labs', icon: Building2 },
        { href: '/cm/audits', label: 'Audits and day-end', icon: ClipboardCheck },
      ],
    },
    {
      label: 'Administration',
      items: [
        { href: '/cm/people', label: 'People', icon: Users },
        { href: '/cm/settings/checklist', label: 'Checklist settings', icon: ListChecks },
      ],
    },
  ];
  const all = groups.flatMap((g) => g.items);
  // The most specific matching item wins (so /cm/stock/upload activates Upload stock, not Stock).
  const active = all
    .filter((i) =>
      [i.href, ...(i.also ?? [])].some((p) =>
        p === '/cm' ? pathname === '/cm' : pathname === p || pathname.startsWith(`${p}/`),
      ),
    )
    .sort((a, b) => b.href.length - a.href.length)[0];

  return (
    <aside
      aria-label="Portal sidebar"
      className="flex h-full w-[232px] shrink-0 flex-col border-r border-line bg-canvas"
    >
      <div className="flex h-[52px] items-center gap-2 border-b border-line px-4 font-semibold">
        <span
          aria-hidden
          className="grid size-5 place-items-center rounded-sm border-[1.5px] border-ink text-[11px]"
        >
          L
        </span>
        NxtWave Lab Portal
      </div>
      <nav aria-label="Main" className="flex-1 overflow-y-auto p-2">
        {groups.map((g, gi) => (
          <div
            key={gi}
            role={g.label ? 'group' : undefined}
            aria-labelledby={g.label ? `nav-g${gi}` : undefined}
          >
            {g.label ? (
              <h2 id={`nav-g${gi}`} className="mx-2 mt-4 mb-1 text-xs font-medium text-ink-3">
                {g.label}
              </h2>
            ) : null}
            {g.items.map((item) => {
              const isActive = item === active;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'relative my-0.5 flex h-8 items-center gap-2.5 rounded-sm px-2 text-sm font-medium',
                    isActive
                      ? 'bg-selected text-ink before:absolute before:top-1.5 before:bottom-1.5 before:-left-2 before:w-0.5 before:rounded-sm before:bg-accent'
                      : 'text-ink-2 hover:bg-subtle hover:text-ink',
                  )}
                >
                  <item.icon aria-hidden size={16} strokeWidth={1.5} />
                  <span>{item.label}</span>
                  {item.count ? (
                    <span className="ml-auto rounded-sm border border-neutral-line bg-neutral-bg px-1.5 text-xs leading-[18px] text-neutral-fg">
                      {item.count > 99 ? '99+' : item.count}
                      <span className="sr-only"> waiting</span>
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
      <div className="flex items-center gap-2.5 border-t border-line px-4 py-3 text-sm">
        <span
          aria-hidden
          className="grid size-7 place-items-center rounded-sm bg-selected text-xs font-semibold text-ink-2"
        >
          {user.name
            .split(' ')
            .map((p) => p[0])
            .slice(0, 2)
            .join('')}
        </span>
        <div>
          {user.name}
          <div className="text-xs text-ink-3">Central Manager</div>
        </div>
      </div>
    </aside>
  );
}
