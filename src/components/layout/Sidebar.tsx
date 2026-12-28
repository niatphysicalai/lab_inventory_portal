'use client';

import {
  ArrowLeftRight,
  Boxes,
  Building2,
  CalendarCheck,
  ClipboardCheck,
  House,
  Inbox,
  ListChecks,
  MessageSquareWarning,
  PanelLeftClose,
  PanelLeftOpen,
  Send,
  TriangleAlert,
  Upload,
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
  /** Extra path prefixes that keep this item active (e.g. item pages belong to Stock). */
  also?: string[];
  count?: number;
  tone?: 'info' | 'warning' | 'danger';
  countLabel?: string;
}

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

/** Five groups (Home, Inventory, Movement, Labs, Administration). Counts reflect live work waiting for the CM. */
export function Sidebar({
  incoming,
  transferRequests,
  problems = 0,
  studentIssues = 0,
  user,
}: {
  incoming: number;
  transferRequests: number;
  /** Open problem records. */
  problems?: number;
  /** Open student issue escalations. */
  studentIssues?: number;
  user: { name: string };
}) {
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

  const groups: { label: string | null; items: NavItem[] }[] = [
    { label: null, items: [{ href: '/cm', label: 'Home', icon: House }] },
    {
      label: 'Inventory',
      items: [
        { href: '/cm/stock', label: 'Stock', icon: Boxes, also: ['/cm/items'] },
        { href: '/cm/stock/upload', label: 'Upload stock', icon: Upload },
        {
          href: '/cm/problems',
          label: 'Problems',
          icon: TriangleAlert,
          count: problems,
          tone: 'danger',
          countLabel: 'open',
        },
      ],
    },
    {
      label: 'Movement',
      items: [
        { href: '/cm/send', label: 'Send to lab', icon: Send },
        { href: '/cm/incoming', label: 'Incoming', icon: Inbox, count: incoming, tone: 'info' },
        {
          href: '/cm/requests',
          label: 'Requests',
          icon: ArrowLeftRight,
          also: ['/cm/transfers'],
          count: transferRequests,
          tone: 'warning',
        },
      ],
    },
    {
      label: 'Labs',
      items: [
        { href: '/cm/labs', label: 'Labs', icon: Building2 },
        { href: '/cm/audits', label: 'Audits', icon: ClipboardCheck },
        { href: '/cm/day-end', label: 'Day-End Checklist', icon: CalendarCheck },
        {
          href: '/cm/student-issues',
          label: 'Student issues',
          icon: MessageSquareWarning,
          count: studentIssues,
          tone: 'warning',
          countLabel: 'open',
        },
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
  const active = all
    .filter((i) =>
      [i.href, ...(i.also ?? [])].some((p) =>
        p === '/cm' ? pathname === '/cm' : pathname === p || pathname.startsWith(`${p}/`),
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
          href="/cm"
          className="inline-flex min-w-0 items-center rounded-sm focus-visible:outline-offset-4"
          aria-label="NxtWave Robotics Lab Portal Home"
        >
          {collapsed ? <BrandLogo variant="compact" /> : <BrandLogo variant="full" />}
        </Link>
      </div>

      <nav aria-label="Main" className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto p-2.5">
        {groups.map((g, gi) => (
          <div
            key={gi}
            role={g.label ? 'group' : undefined}
            aria-labelledby={g.label ? `nav-g${gi}` : undefined}
            className={gi > 0 && collapsed ? 'mt-2.5 border-t border-line pt-2.5' : undefined}
          >
            {g.label ? (
              <h2
                id={`nav-g${gi}`}
                className={
                  collapsed
                    ? 'sr-only'
                    : 'mx-2.5 mt-4 mb-1.5 text-[11px] font-semibold tracking-[0.06em] text-ink-3 uppercase'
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
                      ? 'bg-accent-subtle font-semibold text-brand-navy before:absolute before:top-1.5 before:bottom-1.5 before:-left-2.5 before:w-[3px] before:rounded-r-sm before:bg-accent-bright'
                      : 'font-medium text-ink-2 hover:bg-subtle hover:text-brand-navy',
                  )}
                >
                  <item.icon
                    aria-hidden
                    size={17}
                    strokeWidth={isActive ? 2 : 1.75}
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
                        aria-hidden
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
          </div>
        ))}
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
            <PanelLeftOpen aria-hidden size={16} strokeWidth={1.75} />
          ) : (
            <>
              <PanelLeftClose aria-hidden size={16} strokeWidth={1.75} />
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
        title={collapsed ? `${user.name}, Central Manager` : undefined}
      >
        <span
          aria-hidden
          className="grid size-8 shrink-0 place-items-center rounded-md bg-brand-navy text-xs font-semibold text-white"
        >
          {initials}
        </span>
        {collapsed ? (
          <span className="sr-only">{user.name}, Central Manager</span>
        ) : (
          <div className="min-w-0">
            <div className="truncate font-medium text-ink">{user.name}</div>
            <div className="truncate text-xs text-ink-3">Central Manager</div>
          </div>
        )}
      </div>
    </aside>
  );
}
