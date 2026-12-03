'use client';

import { Camera, CheckCircle2, ImageIcon, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { DEFAULT_MAX_PHOTO_BYTES } from '@/contracts/api/photos';
import { PHOTO_POSITIONS, type PhotoPosition } from '@/contracts/domain/enums';
import { uploadHandoverPhoto } from '@/data-access/lm-client/borrowing';
import { PHOTO_POSITION_LABEL } from '@/data-access/views-lm-borrowing';
import { CameraDialog } from '@/components/domain/PhotoInput';
import { Button } from '@/components/ui/Button';
import { cn } from '@/components/ui/cn';

const ACCEPT = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_MB = Math.floor(DEFAULT_MAX_PHOTO_BYTES / (1024 * 1024));

interface Slot {
  photoId: string;
  preview: string;
  hash: string | null;
  name: string;
}

async function sha256Hex(file: File): Promise<string | null> {
  try {
    if (!globalThis.crypto?.subtle) return null; // e.g. not a secure context: the server still checks
    const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return null;
  }
}

/**
 * D-030 hand-over photos: four labelled slots (front, back, left side, right side). Each photo comes from the
 * computer's camera OR an image file (CLAUDE.md §12); if neither works the screen says so and the hand-over stays
 * open. Each photo is uploaded as soon as it is taken (step HAND_OVER) and the parent receives the ids.
 * The browser warns about the same image in two slots; the server checks again. Nothing here judges which side a
 * photo shows or the item's condition: the Lab Manager confirms that.
 */
export function FourSidePhotos({
  onChange,
  disabled = false,
}: {
  onChange: (photos: Partial<Record<PhotoPosition, string>>) => void;
  disabled?: boolean;
}) {
  const [slots, setSlots] = useState<Partial<Record<PhotoPosition, Slot>>>({});
  const [busy, setBusy] = useState<PhotoPosition | null>(null);
  const [problems, setProblems] = useState<Partial<Record<PhotoPosition, string>>>({});
  const [camera, setCamera] = useState<PhotoPosition | null>(null);
  const fileInputs = useRef<Partial<Record<PhotoPosition, HTMLInputElement | null>>>({});
  const captureInputs = useRef<Partial<Record<PhotoPosition, HTMLInputElement | null>>>({});
  const previews = useRef<string[]>([]);

  useEffect(() => {
    const urls = previews.current;
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  const update = (next: Partial<Record<PhotoPosition, Slot>>) => {
    setSlots(next);
    onChange(
      Object.fromEntries(
        PHOTO_POSITIONS.filter((p) => next[p]).map((p) => [p, next[p]!.photoId]),
      ) as Partial<Record<PhotoPosition, string>>,
    );
  };
  const problem = (position: PhotoPosition, text: string | null) =>
    setProblems((s) => ({ ...s, [position]: text ?? undefined }));

  const use = async (position: PhotoPosition, file: File) => {
    problem(position, null);
    if (!ACCEPT.includes(file.type)) {
      problem(position, 'Choose a JPEG, PNG or WebP image.');
      return;
    }
    if (file.size > DEFAULT_MAX_PHOTO_BYTES) {
      problem(position, `This photo is too large. Use an image smaller than ${MAX_MB} MB.`);
      return;
    }
    const hash = await sha256Hex(file);
    const twin = PHOTO_POSITIONS.find((p) => p !== position && hash && slots[p]?.hash === hash);
    if (twin) {
      problem(
        position,
        `This is the same image as the ${PHOTO_POSITION_LABEL[twin].toLowerCase()}. Take a photo from a different side.`,
      );
      return;
    }
    setBusy(position);
    try {
      const r = await uploadHandoverPhoto(file, crypto.randomUUID());
      if (!r.ok) {
        problem(position, `${r.error.message}${r.error.action ? ` ${r.error.action}` : ''}`);
        return;
      }
      const preview = URL.createObjectURL(file);
      previews.current.push(preview);
      update({ ...slots, [position]: { photoId: r.data.photoId, preview, hash, name: file.name } });
    } catch {
      problem(position, 'The photo could not be uploaded. Check your connection and try again.');
    } finally {
      setBusy(null);
    }
  };

  const takePhoto = (position: PhotoPosition) => {
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.mediaDevices?.getUserMedia === 'function'
    )
      setCamera(position);
    else captureInputs.current[position]?.click(); // falls back to the system camera or file picker
  };

  const missing = PHOTO_POSITIONS.filter((p) => !slots[p]);

  return (
    <div>
      <p className="max-w-[720px] text-sm text-ink-2">
        Take four photos that show the item&apos;s condition: front, back, left side and right side.
        If the item has no clear sides, take four different angles that show its condition. Each
        slot needs a different photo. Use the computer&apos;s camera or choose image files (JPEG,
        PNG or WebP, up to {MAX_MB} MB).
      </p>
      <ul className="mt-3 grid grid-cols-2 gap-3 xl:grid-cols-4">
        {PHOTO_POSITIONS.map((position) => {
          const slot = slots[position];
          const label = PHOTO_POSITION_LABEL[position];
          const isBusy = busy === position;
          const error = problems[position];
          return (
            <li
              key={position}
              className={cn(
                'min-w-0 rounded-md border bg-surface p-3',
                slot ? 'border-success-line' : 'border-line',
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-medium">{label}</h3>
                {slot ? (
                  <span className="flex items-center gap-1 text-xs text-success-fg">
                    <CheckCircle2 aria-hidden size={14} strokeWidth={1.5} /> Added
                  </span>
                ) : (
                  <span className="text-xs text-ink-3">Needed</span>
                )}
              </div>
              <div className="mt-2 grid aspect-[4/3] place-items-center overflow-hidden rounded-sm border border-line bg-subtle text-ink-3">
                {slot ? (
                  // eslint-disable-next-line @next/next/no-img-element -- local preview of the photo just taken
                  <img
                    src={slot.preview}
                    alt={`${label} photo preview`}
                    className="size-full object-cover"
                  />
                ) : (
                  <ImageIcon aria-hidden size={20} strokeWidth={1.5} />
                )}
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Button
                  size="sm"
                  icon={Camera}
                  onClick={() => takePhoto(position)}
                  pending={isBusy}
                  pendingLabel="Uploading…"
                  disabled={disabled || (busy !== null && !isBusy)}
                  aria-label={`${slot ? 'Retake' : 'Take'} ${label.toLowerCase()} photo`}
                >
                  {slot ? 'Retake' : 'Take photo'}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => fileInputs.current[position]?.click()}
                  disabled={disabled || busy !== null}
                  aria-label={`Choose an image file for the ${label.toLowerCase()}`}
                >
                  {slot ? 'Replace' : 'Choose file'}
                </Button>
                {slot ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={Trash2}
                    onClick={() => {
                      const next = { ...slots };
                      delete next[position];
                      update(next);
                    }}
                    disabled={disabled || busy !== null}
                    aria-label={`Remove the ${label.toLowerCase()} photo`}
                  >
                    Remove
                  </Button>
                ) : null}
              </div>
              {error ? (
                <p role="alert" className="mt-2 text-xs break-words text-danger-fg">
                  {error}
                </p>
              ) : null}
              <input
                ref={(el) => {
                  fileInputs.current[position] = el;
                }}
                type="file"
                accept={ACCEPT.join(',')}
                className="sr-only"
                tabIndex={-1}
                aria-hidden
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void use(position, file);
                }}
              />
              <input
                ref={(el) => {
                  captureInputs.current[position] = el;
                }}
                type="file"
                accept="image/*"
                capture="environment"
                className="sr-only"
                tabIndex={-1}
                aria-hidden
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void use(position, file);
                }}
              />
            </li>
          );
        })}
      </ul>
      <p aria-live="polite" className="mt-3 text-sm">
        {missing.length === 0 ? (
          <span className="text-success-fg">All four photos are added.</span>
        ) : (
          <span className="text-ink-2">
            Still needed: {missing.map((p) => PHOTO_POSITION_LABEL[p]).join(', ')}.
          </span>
        )}
      </p>
      <p className="mt-1 text-xs text-ink-3">
        If the camera doesn&apos;t work, choose image files instead. If neither works, the hand-over
        can&apos;t be finished and nothing changes.
      </p>
      {camera ? (
        <CameraDialog
          onClose={() => setCamera(null)}
          onCapture={(file) => {
            const position = camera;
            setCamera(null);
            void use(position, file);
          }}
          onChooseFile={() => {
            const position = camera;
            setCamera(null);
            fileInputs.current[position]?.click();
          }}
        />
      ) : null}
    </div>
  );
}
