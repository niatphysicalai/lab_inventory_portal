'use client';

import { CheckCircle2, XCircle } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useId, useState } from 'react';
import { REQUEST_STATUS_LABEL, type RequestStatus } from '@/contracts';
import { approveStudentRequest, rejectStudentRequest } from '@/data-access/client-borrowing-is';
import { units } from '@/client/format';
import { useCommand } from '@/client/use-command';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { Badge, type Tone } from '@/components/ui/Badge';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Change, ChangeSummary } from '@/components/ui/ChangeSummary';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Field, Textarea, describedBy } from '@/components/ui/Field';
import { focusFirstInvalid } from '@/components/ui/FieldError';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/components/ui/cn';

const REQUEST_STATUS_STYLE: Record<RequestStatus, [Tone, string]> = {
  WAITING: ['warning', '●'],
  APPROVED: ['reserved', '◆'],
  HANDED_OVER: ['info', '→'],
  CLOSED: ['success', '●'],
  REJECTED: ['danger', '▲'],
  CANCELLED: ['neutral', '●'],
};

/** Status badge for student borrowing requests using exact PRD wording and shape markers. */
export function RequestStatusBadge({ status }: { status: RequestStatus }) {
  const [tone, marker] = REQUEST_STATUS_STYLE[status];
  return (
    <Badge tone={tone} marker={marker}>
      {REQUEST_STATUS_LABEL[status]}
    </Badge>
  );
}

export interface RequestDecisionTarget {
  id: string;
  version: number;
  quantity: number;
  availableInLab: number;
  itemName: string;
  serialOrTag: string | null;
  labName: string;
  studentName: string;
  studentNumber: string | null;
}

/**
 * Reusable Approve + Reject controls for Instructor request review (quick-review drawer and detail page).
 * Never mutates UI optimistically: waits for server confirmation, then refreshes and shows a toast.
 */
