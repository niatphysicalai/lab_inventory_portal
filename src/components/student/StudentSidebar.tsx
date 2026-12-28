'use client';

import {
  Boxes,
  FilePlus2,
  House,
  MessageSquareWarning,
  PackageCheck,
  PanelLeftClose,
  PanelLeftOpen,
  User,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSyncExternalStore } from 'react';
import { BrandLogo } from '@/components/layout/BrandLogo';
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
        'flex h-full shrink-0 flex-col border-r border-line bg-surface transition-[width] duration-150',
        collapsed ? 'w-[64px]' : 'w-[244px]',
      )}
    >
      <div
        className={cn(
          'flex h-14 shrink-0 items-center border-b border-line',
          collapsed ? 'justify-center px-2' : 'px-4',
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

      <nav
        aria-label="Main"
        className="min-h-0 flex-1 space-y-1 overflow-x-hidden overflow-y-auto p-3"
      >
        {items.map((item) => {
          const isActive = item === active;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? 'page' : undefined}
              title={collapsed ? item.label : undefined}
              className={cn(
                'relative flex h-10 cursor-pointer items-center rounded-md text-sm transition-colors duration-150',
                collapsed ? 'justify-center px-0' : 'gap-2.5 px-3',
                isActive
                  ? 'bg-accent-subtle font-semibold text-brand-navy before:absolute before:top-2 before:bottom-2 before:-left-3 before:w-[3px] before:rounded-r-sm before:bg-accent-bright'
                  : 'font-medium text-ink-2 hover:bg-subtle hover:text-brand-navy',
              )}
            >
              <item.icon
                aria-hidden="true"
                size={18}
                strokeWidth={1.75}
                className={cn('shrink-0', isActive ? 'text-accent' : 'text-ink-3')}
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
                    className="absolute top-2 right-2 size-2 rounded-full bg-warning-fg ring-2 ring-surface"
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

      <div className="shrink-0 border-t border-line p-2.5">
        <button
          type="button"
          onClick={toggle}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!collapsed}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className={cn(
            'flex h-8 w-full cursor-pointer items-center rounded-md text-sm font-medium text-ink-2 transition-colors duration-150 hover:bg-subtle hover:text-brand-navy',
            collapsed ? 'justify-center' : 'gap-2.5 px-2.5',
          )}
        >
          {collapsed ? (
            <PanelLeftOpen aria-hidden="true" size={16} strokeWidth={1.75} />
          ) : (
            <>
              <PanelLeftClose aria-hidden="true" size={16} strokeWidth={1.75} />
              <span>Collapse sidebar</span>
            </>
          )}
        </button>
      </div>

      <div
        className={cn(
          'flex shrink-0 items-center border-t border-line bg-brand-surface/50 py-3 text-sm',
          collapsed ? 'justify-center px-2' : 'gap-2.5 px-4',
        )}
        title={footerTitle}
      >
        <span
          aria-hidden="true"
          className="grid size-8 shrink-0 place-items-center rounded-md border border-accent-line bg-accent-subtle text-xs font-semibold text-brand-navy"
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
