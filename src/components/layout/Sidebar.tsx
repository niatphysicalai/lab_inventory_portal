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

let fallback: boolean | null = null; // used when storage is unavailable

function subscribe(cb: () => void) {
  listeners.add(cb);

  return () => {
    listeners.delete(cb);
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

/** Five groups (Home, Inventory, Movement, Labs, Administration). Counts mean work waiting for the CM. */

export function Sidebar({
  incoming,

  transferRequests,

  problems = 0,

  user,
}: {
  incoming: number;

  transferRequests: number;

  /** Open problem records. */

  problems?: number;

  user: { name: string };
}) {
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

        collapsed ? 'w-14' : 'w-[232px]',
      )}
    >
      <div
        className={cn(
          'flex h-[52px] shrink-0 items-center border-b border-line',

          collapsed ? 'justify-center' : 'gap-2 pr-2 pl-4',
        )}
      >
        <span
          aria-hidden

          className="grid size-6 shrink-0 place-items-center rounded-sm bg-ink text-xs font-semibold text-white"
        >
          L
        </span>

        {collapsed ? null : (
          <span className="min-w-0 flex-1 truncate font-semibold">NxtWave Lab Portal</span>
        )}
      </div>

      <nav aria-label="Main" className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto p-2">
        {groups.map((g, gi) => (
          <div
            key={gi}

            role={g.label ? 'group' : undefined}

            aria-labelledby={g.label ? `nav-g${gi}` : undefined}

            className={gi > 0 && collapsed ? 'mt-2 border-t border-line pt-2' : undefined}
          >
            {g.label ? (
              <h2
                id={`nav-g${gi}`}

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
                    'relative my-0.5 flex h-8 items-center rounded-sm text-sm font-medium',

                    collapsed ? 'justify-center' : 'gap-2.5 px-2',

                    isActive
                      ? 'bg-accent-subtle text-accent before:absolute before:top-1.5 before:bottom-1.5 before:-left-2 before:w-0.5 before:rounded-sm before:bg-accent'
                      : 'text-ink-2 hover:bg-subtle hover:text-ink',
                  )}
                >
                  <item.icon aria-hidden size={16} strokeWidth={1.75} className="shrink-0" />

                  {collapsed ? (
                    <span className="sr-only">{item.label}</span>
                  ) : (
                    <span>{item.label}</span>
                  )}

                  {item.count ? (
                    collapsed ? (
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
                    ) : null
                  ) : null}

                  {item.count ? (
                    <NotificationBadge
                      count={item.count}

                      tone={item.tone}

                      label={item.countLabel}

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
          'flex shrink-0 items-center border-t border-line py-3 text-sm',

          collapsed ? 'justify-center' : 'gap-2.5 px-4',
        )}

        title={collapsed ? `${user.name}, Central Manager` : undefined}
      >
        <span
          aria-hidden

          className="grid size-7 shrink-0 place-items-center rounded-sm bg-selected text-xs font-semibold text-ink-2"
        >
          {initials}
        </span>

        {collapsed ? (
          <span className="sr-only">{user.name}, Central Manager</span>
        ) : (
          <div className="min-w-0">
            <div className="truncate">{user.name}</div>

            <div className="text-xs text-ink-3">Central Manager</div>
          </div>
        )}
      </div>
    </aside>
  );
}
