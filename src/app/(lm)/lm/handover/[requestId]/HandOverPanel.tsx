'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { PHOTO_POSITIONS, type PhotoPosition } from '@/contracts/domain/enums';
import { useCommand } from '@/client/use-command';
import { FourSidePhotos } from '@/components/domain/FourSidePhotos';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { Banner } from '@/components/ui/Banner';
import { Button, LinkButton } from '@/components/ui/Button';
import { Section } from '@/components/ui/Card';
import { Change, ChangeSummary } from '@/components/ui/ChangeSummary';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { handOver } from '@/data-access/lm-client/borrowing';
import type { HandOverResult } from '@/data-access/views-lm-borrowing';

/**
 * One main job: four photos, then "Hand over" (disabled until all four are added), then one confirmation that shows
 * what will change. The task leaves the queue only after the server confirms.
 */
export function HandOverPanel({
  request,
  labManagerName,
  photosRequired,
}: {
  request: { id: string; version: number; quantity: number; itemName: string; studentName: string };
  labManagerName: string;
  photosRequired: boolean;
}) {
  const router = useRouter();
  const [photos, setPhotos] = useState<Partial<Record<PhotoPosition, string>>>({});
  const [confirm, setConfirm] = useState(false);
  const [done, setDone] = useState<HandOverResult | null>(null);
  const cmd = useCommand(handOver);
  const photoCount = PHOTO_POSITIONS.filter((p) => Boolean(photos[p])).length;
  const complete = !photosRequired || photoCount === PHOTO_POSITIONS.length;

  if (done)
    return (
      <div
        tabIndex={-1}
        ref={(el) => el?.focus()}
        className="mb-6 max-w-[880px] focus:outline-none"
      >
        <Banner
          tone="success"
          title={`Handed over: ${request.itemName} to ${request.studentName}.`}
          actions={<LinkButton href="/lm/handover">Back to Hand over</LinkButton>}
        >
          The item is Handed over. You stay responsible until the student accepts it in the portal.
        </Banner>
      </div>
    );

  return (
    <Section
      title={photosRequired ? 'Four photos of the item' : 'Handover photos (optional)'}
      description={
        photosRequired
          ? 'Required for serialized or high-value items (₹5,000+). Photograph all four sides as you hand it over.'
          : 'Optional for bulk items under ₹5,000. You can attach photos or hand over directly.'
      }
      className="max-w-[1100px]"
    >
      <FourSidePhotos onChange={setPhotos} disabled={cmd.pending} />
      <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4">
        <Button
          variant="primary"
          disabled={!complete}
          onClick={() => {
            cmd.reset();
            setConfirm(true);
          }}
        >
          Hand over
        </Button>
        {!complete ? (
          <span className="text-sm text-ink-2">Add all four photos to hand over.</span>
        ) : !photosRequired && photoCount === 0 ? (
          <span className="text-sm text-ink-3">No photos attached (optional for this item).</span>
        ) : null}
      </div>
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Hand over this item?"
        confirmLabel="Hand over"
        pendingLabel="Handing over…"
        pending={cmd.pending}
        error={cmd.error}
        onConfirm={async () => {
          const r = await cmd.run(request.id, { version: request.version, photos });
          if (r.ok) {
            setConfirm(false);
            setDone(r.data);
            router.refresh();
          }
        }}
      >
        <p>
          Give {request.quantity === 1 ? 'the item' : `the ${request.quantity} units`} to{' '}
          {request.studentName}.
        </p>
        <ChangeSummary
          rows={[
            ['Item', `${request.itemName} × ${request.quantity}`],
            [
              'Status',
              <Change
                key="status"
                from={<StatusBadge status="RESERVED_FOR_STUDENT" />}
                to={<StatusBadge status="HANDED_OVER" />}
              />,
            ],
            ['Responsible', `Stays with you (${labManagerName}) until the student accepts`],
            [
              'Photos',
              photoCount === 0
                ? 'None attached (optional for bulk items under ₹5,000)'
                : `${photoCount} ${photoCount === 1 ? 'photo' : 'photos'} attached (kept in history)`,
            ],
          ]}
        />
      </ConfirmDialog>
    </Section>
  );
}