export function RequestDecisionActions({
  request,
  size = 'md',
  onDecided,
  className,
}: {
  request: RequestDecisionTarget;
  size?: 'sm' | 'md';
  /** Called only after the backend confirms approve or reject succeeded. */
  onDecided?: () => void;
  className?: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const noteId = useId();
  const dueDateId = useId();

  const defaultDueDate = () => {
    const d = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 10);
  };

  const [approveOpen, setApproveOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [dueDate, setDueDate] = useState(defaultDueDate);
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState<string | undefined>(undefined);

  const approveCmd = useCommand(approveStudentRequest);
  const rejectCmd = useCommand(rejectStudentRequest);

  const studentDisplay = request.studentNumber
    ? `${request.studentName} (${request.studentNumber})`
    : request.studentName;
  const stockShort = request.availableInLab < request.quantity;
  const effectiveNoteError = noteError ?? rejectCmd.fieldError('note');

  const openApprove = () => {
    approveCmd.reset();
    setDueDate(defaultDueDate());
    setApproveOpen(true);
  };

  const openReject = () => {
    rejectCmd.reset();
    setNote('');
    setNoteError(undefined);
    setRejectOpen(true);
  };

  const handleApprove = async () => {
    const result = await approveCmd.run(request.id, request.version, dueDate || undefined);
    if (!result.ok) return;
    setApproveOpen(false);
    toast(
      `Approved request for ${request.studentName}. ${request.quantity} × ${request.itemName} reserved for handover.`,
    );
    onDecided?.();
    router.refresh();
  };

  const handleReject = async () => {
    const trimmed = note.trim();
    if (!trimmed) {
      setNoteError('Enter a reason for rejecting this request.');
      focusFirstInvalid();
      return;
    }
    setNoteError(undefined);
    const result = await rejectCmd.run(request.id, request.version, trimmed);
    if (!result.ok) return;
    setRejectOpen(false);
    setNote('');
    toast(`Rejected request from ${request.studentName}.`);
    onDecided?.();
    router.refresh();
  };

  return (
    <>
      <div className={cn('flex flex-wrap items-center gap-2', className)}>
        <Button
          variant="primary"
          size={size}
          icon={CheckCircle2}
          onClick={openApprove}
          disabled={approveCmd.pending || rejectCmd.pending}
        >
          Approve request
        </Button>
        <Button
          variant="danger-text"
          size={size}
          icon={XCircle}
          onClick={openReject}
          disabled={approveCmd.pending || rejectCmd.pending}
        >
          Reject
        </Button>
      </div>

      <ConfirmDialog
        open={approveOpen}
        onClose={() => setApproveOpen(false)}
        title="Approve borrowing request"
        confirmLabel="Approve and reserve"
        pendingLabel="Approving…"
        onConfirm={handleApprove}
        pending={approveCmd.pending}
        error={approveCmd.error}
      >
        {stockShort ? (
          <Banner tone="warning" title="Campus stock may be short right now" className="mb-3">
            Currently{' '}
            <span className="tabular font-medium text-ink">
              {units(request.availableInLab)} In lab
            </span>{' '}
            at {request.labName}, while{' '}
            <span className="tabular font-medium text-ink">{units(request.quantity)}</span>{' '}
            requested. Availability will be rechecked when you confirm.
          </Banner>
        ) : null}

        <p className="text-ink">
          <span className="tabular font-semibold">
            {request.quantity} × {request.itemName}
          </span>{' '}
          will be <strong className="font-semibold">Reserved for student</strong> at{' '}
          <strong className="font-semibold">{request.labName}</strong> for {studentDisplay}.
        </p>

        <div className="my-3">
          <Field
            id={dueDateId}
            label="Return due date"
            help="Defaults to 7 days from today. Shown to the student and Lab Manager."
          >
            <input
              id={dueDateId}
              type="date"
              value={dueDate}
              min={new Date().toISOString().slice(0, 10)}
              onChange={(e) => setDueDate(e.target.value)}
              className="h-9 w-full max-w-[220px] rounded-md border border-line bg-surface px-3 text-sm text-ink transition-colors focus:border-accent focus:outline-none"
            />
          </Field>
        </div>

        <ChangeSummary
          rows={[
            [
              'Equipment status',
              <Change
                key="status"
                from={<StatusBadge status="IN_LAB" />}
                to={<StatusBadge status="RESERVED_FOR_STUDENT" />}
              />,
            ],
            [
              'Next step',
              <span key="next" className="text-ink">
                The Lab Manager at {request.labName} will receive a handover task.
              </span>,
            ],
            [
              'Responsibility',
              <span key="resp" className="text-ink">
                Stays with the Lab Manager — {request.studentName} does not become responsible until
                they physically receive and accept the equipment.
              </span>,
            ],
          ]}
        />
      </ConfirmDialog>

      <ConfirmDialog
        open={rejectOpen}
        onClose={() => setRejectOpen(false)}
        title="Reject borrowing request"
        danger
        confirmLabel="Reject request"
        pendingLabel="Rejecting…"
        onConfirm={handleReject}
        pending={rejectCmd.pending}
        error={rejectCmd.error}
      >
        <p className="text-ink">
          Reject {studentDisplay}&apos;s request for{' '}
          <span className="tabular font-semibold">
            {request.quantity} × {request.itemName}
          </span>{' '}
          at {request.labName}.
        </p>

        <p className="mt-2 rounded-md border border-line bg-subtle px-3 py-2 text-xs text-ink-2">
          This rejection note will be visible to the student. No equipment will be reserved.
        </p>

        <Field
          id={noteId}
          label="Rejection note"
          error={effectiveNoteError}
          help="Give a clear reason so the student understands why the request was declined."
          className="mt-4 mb-0"
        >
          <Textarea
            {...describedBy(noteId, effectiveNoteError, true)}
            value={note}
            onChange={(e) => {
              setNote(e.target.value);
              if (noteError && e.target.value.trim()) setNoteError(undefined);
            }}
            rows={4}
            maxLength={500}
            placeholder="For example: These units are set aside for tomorrow's lab session. Please submit a new request next week."
            disabled={rejectCmd.pending}
          />
        </Field>
      </ConfirmDialog>
    </>
  );
}
