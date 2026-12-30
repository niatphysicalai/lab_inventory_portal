'use client';

import { Minus, Plus, RotateCcw } from 'lucide-react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { cn } from '@/components/ui/cn';

const LIMIT = 720;
const clampPan = (v: number) => Math.max(-LIMIT, Math.min(LIMIT, v));
const clampZoom = (v: number) => Math.round(Math.max(0.5, Math.min(1.5, v)) * 10) / 10;
const HOME = { x: 0, y: 0 };

export interface DotBoardContextValue {
  zoom: number;
  resetTick: number;
  ctrlHeld: boolean;
  setItemMoved: (id: string, moved: boolean) => void;
  nextZIndex: () => number;
}

const DotBoardContext = createContext<DotBoardContextValue>({
  zoom: 1,
  resetTick: 0,
  ctrlHeld: false,
  setItemMoved: () => {},
  nextZIndex: () => 1,
});

export function useDotBoard() {
  return useContext(DotBoardContext);
}

/**
 * Dotted board: drag empty space to pan, Ctrl + wheel or buttons to zoom,
 * and Ctrl + drag any DraggableBoardItem to place it freely anywhere on the canvas.
 */
export function DotBoard({ children, className }: { children: ReactNode; className?: string }) {
  const board = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const zCounter = useRef(10);
  const [pan, setPan] = useState(HOME);
  const [zoom, setZoom] = useState(1);
  const [dragging, setDragging] = useState(false);
  const [ctrlHeld, setCtrlHeld] = useState(false);
  const [resetTick, setResetTick] = useState(0);
  const [movedIds, setMovedIds] = useState<ReadonlySet<string>>(() => new Set());

  useEffect(() => {
    const el = board.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      setZoom((z) => clampZoom(z + (e.deltaY < 0 ? 0.1 : -0.1)));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Control' || e.key === 'Meta') setCtrlHeld(true);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Control' || e.key === 'Meta') setCtrlHeld(false);
    };
    const onBlur = () => setCtrlHeld(false);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  const setItemMoved = useCallback((id: string, isMoved: boolean) => {
    setMovedIds((prev) => {
      if (isMoved === prev.has(id)) return prev;
      const next = new Set(prev);
      if (isMoved) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  const nextZIndex = useCallback(() => {
    zCounter.current += 1;
    return zCounter.current;
  }, []);

  const ctx = useMemo<DotBoardContextValue>(
    () => ({ zoom, resetTick, ctrlHeld, setItemMoved, nextZIndex }),
    [zoom, resetTick, ctrlHeld, setItemMoved, nextZIndex],
  );

  function start(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || e.pointerType === 'touch') return;
    if ((e.target as HTMLElement).closest('[data-board-card], button, a, input, textarea, dialog'))
      return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, x: e.clientX - pan.x, y: e.clientY - pan.y };
    setDragging(true);
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== e.pointerId) return;
    setPan({
      x: clampPan(e.clientX - drag.current.x),
      y: clampPan(e.clientY - drag.current.y),
    });
  }
  function end(e: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== e.pointerId) return;
    drag.current = null;
    setDragging(false);
  }

  const hasBoardMove = pan.x !== 0 || pan.y !== 0 || zoom !== 1;
  const hasAnyMove = hasBoardMove || movedIds.size > 0;
  const step = 20 * zoom;
  const zoomButton =
    'grid size-8 cursor-pointer place-items-center rounded-full transition-colors duration-150 hover:bg-neutral-bg disabled:cursor-not-allowed disabled:text-ink-disabled';

  return (
    <DotBoardContext.Provider value={ctx}>
      <div
        ref={board}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        style={{
          backgroundSize: `${step}px ${step}px`,
          backgroundPosition: `${pan.x}px ${pan.y}px`,
        }}
        className={cn(
          'dot-board relative flex min-h-[calc(100dvh-9rem)] min-w-0 flex-col overflow-hidden rounded-[28px] border border-line',
          dragging ? 'cursor-grabbing select-none' : 'cursor-grab',
          className,
        )}
      >
        <div
          style={
            hasBoardMove
              ? { transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})` }
              : undefined
          }
          className={cn(
            'flex min-w-0 flex-1 flex-col pb-20',
            !dragging && 'transition-transform duration-300',
          )}
        >
          {children}
        </div>

        <div className="absolute bottom-5 left-5 z-40 flex cursor-default items-center rounded-full border border-line-strong bg-surface p-1 shadow-rail">
          <button
            type="button"
            aria-label="Zoom out"
            disabled={zoom <= 0.5}
            onClick={() => setZoom((z) => clampZoom(z - 0.1))}
            className={zoomButton}
          >
            <Minus aria-hidden size={16} strokeWidth={1.75} />
          </button>
          <span aria-live="polite" className="tabular min-w-[52px] text-center text-sm font-medium">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            aria-label="Zoom in"
            disabled={zoom >= 1.5}
            onClick={() => setZoom((z) => clampZoom(z + 0.1))}
            className={zoomButton}
          >
            <Plus aria-hidden size={16} strokeWidth={1.75} />
          </button>
        </div>
        {hasAnyMove ? (
          <button
            type="button"
            onClick={() => {
              setPan(HOME);
              setZoom(1);
              setResetTick((t) => t + 1);
              setMovedIds(new Set());
            }}
            className="absolute right-5 bottom-5 z-40 inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border border-line-strong bg-surface px-4 text-sm font-medium shadow-rail transition-colors duration-150 hover:bg-sky"
          >
            <RotateCcw aria-hidden size={14} strokeWidth={1.75} />
            Reset view
          </button>
        ) : null}
      </div>
    </DotBoardContext.Provider>
  );
}
