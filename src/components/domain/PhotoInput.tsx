'use client';

import { Camera, ImageIcon, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { uploadPhoto } from '@/data-access/client';
import {
  uploadHandoverPhoto,
  uploadReturnPhoto,
  uploadStepPhoto,
} from '@/data-access/lm-client/borrowing';
import { useCommand } from '@/client/use-command';
import { Button, IconButton } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';

const ACCEPT = ['image/jpeg', 'image/png', 'image/webp'];

/** Upload per photo step. FLAG (the default) keeps the original behaviour for existing screens. */
const UPLOADERS = {
  FLAG: uploadPhoto,
  HAND_OVER: uploadHandoverPhoto,
  RETURN: uploadReturnPhoto,
  AUDIT: (file: File, key: string) => uploadStepPhoto(file, 'AUDIT', key),
} as const;

/**
 * Photo step (COMPONENT_SPECIFICATIONS §18): the computer's camera OR an image file (PRD §5, §10).
 * The photo is uploaded first; the parent receives its id. If neither works, the reason is shown.
 */
export function PhotoInput({
  label,
  onChange,
  step = 'FLAG',
}: {
  label: string;
  onChange: (photoId: string | null) => void;
  /** Photo step the image is uploaded for (default FLAG). The server checks the step when it is attached. */
  step?: keyof typeof UPLOADERS;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [name, setName] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [camera, setCamera] = useState(false);
  const cmd = useCommand(UPLOADERS[step]);

  const use = async (file: File) => {
    setProblem(null);
    if (!ACCEPT.includes(file.type)) {
      setProblem('Choose a JPEG, PNG or WebP image.');
      return;
    }
    const r = await cmd.run(file);
    if (r.ok) {
      setName(file.name);
      onChange(r.data.photoId);
    } else {
      setProblem(r.error.message);
    }
  };

  return (
    <div className="flex items-center gap-2">
      {name ? (
        <span className="flex items-center gap-1.5 text-xs text-ink-2">
          <ImageIcon aria-hidden size={14} strokeWidth={1.5} />
          {name}
          <IconButton
            icon={X}
            label={`Remove ${label}`}
            onClick={() => {
              setName(null);
              onChange(null);
            }}
          />
        </span>
      ) : (
        <>
          <Button
            size="sm"
            icon={Camera}
            onClick={() => setCamera(true)}
            pending={cmd.pending}
            pendingLabel="Uploading…"
          >
            Take photo
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => fileInput.current?.click()}
            disabled={cmd.pending}
          >
            Choose image
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept={ACCEPT.join(',')}
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(e) => e.target.files?.[0] && void use(e.target.files[0])}
          />
        </>
      )}
      {problem ? <span className="text-xs text-danger-fg">{problem}</span> : null}
      {camera ? (
        <CameraDialog
          onClose={() => setCamera(false)}
          onCapture={(file) => {
            setCamera(false);
            void use(file);
          }}
          onChooseFile={() => {
            setCamera(false);
            fileInput.current?.click();
          }}
        />
      ) : null}
    </div>
  );
}

/** Mounted only while open, so its state starts fresh each time. Shared with FourSidePhotos. */
export function CameraDialog({
  onClose,
  onCapture,
  onChooseFile,
}: {
  onClose: () => void;
  onCapture: (f: File) => void;
  onChooseFile: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [unsupported] = useState(() => !navigator.mediaDevices?.getUserMedia);
  const [failure, setFailure] = useState<string | null>(
    unsupported ? 'This browser can’t use a camera here.' : null,
  );
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (unsupported) return;
    let stream: MediaStream | null = null;
    let cancelled = false;
    navigator.mediaDevices
      .getUserMedia({ video: true })
      .then((s) => {
        if (cancelled) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        if (video.current) {
          video.current.srcObject = s;
          void video.current.play();
        }
        setReady(true);
      })
      .catch(() => setFailure('The camera is blocked or not available.'));
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [unsupported]);

  return (
    <Modal
      open
      onClose={onClose}
      title="Take a photo"
      size="lg"
      footer={
        <>
          <Button onClick={onChooseFile}>Choose image instead</Button>
          <Button
            variant="primary"
            icon={Camera}
            disabled={!ready}
            onClick={() => {
              const v = video.current;
              if (!v) return;
              const canvas = document.createElement('canvas');
              canvas.width = v.videoWidth;
              canvas.height = v.videoHeight;
              canvas.getContext('2d')?.drawImage(v, 0, 0);
              canvas.toBlob(
                (blob) =>
                  blob &&
                  onCapture(new File([blob], `photo-${Date.now()}.jpg`, { type: 'image/jpeg' })),
                'image/jpeg',
                0.9,
              );
            }}
          >
            Capture
          </Button>
        </>
      }
    >
      {failure ? (
        <p role="alert" className="rounded-md border border-warning-line bg-warning-bg p-3">
          {failure} Choose an image file instead. If neither works, the photo can&apos;t be added
          and this step stays open.
        </p>
      ) : (
        <video
          ref={video}
          muted
          playsInline
          className="aspect-video w-full rounded-md bg-ink"
          aria-label="Camera preview"
        />
      )}
    </Modal>
  );
}
