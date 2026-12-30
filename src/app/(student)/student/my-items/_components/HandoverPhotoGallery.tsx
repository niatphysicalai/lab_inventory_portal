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
          'flex items-center gap-2.5 rounded-2xl bg-[#f4f5f1] px-4 py-3.5 text-sm text-ink-2',
          className,
        )}
      >
        <Camera aria-hidden="true" size={16} strokeWidth={1.75} className="shrink-0 text-ink-3" />
        <span>No handover or return photos have been recorded for this request yet.</span>
      </div>
    );
  }

  return (
    <div className={cn('min-w-0 space-y-5', className)}>
      {hasFourPhotos ? (
        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-sm font-semibold text-ink">
              <Camera
                aria-hidden="true"
                size={16}
                strokeWidth={1.75}
                className="shrink-0 text-ink-2"
              />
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
                    'flex min-w-0 flex-col items-center justify-center gap-2 rounded-2xl bg-[#f4f5f1] text-center',
                    compact ? 'p-2' : 'p-2 pb-2.5 [&>button]:h-28 [&>button]:w-full',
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
                        'grid place-items-center rounded-md border border-dashed border-line-strong bg-surface text-ink-3',
                        compact ? 'size-9' : 'h-28 w-full',
                      )}
                    >
                      <ImageIcon aria-hidden="true" size={16} strokeWidth={1.75} />
                    </span>
                  )}
                  <span className="text-xs font-semibold text-ink">{slotLabel}</span>
                </li>
              );
            })}
          </ul>
        </div>
      ) : legacyHandoverPhoto ? (
        <div className="min-w-0">
          <p className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-ink">
            <Camera
              aria-hidden="true"
              size={16}
              strokeWidth={1.75}
              className="shrink-0 text-ink-2"
            />
            Handover photo
          </p>
          <div className="flex min-w-0 items-center gap-4 rounded-2xl bg-[#f4f5f1] p-4 [&>button]:shrink-0">
            <PhotoThumb
              url={legacyHandoverPhoto.url}
              label="Handover"
              description={`Handover photograph recorded by the Lab Manager${handedWhen}.`}
              small={compact}
            />
            <div className="min-w-0 text-sm">
              <p className="font-semibold text-ink">Handover condition photo</p>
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
          <p className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-ink">
            <Camera
              aria-hidden="true"
              size={16}
              strokeWidth={1.75}
              className="shrink-0 text-ink-2"
            />
            {returnProblemRecorded ? 'Return discrepancy photo' : 'Return inspection photo'}
          </p>
          <div
            className={cn(
              'flex min-w-0 items-center gap-4 rounded-2xl p-4 [&>button]:shrink-0',
              returnProblemRecorded ? 'bg-danger-bg' : 'bg-[#f4f5f1]',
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
              <p className="font-semibold text-ink">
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
