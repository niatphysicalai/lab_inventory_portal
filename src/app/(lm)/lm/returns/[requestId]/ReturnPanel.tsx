'use client';

import { ClipboardCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useCommand } from '@/client/use-command';
import { PHOTO_POSITIONS, type PhotoPosition } from '@/contracts/domain/enums';
import { FourSidePhotos } from '@/components/domain/FourSidePhotos';
import { PhotoInput } from '@/components/domain/PhotoInput';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { Panel } from '@/components/lm/parts';
import { Banner } from '@/components/ui/Banner';
import { Button, LinkButton } from '@/components/ui/Button';
import { Change, ChangeSummary } from '@/components/ui/ChangeSummary';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Field, Select, Textarea } from '@/components/ui/Field';
import { acceptReturn, reportReturnProblem } from '@/data-access/lm-client/borrowing';

interface Req {
  id: string;
  version: number;
  quantity: number;
  itemName: string;
  studentName: string;
  problemRecorded: boolean;
}

/**
 * FR-15 return check. Main job: four photos (+ optional condition note) → "Accept return" (Returned → In lab, the Lab
 * Manager becomes responsible). Secondary: report the return as missing or damaged (note + photo; shown in Problems).
 */
export function ReturnPanel({ request, labManagerName }: { request: Req; labManagerName: string }) {
  const router = useRouter();
  const [photos, setPhotos] = useState<Partial<Record<PhotoPosition, string>>>({});
  const complete = PHOTO_POSITIONS.every((p) => photos[p]);
  const [note, setNote] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [done, setDone] = useState<'accepted' | 'problem' | null>(null);
  const cmd = useCommand(acceptReturn);

  if (done === 'accepted')
    return (
      <div tabIndex={-1} ref={(el) => el?.focus()} className="mb-6 focus:outline-none">
        <Banner
          tone="success"
          title={`Return accepted: ${request.itemName} is In lab.`}
          actions={<LinkButton href="/lm/returns">Back to Returns</LinkButton>}
        >
          You are now responsible for it again.
        </Banner>
      </div>
    );

  return (
    <Panel icon={ClipboardCheck} iconClassName="bg-apricot" title="Check the item">
      {done === 'problem' || request.problemRecorded ? (
        <Banner tone="warning" title="A problem is recorded for this return." className="mb-5">
          The Central Manager sees it in Problems. The item stays Returned and {request.studentName}{' '}
          stays responsible. If the item is back in the lab, you can still accept the return.
        </Banner>
      ) : null}
      <div className="grid gap-5 [&>div:last-child]:mb-0 [&>div:last-child]:max-w-[760px]">
        <FourSidePhotos step="RETURN" onChange={setPhotos} disabled={cmd.pending} />
        <Field id="return-note" label="Condition or note" optional>
          <Textarea
            id="return-note"
            rows={2}
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="For example: all parts present, small scratch on the cover."
          />
        </Field>
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-line pt-5">
        <Button
          variant="primary"
          disabled={!complete}
          onClick={() => {
            cmd.reset();
            setConfirm(true);
          }}
        >
          Accept return
        </Button>
        {!complete ? (
          <span className="text-sm text-ink-2">Add all four photos to accept the return.</span>
        ) : null}
        {!request.problemRecorded && done !== 'problem' ? (
          <Button variant="danger-text" className="ml-auto" onClick={() => setReporting(true)}>
            Report missing or damaged
          </Button>
        ) : null}
      </div>

      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Accept this return?"
        confirmLabel="Accept return"
        pendingLabel="Accepting…"
        pending={cmd.pending}
        error={cmd.error}
        onConfirm={async () => {
          if (!complete) return;
          const r = await cmd.run(request.id, {
            version: request.version,
            photos,
            ...(note.trim() ? { note: note.trim() } : {}),
          });
          if (r.ok) {
            setConfirm(false);
            setDone('accepted');
            router.refresh();
          }
        }}
      >
        <ChangeSummary
          rows={[
            ['Item', `${request.itemName} × ${request.quantity}`],
            [
              'Status',
              <Change
                key="status"
                from={<StatusBadge status="RETURNED" />}
                to={<StatusBadge status="IN_LAB" />}
              />,
            ],
            [
              'Responsible',
              <Change key="resp" from={request.studentName} to={`You (${labManagerName})`} />,
            ],
            ['Photos', 'Kept in the history next to the hand-over photos'],
            ...(note.trim() ? ([['Note', note.trim()]] as [string, string][]) : []),
          ]}
        />
      </ConfirmDialog>

      {reporting ? (
        <ReportProblemDialog
          request={request}
          onClose={() => setReporting(false)}
          onDone={() => {
            setReporting(false);
            setDone('problem');
            router.refresh();
          }}
        />
      ) : null}
    </Panel>
  );
}

/** Mounted only while open, so its fields start empty each time. */
function ReportProblemDialog({
  request,
  onClose,
  onDone,
}: {
  request: Req;
  onClose: () => void;
  onDone: () => void;
}) {
  const [reason, setReason] = useState<'MISSING' | 'DAMAGED' | ''>('');
  const [note, setNote] = useState('');
  const [photoId, setPhotoId] = useState<string | null>(null);
  const cmd = useCommand(reportReturnProblem);
  const ready = !!reason && !!note.trim() && !!photoId;
  return (
    <ConfirmDialog
      open
      danger
      onClose={onClose}
      title="Report missing or damaged"
      confirmLabel="Record the problem"
      pendingLabel="Recording…"
      pending={cmd.pending}
      error={cmd.error}
      confirmDisabled={!ready}
      size="lg"
      onConfirm={async () => {
        if (!ready || !reason || !photoId) return;
        const r = await cmd.run(request.id, {
          version: request.version,
          reason,
          note: note.trim(),
          photoId,
        });
        if (r.ok) onDone();
      }}
    >
      <div className="grid gap-1">
        <Field id="problem-reason" label="What happened">
          <Select
            className="bg-surface!"
            id="problem-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value as 'MISSING' | 'DAMAGED' | '')}
          >
            <option value="">Choose…</option>
            <option value="MISSING">Missing (not returned or parts missing)</option>
            <option value="DAMAGED">Damaged</option>
          </Select>
        </Field>
        <Field id="problem-note" label="Note" help="Say what is missing or damaged.">
          <Textarea
            id="problem-note"
            rows={3}
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
        <Field
          id="problem-photo"
          label="Photo"
          help="A photo of what came back, or of where the item should be."
        >
          <PhotoInput label="problem photo" step="RETURN" onChange={setPhotoId} />
        </Field>
      </div>
      <ChangeSummary
        rows={[
          ['Problems', 'A record appears for the Central Manager'],
          [
            'Status',
            <span key="s" className="flex items-center gap-1.5">
              Stays <StatusBadge status="RETURNED" />
            </span>,
          ],
          ['Responsible', `Stays with ${request.studentName}`],
        ]}
      />
      <p className="mt-2 text-xs text-ink-3">
        There is no fine. The record can&apos;t be edited or deleted.
      </p>
    </ConfirmDialog>
  );
}
