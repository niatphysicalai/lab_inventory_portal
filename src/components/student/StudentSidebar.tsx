'use client';

import {
  Boxes,
  FilePlus2,
  House,
  MessageSquareWarning,
  PackageCheck,
  User,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSyncExternalStore } from 'react';
import { BrandLogo } from '@/components/layout/BrandLogo';
import { SidebarToggleButton } from '@/components/layout/SidebarToggle';
import { cn } from '@/components/ui/cn';
import { NotificationBadge } from '@/components/ui/NotificationBadge';

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  also?: string[];
  count?: number;
  tone?: 'info' | 'warning' | 'danger';
  countLabel?: string;
}

export interface StudentSidebarProps {
  awaitingAcceptance: number;
  labName: string | null;
  user: { name: string };
}

// Shared collapse preference across portal workspaces.
const STORAGE_KEY = 'lab-portal.sidebar-collapsed';
const listeners = new Set<() => void>();
let fallback: boolean | null = null;

function subscribe(cb: () => void) {
  listeners.add(cb);
  const mq = typeof window !== 'undefined' ? window.matchMedia('(max-width: 1279px)') : null;
  mq?.addEventListener('change', cb);
  return () => {
    listeners.delete(cb);
    mq?.removeEventListener('change', cb);
  };
}

function readCollapsed(): boolean {
  try {
    const v = window.localStorage.getItem(STORAGE_KEY);
    if (v === '1') return true;
    if (v === '0') return false;
  } catch {
    if (fallback !== null) return fallback;
  }
  return window.matchMedia('(max-width: 1279px)').matches;
}

/** Calm, focused 5-item student navigation. */
export function StudentSidebar({ awaitingAcceptance, labName, user }: StudentSidebarProps) {
  const pathname = usePathname();
  const collapsed = useSyncExternalStore(subscribe, readCollapsed, () => false);

  const toggle = () => {
    try {
      window.localStorage.setItem(STORAGE_KEY, collapsed ? '0' : '1');
    } catch {
      fallback = !collapsed;
    }
    listeners.forEach((l) => l());
  };

  const items: NavItem[] = [
    { href: '/student', label: 'Home', icon: House },
    { href: '/student/stock', label: 'Stock', icon: Boxes },
    { href: '/student/request', label: 'Request', icon: FilePlus2 },
    {
      href: '/student/my-items',
      label: 'My items',
      icon: PackageCheck,
      also: ['/student/requests'],
      count: awaitingAcceptance,
      tone: 'warning',
      countLabel: 'to accept',
    },
    { href: '/student/issues', label: 'Report issue', icon: MessageSquareWarning },
    { href: '/student/profile', label: 'My profile', icon: User },
  ];

  const active = items
    .filter((i) =>
      [i.href, ...(i.also ?? [])].some((p) =>
        p === '/student' ? pathname === '/student' : pathname === p || pathname.startsWith(`${p}/`),
      ),
    )
    .sort((a, b) => b.href.length - a.href.length)[0];

  const initials =
    user.name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((p) => p[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'ST';

  const campusLabel = labName ?? 'No campus lab assigned';
  const footerTitle = `${user.name} · ${campusLabel}`;

  return (
    <aside
      aria-label="Portal sidebar"
      data-collapsed={collapsed}
      className={cn(
        'relative z-20 my-3.5 ml-3.5 flex shrink-0 flex-col rounded-[24px] bg-surface shadow-rail ring-1 ring-black/[0.06] transition-[width] duration-200 ease-out',
        collapsed ? 'w-[68px]' : 'w-[240px]',
      )}
    >
      <div
        className={cn(
          'flex h-16 shrink-0 items-center overflow-hidden',
          collapsed ? 'justify-center px-2' : 'px-5',
        )}
      >
        <Link
          href="/student"
          className="inline-flex min-w-0 cursor-pointer items-center rounded-sm focus-visible:outline-offset-4"
          aria-label="NxtWave Robotics Lab Portal Home"
        >
          {collapsed ? <BrandLogo variant="compact" /> : <BrandLogo variant="full" />}
        </Link>
      </div>

      <nav aria-label="Main" className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-3 pb-3">
        {items.map((item) => {
          const isActive = item === active;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? 'page' : undefined}
              title={collapsed ? item.label : undefined}
              className={cn(
                'relative my-0.5 flex h-10 cursor-pointer items-center rounded-full text-sm transition-colors duration-150',
                collapsed ? 'justify-center px-0' : 'gap-3 px-3.5',
                isActive
                  ? 'bg-sky font-semibold text-ink shadow-active'
                  : 'font-medium text-ink-2 hover:bg-subtle hover:text-brand-navy',
              )}
            >
              <item.icon
                aria-hidden="true"
                size={18}
                strokeWidth={isActive ? 2 : 1.75}
                className={cn('shrink-0', isActive ? 'text-ink' : 'text-ink-2')}
              />

              {collapsed ? (
                <span className="sr-only">{item.label}</span>
              ) : (
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
              )}

              {item.count ? (
                collapsed ? (
                  <span
                    aria-hidden="true"
                    className="absolute top-1.5 right-2 size-2 rounded-full bg-warning-fg ring-2 ring-surface"
                  />
                ) : null
              ) : null}

              {item.count ? (
                <NotificationBadge
                  count={item.count}
                  tone={item.tone}
                  label={item.countLabel}
                  className={collapsed ? 'sr-only' : 'ml-auto shrink-0'}
                />
              ) : null}
            </Link>
          );
        })}
      </nav>

      <SidebarToggleButton collapsed={collapsed} onToggle={toggle} />

      <div
        className={cn(
          'flex shrink-0 items-center overflow-hidden border-t border-line py-3 text-sm',
          collapsed ? 'justify-center px-2' : 'gap-2.5 px-4',
        )}
        title={footerTitle}
      >
        <span
          aria-hidden="true"
          className="grid size-9 shrink-0 place-items-center rounded-full bg-subtle text-xs font-semibold text-ink"
        >
          {initials}
        </span>
        {collapsed ? (
          <span className="sr-only">{footerTitle}</span>
        ) : (
          <div className="min-w-0">
            <div className="truncate font-medium text-ink">{user.name}</div>
            <div className="truncate text-xs text-ink-3">{campusLabel}</div>
          </div>
        )}
      </div>
    </aside>
  );
}
