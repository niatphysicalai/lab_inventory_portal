'use client';

import { Camera, ImageIcon } from 'lucide-react';
import type { PhotoPosition } from '@/contracts';
import { PHOTO_POSITIONS } from '@/contracts/domain/enums';
import { formatDateTime } from '@/client/format';
import { PhotoThumb } from '@/components/domain/PhotoThumb';
import { cn } from '@/components/ui/cn';
import { PHOTO_POSITION_LABEL, type BorrowingPhoto } from '@/data-access/views-lm-borrowing';

export interface HandoverPhotoGalleryProps {
  handoverPhotos: Partial<Record<PhotoPosition, BorrowingPhoto>>;
  legacyHandoverPhoto?: BorrowingPhoto | null;
  returnPhoto?: BorrowingPhoto | null;
  handedOverAt?: string | null;
  returnedAt?: string | null;
  returnProblemRecorded?: boolean;
  compact?: boolean;
  showEmpty?: boolean;
  className?: string;
}

/**
 * Read-only gallery of the Lab Manager's 4-sided handover photos (Front, Back, Left, Right),
 * legacy single handover photo, and optional return inspection photo.
 * Strictly read-only: no upload, replace, or delete controls.
 */
export function HandoverPhotoGallery({
  handoverPhotos,
  legacyHandoverPhoto = null,
  returnPhoto = null,
  handedOverAt = null,
  returnedAt = null,
  returnProblemRecorded = false,
  compact = false,
  showEmpty = false,
  className,
}: HandoverPhotoGalleryProps) {
  const hasFourPhotos = PHOTO_POSITIONS.some((pos) => Boolean(handoverPhotos[pos]));
  const hasAnyHandover = hasFourPhotos || Boolean(legacyHandoverPhoto);
  const handedWhen = handedOverAt ? ` on ${formatDateTime(handedOverAt)} IST` : '';
  const returnedWhen = returnedAt ? ` on ${formatDateTime(returnedAt)} IST` : '';

  if (!hasAnyHandover && !returnPhoto) {
    if (!showEmpty) return null;
    return (
      <div
        className={cn(
          'flex items-center gap-2 rounded-md border border-line bg-subtle/60 px-3.5 py-2.5 text-sm text-ink-2',
          className,
        )}
      >
        <Camera aria-hidden="true" size={16} strokeWidth={1.75} className="shrink-0 text-ink-3" />
        <span>No handover or return photos have been recorded for this request yet.</span>
      </div>
    );
  }

  return (
    <div className={cn('min-w-0 space-y-3', className)}>
      {hasFourPhotos ? (
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-xs font-semibold tracking-[0.02em] text-ink-2 uppercase">
              <Camera aria-hidden="true" size={14} strokeWidth={1.75} className="text-ink-3" />
              Handover photos (4 sides)
            </p>
            {handedOverAt ? (
              <span className="tabular text-xs text-ink-3">
                Taken {formatDateTime(handedOverAt)} IST
              </span>
            ) : null}
          </div>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {PHOTO_POSITIONS.map((position) => {
              const photo = handoverPhotos[position];
              const slotLabel = PHOTO_POSITION_LABEL[position];
              return (
                <li
                  key={position}
                  className={cn(
                    'flex min-w-0 flex-col items-center justify-center gap-2 rounded-md border border-line bg-brand-surface/60 text-center',
                    compact ? 'p-2' : 'p-3',
                  )}
                >
                  {photo ? (
                    <PhotoThumb
                      url={photo.url}
                      label={`Handover — ${slotLabel}`}
                      description={`${slotLabel} photograph recorded by the Lab Manager at handover${handedWhen}.`}
                      small={compact}
                    />
                  ) : (
                    <span
                      aria-label={`${slotLabel} photo unavailable`}
                      className={cn(
                        'grid place-items-center rounded-md border border-dashed border-line bg-subtle text-ink-3',
                        compact ? 'size-9' : 'size-16',
                      )}
                    >
                      <ImageIcon aria-hidden="true" size={16} strokeWidth={1.75} />
                    </span>
                  )}
                  <span className="text-xs font-medium text-ink-2">{slotLabel}</span>
                </li>
              );
            })}
          </ul>
        </div>
      ) : legacyHandoverPhoto ? (
        <div className="min-w-0">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-[0.02em] text-ink-2 uppercase">
            <Camera aria-hidden="true" size={14} strokeWidth={1.75} className="text-ink-3" />
            Handover photo
          </p>
          <div className="flex min-w-0 items-center gap-3 rounded-md border border-line bg-brand-surface/60 p-3">
            <PhotoThumb
              url={legacyHandoverPhoto.url}
              label="Handover"
              description={`Handover photograph recorded by the Lab Manager${handedWhen}.`}
              small={compact}
            />
            <div className="min-w-0 text-sm">
              <p className="font-medium text-ink">Handover condition photo</p>
              <p className="mt-0.5 text-xs text-ink-2">
                Recorded with a single handover photo before four-sided photos were required.
                {handedOverAt ? (
                  <span className="tabular"> Taken {formatDateTime(handedOverAt)} IST.</span>
                ) : null}
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {returnPhoto ? (
        <div className="min-w-0">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-[0.02em] text-ink-2 uppercase">
            <Camera aria-hidden="true" size={14} strokeWidth={1.75} className="text-ink-3" />
            {returnProblemRecorded ? 'Return discrepancy photo' : 'Return inspection photo'}
          </p>
          <div
            className={cn(
              'flex min-w-0 items-center gap-3 rounded-md border p-3',
              returnProblemRecorded
                ? 'border-danger-line bg-danger-bg/60'
                : 'border-line bg-brand-surface/60',
            )}
          >
            <PhotoThumb
              url={returnPhoto.url}
              label={returnProblemRecorded ? 'Return discrepancy' : 'Return inspection'}
              description={
                returnProblemRecorded
                  ? `Return discrepancy photograph recorded by the Lab Manager${returnedWhen}.`
                  : `Return inspection photograph recorded by the Lab Manager${returnedWhen}.`
              }
              small={compact}
            />
            <div className="min-w-0 text-sm">
              <p className="font-medium text-ink">
                {returnProblemRecorded
                  ? 'Discrepancy photo recorded on return'
                  : 'Return condition photo'}
              </p>
              <p className="mt-0.5 text-xs text-ink-2">
                Taken by the Lab Manager during return inspection
                {returnedAt ? (
                  <span className="tabular"> on {formatDateTime(returnedAt)} IST</span>
                ) : null}
                .
              </p>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
