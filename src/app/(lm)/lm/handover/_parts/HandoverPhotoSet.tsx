import { formatDateTime } from '@/client/format';
import { PhotoThumb } from '@/components/domain/PhotoThumb';
import { PHOTO_POSITIONS } from '@/contracts/domain/enums';
import {
  PHOTO_POSITION_LABEL,
  type BorrowingRequestDetail,
} from '@/data-access/views-lm-borrowing';

/** The four original hand-over photos (read-only). Older records may have one photo only. */
export function HandoverPhotoSet({
  request,
  returned = false,
}: {
  request: BorrowingRequestDetail;
  returned?: boolean;
}) {
  const when =
    !returned && request.handedOverAt ? ` on ${formatDateTime(request.handedOverAt)} IST` : '';
  const hasFour = Object.keys(request.handoverPhotos).length > 0;
  if (!returned && !hasFour && request.legacyHandoverPhoto)
    return (
      <div className="flex items-center gap-4 text-sm [&>button]:size-28 [&>button]:shrink-0 [&>button]:rounded-2xl">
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
    <ul className="flex flex-wrap gap-3 [&_button]:size-28 [&_button]:rounded-2xl">
      {PHOTO_POSITIONS.map((p) => {
        const photo = (returned ? request.returnPhotos : request.handoverPhotos)[p];
        const step = returned ? 'Return' : 'Hand-over';
        return (
          <li
            key={p}
            className="flex flex-col items-center gap-2 rounded-[20px] bg-[#f4f5f1] p-2 pb-2.5 text-xs font-medium text-ink-2"
          >
            {photo ? (
              <PhotoThumb
                url={photo.url}
                label={`${step} ${PHOTO_POSITION_LABEL[p].toLowerCase()}`}
                description={`${PHOTO_POSITION_LABEL[p]}, taken at ${step.toLowerCase()}${when}.`}
              />
            ) : (
              <span className="grid size-28 place-items-center rounded-2xl border border-dashed border-line-strong text-ink-3">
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
