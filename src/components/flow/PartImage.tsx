/* eslint-disable @next/next/no-img-element */
import { Package } from 'lucide-react';
import { cn } from '@/components/ui/cn';

/** Plain part photo with a neutral stand-in; size and shape come from `className`. */
export function PartImage({ src, className }: { src?: string | null; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid shrink-0 grid-cols-1 grid-rows-1 place-items-center overflow-hidden bg-[#f4f5f1] text-ink-3',
        className,
      )}
    >
      {src ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          className="size-full object-contain mix-blend-multiply"
        />
      ) : (
        <Package size={18} strokeWidth={1.5} />
      )}
    </span>
  );
}
