'use client';

import { cn } from '@/components/ui/cn';

/**
 * Minimal rounded-square sidebar toggle glyph (outer squircle + inset left divider)
 * shared across Central Manager, Lab Manager, Instructor, and Student sidebars.
 */
export function SidebarToggleIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0"
    >
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <line x1="8.75" y1="7.5" x2="8.75" y2="16.5" />
    </svg>
  );
}

/**
 * Unified sidebar open/close control with floating tooltip when collapsed.
 */
export function SidebarToggleButton({
  collapsed,
  onToggle,
}: {
  collapsed: boolean;
  onToggle: () => void;
}) {
  const label = collapsed ? 'Open sidebar' : 'Close sidebar';

  return (
    <div className="shrink-0 border-t border-line p-2.5">
      <div className="relative">
        <button
          type="button"
          onClick={onToggle}
          aria-label={label}
          aria-expanded={!collapsed}
          title={collapsed ? undefined : label}
          className={cn(
            'peer flex h-9 cursor-pointer items-center text-sm font-medium text-ink-2 transition-colors duration-150 hover:bg-subtle hover:text-ink',
            collapsed
              ? 'mx-auto w-9 justify-center rounded-xl'
              : 'w-full gap-3 rounded-full px-3.5',
          )}
        >
          <SidebarToggleIcon size={18} />
          {collapsed ? null : <span className="truncate">{label}</span>}
        </button>

        {collapsed ? (
          <span
            role="tooltip"
            className="pointer-events-none absolute top-1/2 left-full z-50 ml-3 hidden -translate-y-1/2 rounded-lg bg-[#1c1d21] px-2.5 py-1.5 text-xs font-medium whitespace-nowrap text-white shadow-overlay peer-hover:block peer-focus-visible:block"
          >
            {label}
          </span>
        ) : null}
      </div>
    </div>
  );
}
