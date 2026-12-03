import { formatDateTime } from '@/client/format';
import { PhotoThumb } from '@/components/domain/PhotoThumb';
import { PHOTO_POSITIONS } from '@/contracts/domain/enums';
import {
  PHOTO_POSITION_LABEL,
  type BorrowingRequestDetail,
} from '@/data-access/views-lm-borrowing';

/** The four original hand-over photos (read-only). Older records may have one photo only. */
export function HandoverPhotoSet({ request }: { request: BorrowingRequestDetail }) {
  const when = request.handedOverAt ? ` on ${formatDateTime(request.handedOverAt)} IST` : '';
  const hasFour = Object.keys(request.handoverPhotos).length > 0;
  if (!hasFour && request.legacyHandoverPhoto)
    return (
      <div className="flex items-center gap-3 text-sm">
        <PhotoThumb
          url={request.legacyHandoverPhoto.url}
          label="Hand-over"
          description={`Taken at hand-over${when}.`}
        />
        <p className="text-ink-2">
          This item was handed over with one photo, before four photos were needed.
        </p>
      </div>
    );
  return (
    <ul className="flex flex-wrap gap-4">
      {PHOTO_POSITIONS.map((p) => {
        const photo = request.handoverPhotos[p];
        return (
          <li key={p} className="flex flex-col items-center gap-1 text-xs text-ink-2">
            {photo ? (
              <PhotoThumb
                url={photo.url}
                label={`Hand-over ${PHOTO_POSITION_LABEL[p].toLowerCase()}`}
                description={`${PHOTO_POSITION_LABEL[p]}, taken at hand-over${when}.`}
              />
            ) : (
              <span className="grid size-16 place-items-center rounded-sm border border-dashed border-line text-ink-3">
                —
              </span>
            )}
            {PHOTO_POSITION_LABEL[p]}
          </li>
        );
      })}
    </ul>
  );
}
