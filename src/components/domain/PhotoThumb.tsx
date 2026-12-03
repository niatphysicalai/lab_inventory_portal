'use client';

import { ImageIcon } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { cn } from '@/components/ui/cn';

/**
 * Evidence thumbnail + viewer (COMPONENT_SPECIFICATIONS §17). Read-only: no replace or delete.
 * If the image can't be loaded (e.g. development seed records that have no image file), a labelled
 * placeholder says so instead of a broken image.
 */
export function PhotoThumb({
  url,
  label,
  description,
  small = false,
}: {
  url: string;
  label: string;
  description: string;
  small?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const missing = failed || !url;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`View ${label.toLowerCase()} photo. ${description}`}
        className={cn(
          'grid cursor-pointer place-items-center overflow-hidden rounded-md border border-line bg-[repeating-linear-gradient(45deg,var(--color-neutral-bg)_0_6px,var(--color-subtle)_6px_12px)] text-ink-3 transition-colors duration-150 hover:border-accent',
          small ? 'size-9' : 'size-16',
        )}
      >
        {missing ? (
          <ImageIcon aria-hidden size={16} strokeWidth={1.5} />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- authorised photo route, not a static asset
          <img
            src={url}
            alt=""
            className="size-full object-cover"
            onError={() => setFailed(true)}
          />
        )}
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={`${label} photo`}
        size="lg"
        footer={<Button onClick={() => setOpen(false)}>Close</Button>}
      >
        {missing ? (
          <div className="grid h-80 place-items-center rounded-md border border-line bg-subtle text-center text-ink-2">
            <div>
              <ImageIcon aria-hidden size={20} strokeWidth={1.5} className="mx-auto text-ink-3" />
              <p className="mt-2">This photo can&apos;t be shown right now.</p>
            </div>
          </div>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- authorised photo route
          <img
            src={url}
            alt={`${label} photo. ${description}`}
            className="max-h-[60vh] w-full rounded-md object-contain"
            onError={() => setFailed(true)}
          />
        )}
        <p className="mt-3 text-ink-2">{description}</p>
        <p className="mt-1 text-xs text-ink-3">Photos can&apos;t be edited, replaced or deleted.</p>
      </Modal>
    </>
  );
}
