'use client';

import { Check } from 'lucide-react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';

type ToastFn = (message: string) => void;
const ToastContext = createContext<ToastFn>(() => {});

/** One toast at a time, 5 s, paused while hovered or focused (COMPONENT_SPECIFICATIONS §22). */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback<ToastFn>((m) => setMessage(m), []);

  useEffect(() => {
    if (!message || paused) return;
    timer.current = setTimeout(() => setMessage(null), 5000);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [message, paused]);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div role="status" aria-live="polite" className="fixed right-6 bottom-6 z-[60]">
        {message ? (
          <div
            tabIndex={-1}
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
            onFocus={() => setPaused(true)}
            onBlur={() => setPaused(false)}
            className="flex items-center gap-2 rounded-lg bg-brand-navy px-4 py-2.5 text-sm font-medium text-white shadow-overlay"
          >
            <Check aria-hidden size={16} strokeWidth={1.5} />
            {message}
          </div>
        ) : null}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastFn {
  return useContext(ToastContext);
}
