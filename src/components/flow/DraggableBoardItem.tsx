'use client';

import { GripHorizontal } from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { useDotBoard } from '@/components/flow/DotBoard';
import { cn } from '@/components/ui/cn';

const DRAG_THRESHOLD_PX = 4;

interface DragSession {
  pointerId: number;
  startClientX: number;
  startClientY: number;
  originX: number;
  originY: number;
  moved: boolean;
  fromHandle: boolean;
}

/**
 * Wraps any card or flowchart inside a `DotBoard` so it can be freely positioned anywhere on the canvas:
 * - Hold Ctrl (or Cmd on macOS) and drag anywhere on the item, OR
 * - Drag the minimal 6-dot grip centered cleanly underneath the item (never overlaps card content).
 *
 * All moved items snap back cleanly via `DotBoard`'s single global "Reset view" button.
 */
export function DraggableBoardItem({
  id,
  label,
  children,
  className,
  handleClassName,
}: {
  id: string;
  label: string;
  children: ReactNode;
  className?: string;
  handleClassName?: string;
}) {
  const { zoom, resetTick, ctrlHeld, setItemMoved, nextZIndex } = useDotBoard();
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [zIndex, setZIndex] = useState<number | undefined>(undefined);
  const [dragging, setDragging] = useState(false);

  const session = useRef<DragSession | null>(null);
  const suppressNextClick = useRef(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const isMoved = pos.x !== 0 || pos.y !== 0;

  useEffect(() => {
    setItemMoved(id, isMoved);
  }, [id, isMoved, setItemMoved]);

  useEffect(() => {
    return () => setItemMoved(id, false);
  }, [id, setItemMoved]);

  const lastResetTick = useRef(resetTick);
  useEffect(() => {
    if (resetTick !== lastResetTick.current) {
      lastResetTick.current = resetTick;
      setPos({ x: 0, y: 0 });
      setZIndex(undefined);
    }
  }, [resetTick]);

  function beginDrag(e: PointerEvent<HTMLElement>, fromHandle: boolean) {
    if (e.button !== 0) return;
    if (!fromHandle && !e.ctrlKey && !e.metaKey) return;
    if (!fromHandle && (e.target as HTMLElement).closest('input, textarea, select')) return;

    e.stopPropagation();
    e.preventDefault();

    setZIndex(nextZIndex());
    session.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originX: pos.x,
      originY: pos.y,
      moved: fromHandle,
      fromHandle,
    };

    if (fromHandle) {
      setDragging(true);
      containerRef.current?.setPointerCapture(e.pointerId);
    }
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const s = session.current;
    if (!s || s.pointerId !== e.pointerId) return;
    const dx = e.clientX - s.startClientX;
    const dy = e.clientY - s.startClientY;

    if (!s.moved) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
      s.moved = true;
      setDragging(true);
      e.currentTarget.setPointerCapture(e.pointerId);
    }

    setPos({
      x: Math.round(s.originX + dx / zoom),
      y: Math.round(s.originY + dy / zoom),
    });
  }

  function finishDrag(e: PointerEvent<HTMLDivElement>) {
    const s = session.current;
    if (!s || s.pointerId !== e.pointerId) return;
    if (s.moved && !s.fromHandle) {
      suppressNextClick.current = true;
      window.setTimeout(() => {
        suppressNextClick.current = false;
      }, 0);
    }
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    session.current = null;
    setDragging(false);
  }

  function onClickCapture(e: MouseEvent<HTMLDivElement>) {
    if (!suppressNextClick.current) return;
    suppressNextClick.current = false;
    e.preventDefault();
    e.stopPropagation();
  }

  return (
    <div
      ref={containerRef}
      data-board-card
      onPointerDown={(e) => beginDrag(e, false)}
      onPointerMove={onPointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      onClickCapture={onClickCapture}
      style={{
        transform: isMoved ? `translate3d(${pos.x}px, ${pos.y}px, 0)` : undefined,
        zIndex,
      }}
      className={cn(
        'group/draggable relative flex min-w-0 flex-col items-center',
        dragging
          ? 'cursor-grabbing select-none [&_*]:cursor-grabbing!'
          : ctrlHeld
            ? 'cursor-grab'
            : undefined,
        !dragging && 'transition-transform duration-200 ease-out',
        dragging && 'drop-shadow-[0_18px_32px_rgb(0_0_0/0.16)]',
        className,
      )}
    >
      <div className="relative w-full min-w-0">{children}</div>

      {/* Minimal 6-dot drag grip centered neatly underneath the card */}
      <button
        type="button"
        onPointerDown={(e) => beginDrag(e, true)}
        aria-label={`Drag to move ${label}`}
        title="Drag to move (or hold Ctrl and drag anywhere on the card)"
        className={cn(
          'mt-1.5 inline-flex h-5 items-center justify-center rounded-full px-3 text-ink-3 transition-all duration-150 hover:bg-surface/90 hover:text-ink hover:shadow-card',
          dragging
            ? 'cursor-grabbing bg-ink! text-white! opacity-100'
            : ctrlHeld
              ? 'cursor-grab bg-surface/80 text-ink opacity-100'
              : 'cursor-grab opacity-45 group-focus-within/draggable:opacity-100 group-hover/draggable:opacity-100',
          handleClassName,
        )}
      >
        <GripHorizontal aria-hidden="true" size={16} strokeWidth={2} />
      </button>
    </div>
  );
}
