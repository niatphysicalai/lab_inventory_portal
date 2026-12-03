'use client';

import {
  Boxes,
  ClipboardCheck,
  House,
  PanelLeftClose,
  PanelLeftOpen,
  Users,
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
  /** Extra path prefixes that keep this item active (e.g. item detail pages belong to Stock). */
  also?: string[];
  count?: number;
  tone?: 'info' | 'warning' | 'danger';
  countLabel?: string;
}

export interface InstructorSidebarProps {
  pendingRequests: number;
  assignedLabs: { id: string; name: string }[];
  user: { name: string };
}

// Same key as the Central Manager and Lab Manager sidebars: one saved choice per browser.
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

function formatCampusSummary(assignedLabs: { name: string }[]): string {
  if (assignedLabs.length === 1) return assignedLabs[0]!.name;
  if (assignedLabs.length > 1) return `${assignedLabs.length} campuses`;
  return 'Instructor';
}

/** Instructor navigation: Home, Requests to approve, Stock, and Student records. */
export function InstructorSidebar({ pendingRequests, assignedLabs, user }: InstructorSidebarProps) {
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
    { href: '/instructor', label: 'Home', icon: House },
    {
      href: '/instructor/requests',
      label: 'Requests to approve',
      icon: ClipboardCheck,
      count: pendingRequests,
      tone: 'warning',
      countLabel: 'waiting for approval',
    },
    {
      href: '/instructor/stock',
      label: 'Stock',
      icon: Boxes,
      also: ['/instructor/items'],
    },
    { href: '/instructor/students', label: 'Student records', icon: Users },
  ];

  const active = items
    .filter((i) =>
      [i.href, ...(i.also ?? [])].some((p) =>
        p === '/instructor'
          ? pathname === '/instructor'
          : pathname === p || pathname.startsWith(`${p}/`),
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
      .toUpperCase() || 'IN';

  const campusSummary = formatCampusSummary(assignedLabs);
  const fullCampusList = assignedLabs.map((l) => l.name).join(', ');
  const footerTitle = fullCampusList
    ? `${user.name} · Instructor (${fullCampusList})`
    : `${user.name} · Instructor`;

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
          href="/instructor"
          className="inline-flex min-w-0 cursor-pointer items-center rounded-sm focus-visible:outline-offset-4"
          aria-label="NxtWave Robotics Lab Portal Instructor Home"
        >
          {collapsed ? (
            <BrandLogo variant="compact" />
          ) : (
            <BrandLogo variant="full" subtitle="Instructor" />
          )}
        </Link>
      </div>

      <nav aria-label="Main" className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto p-2.5">
        {items.map((item) => {
          const isActive = item === active;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? 'page' : undefined}
              title={collapsed ? item.label : undefined}
              className={cn(
                'relative my-0.5 flex h-9 cursor-pointer items-center rounded-md text-sm transition-colors duration-150',
                collapsed ? 'justify-center px-0' : 'gap-2.5 px-2.5',
                isActive
                  ? 'bg-accent-subtle font-semibold text-brand-navy before:absolute before:top-1.5 before:bottom-1.5 before:-left-2.5 before:w-[3px] before:rounded-r-sm before:bg-accent-bright'
                  : 'font-medium text-ink-2 hover:bg-subtle hover:text-brand-navy',
              )}
            >
              <item.icon
                aria-hidden="true"
                size={17}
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
                    className={cn(
                      'absolute top-1.5 right-2 size-2 rounded-full ring-2 ring-surface',
                      item.tone === 'danger'
                        ? 'bg-danger-solid'
                        : item.tone === 'warning'
                          ? 'bg-warning-fg'
                          : 'bg-accent-bright',
                    )}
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
          'flex shrink-0 items-center border-t border-line bg-brand-surface/60 py-3 text-sm',
          collapsed ? 'justify-center px-2' : 'gap-2.5 px-4',
        )}
        title={footerTitle}
      >
        <span
          aria-hidden="true"
          className="grid size-8 shrink-0 place-items-center rounded-md bg-brand-navy text-xs font-semibold text-white"
        >
          {initials}
        </span>
        {collapsed ? (
          <span className="sr-only">{footerTitle}</span>
        ) : (
          <div className="min-w-0">
            <div className="truncate font-medium text-ink">{user.name}</div>
            <div className="truncate text-xs text-ink-3 tabular">
              {assignedLabs.length > 0 ? `Instructor · ${campusSummary}` : 'Instructor'}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
