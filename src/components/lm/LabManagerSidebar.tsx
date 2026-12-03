'use client';

import {
  ArrowLeftRight,
  Boxes,
  CalendarCheck,
  ClipboardCheck,
  DoorClosed,
  HandHelping,
  House,
  Inbox,
  PanelLeftClose,
  PanelLeftOpen,
  Send,
  Undo2,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSyncExternalStore } from 'react';
import { BrandMark } from '@/components/brand/BrandMark';
import { cn } from '@/components/ui/cn';
import { NotificationBadge } from '@/components/ui/NotificationBadge';

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Extra path prefixes that keep this item active (item pages belong to Stock). */
  also?: string[];
  count?: number;
  tone?: 'info' | 'warning' | 'danger';
}

export interface LabManagerSidebarProps {
  labName: string;
  /** The "Close the lab" item exists only while the lab is Closing. */
  closing: boolean;
  counts: {
    incoming: number;
    requests: number;
    toShip: number;
    handover: number;
    returns: number;
  };
  user: { name: string };
}

// Same key as the Central Manager sidebar: one saved choice per browser.
const STORAGE_KEY = 'lab-portal.sidebar-collapsed';
const listeners = new Set<() => void>();
let fallback: boolean | null = null; // used when storage is unavailable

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

/** Lab Manager navigation. Counts mean work waiting for the Lab Manager (hidden at 0). */
export function LabManagerSidebar({ labName, closing, counts, user }: LabManagerSidebarProps) {
  const pathname = usePathname();
  // Saved choice wins; with none saved, narrow windows start as an icon rail. The server renders expanded.
  const collapsed = useSyncExternalStore(subscribe, readCollapsed, () => false);
  const toggle = () => {
    try {
      window.localStorage.setItem(STORAGE_KEY, collapsed ? '0' : '1');
    } catch {
      fallback = !collapsed; // kept for this page view only
    }
    listeners.forEach((l) => l());
  };

  const groups: { label: string | null; items: NavItem[] }[] = [
    { label: null, items: [{ href: '/lm', label: 'Home', icon: House }] },
    {
      label: 'Inventory',
      items: [{ href: '/lm/stock', label: 'Stock', icon: Boxes, also: ['/lm/items'] }],
    },
    {
      label: 'Requests and movement',
      items: [
        {
          href: '/lm/incoming',
          label: 'Incoming',
          icon: Inbox,
          count: counts.incoming,
          tone: 'info',
        },
        {
          href: '/lm/requests',
          label: 'Requests',
          icon: ArrowLeftRight,
          count: counts.requests,
          tone: 'warning',
        },
        { href: '/lm/to-ship', label: 'To ship', icon: Send, count: counts.toShip, tone: 'info' },
      ],
    },
    {
      label: 'Student operations',
      items: [
        {
          href: '/lm/handover',
          label: 'Hand over',
          icon: HandHelping,
          count: counts.handover,
          tone: 'warning',
        },
        { href: '/lm/returns', label: 'Returns', icon: Undo2, count: counts.returns, tone: 'info' },
      ],
    },
    {
      label: 'Lab operations',
      items: [
        { href: '/lm/audits', label: 'Audits', icon: ClipboardCheck },
        { href: '/lm/day-end', label: 'Day-End Checklist', icon: CalendarCheck },
        ...(closing
          ? [{ href: '/lm/closing', label: 'Close the lab', icon: DoorClosed } satisfies NavItem]
          : []),
      ],
    },
  ];

  const all = groups.flatMap((g) => g.items);
  // The most specific matching item wins.
  const active = all
    .filter((i) =>
      [i.href, ...(i.also ?? [])].some((p) =>
        p === '/lm' ? pathname === '/lm' : pathname === p || pathname.startsWith(`${p}/`),
      ),
    )
    .sort((a, b) => b.href.length - a.href.length)[0];

  const initials = user.name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('');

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
          href="/lm"
          className="inline-flex min-w-0 items-center rounded-sm focus-visible:outline-offset-4"
          aria-label={`NxtWave Robotics Lab Portal, ${labName}`}
        >
          {collapsed ? (
            <BrandMark variant="compact" />
          ) : (
            <BrandMark variant="full" subtitle={labName} />
          )}
        </Link>
      </div>

      <nav aria-label="Main" className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto p-2">
        {groups.map((g, gi) => (
          <div
            key={gi}
            role={g.label ? 'group' : undefined}
            aria-labelledby={g.label ? `lm-nav-g${gi}` : undefined}
            className={gi > 0 && collapsed ? 'mt-2 border-t border-line pt-2' : undefined}
          >
            {g.label ? (
              <h2
                id={`lm-nav-g${gi}`}
                className={
                  collapsed
                    ? 'sr-only'
                    : 'mx-2 mt-4 mb-1 text-[11px] font-semibold tracking-wide text-ink-3 uppercase'
                }
              >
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
                  title={collapsed ? item.label : undefined}
                  className={cn(
                    'relative my-0.5 flex h-9 cursor-pointer items-center rounded-md text-sm transition-colors duration-150',
                    collapsed ? 'justify-center px-0' : 'gap-2.5 px-2.5',
                    isActive
                      ? 'bg-accent-subtle font-semibold text-brand-navy before:absolute before:top-1.5 before:bottom-1.5 before:-left-2 before:w-[3px] before:rounded-r-sm before:bg-accent-bright'
                      : 'font-medium text-ink-2 hover:bg-subtle hover:text-brand-navy',
                  )}
                >
                  <item.icon aria-hidden size={16} strokeWidth={1.75} className="shrink-0" />
                  {collapsed ? (
                    <span className="sr-only">{item.label}</span>
                  ) : (
                    <span>{item.label}</span>
                  )}
                  {item.count && collapsed ? (
                    <span
                      aria-hidden
                      className={cn(
                        'absolute top-0.5 right-1 size-2 rounded-full',
                        item.tone === 'danger'
                          ? 'bg-danger-solid'
                          : item.tone === 'warning'
                            ? 'bg-warning-fg'
                            : 'bg-accent',
                      )}
                    />
                  ) : null}
                  {item.count ? (
                    <NotificationBadge
                      count={item.count}
                      tone={item.tone}
                      className={collapsed ? 'sr-only' : 'ml-auto'}
                    />
                  ) : null}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="shrink-0 border-t border-line p-2">
        <button
          type="button"
          onClick={toggle}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!collapsed}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className={cn(
            'flex h-8 w-full items-center rounded-sm text-sm text-ink-2 hover:bg-subtle hover:text-ink',
            collapsed ? 'justify-center' : 'gap-2.5 px-2',
          )}
        >
          {collapsed ? (
            <PanelLeftOpen aria-hidden size={16} strokeWidth={1.75} />
          ) : (
            <>
              <PanelLeftClose aria-hidden size={16} strokeWidth={1.75} />
              Collapse
            </>
          )}
        </button>
      </div>

      <div
        className={cn(
          'flex shrink-0 items-center border-t border-line bg-brand-surface/60 py-3 text-sm',
          collapsed ? 'justify-center px-2' : 'gap-2.5 px-4',
        )}
        title={collapsed ? `${user.name}, Lab Manager` : undefined}
      >
        <span
          aria-hidden
          className="grid size-8 shrink-0 place-items-center rounded-md bg-brand-navy text-xs font-semibold text-white"
        >
          {initials}
        </span>
        {collapsed ? (
          <span className="sr-only">{user.name}, Lab Manager</span>
        ) : (
          <div className="min-w-0">
            <div className="truncate">{user.name}</div>
            <div className="text-xs text-ink-3">Lab Manager</div>
          </div>
        )}
      </div>
    </aside>
  );
}
