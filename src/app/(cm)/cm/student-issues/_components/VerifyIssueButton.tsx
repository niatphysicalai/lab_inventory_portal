'use client';

import { CheckCircle2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { STUDENT_ISSUE_CATEGORY_LABELS, type StudentIssueView } from '@/contracts/student-issues';
import { verifyStudentIssue } from '@/data-access/client';
import { useCommand } from '@/client/use-command';
import { Button } from '@/components/ui/Button';
import { CommandErrorBanner } from '@/components/ui/CommandErrorBanner';
import { Field, Textarea, describedBy } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/components/ui/cn';

type TargetStatus = 'VERIFIED' | 'RESOLVED';

const STATUS_OPTIONS: { status: TargetStatus; label: string; help: string }[] = [
  {
    status: 'VERIFIED',
    label: 'Verified — acknowledged and under follow-up',
    help: 'Confirms you reviewed and verified the student’s report and are following up.',
  },
  {
    status: 'RESOLVED',
    label: 'Resolved — action taken and closed',
    help: 'Marks the issue as resolved and shares your closing note with the student.',
  },
];

export function VerifyIssueButton({ issue }: { issue: StudentIssueView }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<TargetStatus>(
    issue.status === 'VERIFIED' ? 'RESOLVED' : 'VERIFIED',
  );
  const [note, setNote] = useState(issue.verificationNote ?? '');
  const [noteError, setNoteError] = useState<string | undefined>();
  const cmd = useCommand(verifyStudentIssue);

  const close = () => {
    setOpen(false);
    setNoteError(undefined);
    cmd.reset();
  };

  const submit = async () => {
    if (!note.trim()) {
      setNoteError('Enter a verification note for the student.');
      return;
    }
    setNoteError(undefined);
    const r = await cmd.run(issue.id, { status, note: note.trim() });
    if (r.ok) {
      close();
      toast(
        status === 'RESOLVED'
          ? `Issue from ${issue.student.name} marked resolved.`
          : `Issue from ${issue.student.name} marked verified.`,
      );
      router.refresh();
    }
  };

  return (
    <>
      <Button
        size="sm"
        variant={issue.status === 'OPEN' ? 'primary' : 'secondary'}
        icon={CheckCircle2}
        onClick={() => {
          cmd.reset();
          setNote(issue.verificationNote ?? '');
          setStatus(issue.status === 'VERIFIED' ? 'RESOLVED' : 'VERIFIED');
          setOpen(true);
        }}
      >
        {issue.status === 'OPEN' ? 'Verify' : 'Update'}
      </Button>
      <Modal
        open={open}
        onClose={close}
        variant="drawer"
        size="lg"
        title="Verify student issue"
        description={`${STUDENT_ISSUE_CATEGORY_LABELS[issue.category]} · ${issue.student.name}${issue.lab ? ` · ${issue.lab.name}` : ''}`}
        dismissible={!cmd.pending}
        footer={
          <>
            <Button onClick={close} disabled={cmd.pending}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => void submit()}
              pending={cmd.pending}
              pendingLabel="Saving…"
            >
              {status === 'RESOLVED' ? 'Mark resolved' : 'Mark verified'}
            </Button>
          </>
        }
      >
        <CommandErrorBanner error={cmd.error} className="mb-4" />

        <div className="mb-4 rounded-md border border-line bg-subtle/60 p-3.5 text-sm">
          <p className="font-semibold text-ink">{issue.subject}</p>
          <p className="mt-1.5 whitespace-pre-wrap text-ink-2">{issue.description}</p>
          {issue.lab ? (
            <p className="mt-2 text-xs text-ink-3">
              Campus: {issue.lab.name}
              {issue.lab.labManagerName ? ` · Lab Manager: ${issue.lab.labManagerName}` : ''}
              {issue.lab.instructorName ? ` · Instructor: ${issue.lab.instructorName}` : ''}
            </p>
          ) : null}
        </div>

        <fieldset className="mb-4 space-y-2">
          <legend className="mb-2 text-sm font-medium text-ink">Verification status</legend>
          {STATUS_OPTIONS.map((opt) => {
            const selected = status === opt.status;
            return (
              <label
                key={opt.status}
                className={cn(
                  'flex cursor-pointer items-start gap-2.5 rounded-md border p-3 transition-colors',
                  selected
                    ? 'border-accent bg-accent-subtle/60'
                    : 'border-line bg-surface hover:bg-subtle/50',
                )}
              >
                <input
                  type="radio"
                  name="verify-status"
                  value={opt.status}
                  checked={selected}
                  onChange={() => setStatus(opt.status)}
                  className="mt-0.5 accent-accent"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-ink">{opt.label}</span>
                  <span className="block text-xs text-ink-3">{opt.help}</span>
                </span>
              </label>
            );
          })}
        </fieldset>

        <Field
          id="verify-issue-note"
          label="Verification note"
          error={noteError ?? cmd.fieldError('note')}
          help="Shared with the student on their Report Issue page (max 1000 characters)."
        >
          <Textarea
            {...describedBy('verify-issue-note', noteError ?? cmd.fieldError('note'), true)}
            rows={4}
            value={note}
            onChange={(e) => {
              setNote(e.target.value);
              if (noteError) setNoteError(undefined);
            }}
            maxLength={1000}
            placeholder="Describe what you verified and the next step or resolution…"
          />
        </Field>
      </Modal>
    </>
  );
}
