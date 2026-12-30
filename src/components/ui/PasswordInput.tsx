'use client';

import { Eye, EyeOff } from 'lucide-react';
import { useState, type ComponentProps } from 'react';
import { cn } from '@/components/ui/cn';
import { inputClass } from '@/components/ui/Field';

/** Password input with an inline show/hide visibility toggle. */
export function PasswordInput({ className, ...rest }: Omit<ComponentProps<'input'>, 'type'>) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <input
        {...rest}
        type={visible ? 'text' : 'password'}
        className={cn(inputClass, 'pr-11', className)}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        title={visible ? 'Hide password' : 'Show password'}
        className="absolute top-1/2 right-1.5 grid size-8 -translate-y-1/2 cursor-pointer place-items-center rounded-md text-ink-2 transition-colors duration-150 hover:bg-subtle hover:text-ink"
      >
        {visible ? (
          <EyeOff aria-hidden="true" size={16} strokeWidth={1.75} />
        ) : (
          <Eye aria-hidden="true" size={16} strokeWidth={1.75} />
        )}
      </button>
    </div>
  );
}
