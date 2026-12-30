'use client';
import { useState } from 'react';
import { Modal } from '@/components/ui/Modal';
/* eslint-disable @next/next/no-img-element */
import { Package } from 'lucide-react';
import { cn } from '@/components/ui/cn';

type ThumbnailSize = 'sm' | 'md' | 'lg';

const SIZE_CLASSES: Record<ThumbnailSize, string> = {
  sm: 'size-9 rounded-md p-0.5',
  md: 'size-12 rounded-md p-1',
  lg: 'h-32 w-full rounded-md p-2',
};

/**
 * Product thumbnail for inventory items. Renders the component image when available,
 * or a subtle neutral placeholder icon when `src` is missing (for card/detail layouts).
 */
export function ItemThumbnail({
  src,
  alt,
  size = 'sm',
  showPlaceholder = false,
  className,
}: {
  src?: string | null;
  alt: string;
  size?: ThumbnailSize;
  showPlaceholder?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  if (!src) {
    if (!showPlaceholder) return null;
    return (
      <div
        aria-hidden="true"
        className={cn(
          'grid shrink-0 place-items-center border border-line bg-subtle text-ink-3',
          SIZE_CLASSES[size],
          className,
        )}
      >
        <Package size={size === 'lg' ? 28 : 16} strokeWidth={1.5} />
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        aria-label={`Enlarge ${alt}`}
        onClick={() => setOpen(true)}
        className={cn(
          'flex cursor-zoom-in hover:border-accent shrink-0 items-center justify-center overflow-hidden border border-line bg-surface',
          SIZE_CLASSES[size],
          className,
        )}
      >
        <img src={src} alt={alt} loading="lazy" className="max-h-full max-w-full object-contain" />
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={alt} size="lg">
        <img src={src} alt={alt} className="h-[65vh] w-full object-contain" />
      </Modal>
    </>
  );
}
