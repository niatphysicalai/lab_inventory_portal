'use client';

import {
  Building2,
  CheckCircle2,
  GraduationCap,
  Lock,
  MessageSquareWarning,
  Send,
  UserCog,
  type LucideIcon,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  STUDENT_ISSUE_CATEGORY_LABELS,
  STUDENT_ISSUE_STATUS_LABELS,
  type StudentIssueCategory,
  type StudentIssueStatus,
  type StudentIssueView,
} from '@/contracts/student-issues';
import { createStudentIssue } from '@/data-access/client';
import { formatDateTime } from '@/client/format';
import { useCommand } from '@/client/use-command';
import { Badge, type Tone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { CommandErrorBanner } from '@/components/ui/CommandErrorBanner';
import { EmptyState } from '@/components/ui/EmptyState';
import { Field, TextInput, Textarea, describedBy } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/components/ui/cn';

const CATEGORY_OPTIONS: {
  value: StudentIssueCategory;
  label: string;
  help: string;
  icon: LucideIcon;
}[] = [
  {
    value: 'LAB_MANAGER',
    label: 'Lab Manager',
    help: 'Availability, handover/return delays, or lab management concerns.',
    icon: UserCog,
  },
  {
    value: 'INSTRUCTOR',
    label: 'Instructor',
    help: 'Approval delays, guidance, or instructor-related concerns.',
    icon: GraduationCap,
  },
  {
    value: 'LAB_FACILITIES',
    label: 'Lab Facilities',
    help: 'Workbenches, power, tools, safety, or equipment condition in the lab.',
    icon: Building2,
  },
];

const STATUS_TONE: Record<StudentIssueStatus, Tone> = {
  OPEN: 'warning',
  VERIFIED: 'info',
  RESOLVED: 'success',
};

export function ReportIssueClient({
  labName,
  issues,
}: {
  labName: string | null;
  issues: StudentIssueView[];
}) {
  const router = useRouter();
  const toast = useToast();
  const cmd = useCommand(createStudentIssue);

  const [category, setCategory] = useState<StudentIssueCategory>('LAB_FACILITIES');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [localErrors, setLocalErrors] = useState<{ subject?: string; description?: string }>({});

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: { subject?: string; description?: string } = {};
    if (subject.trim().length < 3) errs.subject = 'Write a short subject (at least 3 characters).';
    if (description.trim().length < 10)
      errs.description = 'Describe the issue in at least 10 characters.';
    setLocalErrors(errs);
    if (Object.keys(errs).length > 0) return;

    const r = await cmd.run({
      category,
      subject: subject.trim(),
      description: description.trim(),
    });
    if (r.ok) {
      setSubject('');
      setDescription('');
      setLocalErrors({});
      toast('Your issue has been sent directly to the Central Manager.');
      router.refresh();
    }
  };

  return (
    <div className="space-y-6">
      <Card className="p-5">
        <div className="mb-4 flex items-start gap-2.5 rounded-md border border-line bg-subtle/60 px-3.5 py-2.5 text-xs text-ink-2">
          <Lock aria-hidden size={14} strokeWidth={1.75} className="mt-0.5 shrink-0 text-accent" />
          <p>
            Issues submitted here go <strong>directly to the Central Manager</strong> for
            verification. They are not visible to your campus Lab Manager or Instructor.
            {labName ? ` Your campus (${labName}) is attached automatically.` : ''}
          </p>
        </div>

        <CommandErrorBanner error={cmd.error} className="mb-4" />

        <form onSubmit={(e) => void submit(e)} className="space-y-4">
          <fieldset>
            <legend className="mb-2 text-sm font-medium text-ink">What is this issue about?</legend>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {CATEGORY_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const selected = category === opt.value;
                return (
                  <label
                    key={opt.value}
                    className={cn(
                      'flex cursor-pointer items-start gap-2.5 rounded-md border p-3 transition-colors',
                      selected
                        ? 'border-accent bg-accent-subtle/60'
                        : 'border-line bg-surface hover:bg-subtle/50',
                    )}
                  >
                    <input
                      type="radio"
                      name="issue-category"
                      value={opt.value}
                      checked={selected}
                      onChange={() => setCategory(opt.value)}
                      className="mt-1 accent-accent"
                    />
                    <span className="min-w-0">
                      <span className="flex items-center gap-1.5 text-sm font-medium text-ink">
                        <Icon aria-hidden size={14} strokeWidth={1.75} className="shrink-0" />
                        {opt.label}
                      </span>
                      <span className="mt-0.5 block text-xs text-ink-3">{opt.help}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <Field
            id="issue-subject"
            label="Subject"
            error={localErrors.subject ?? cmd.fieldError('subject')}
            help="A brief summary of the issue (max 150 characters)."
          >
            <TextInput
              {...describedBy(
                'issue-subject',
                localErrors.subject ?? cmd.fieldError('subject'),
                true,
              )}
              value={subject}
              onChange={(e) => {
                setSubject(e.target.value);
                if (localErrors.subject)
                  setLocalErrors((prev) => ({ ...prev, subject: undefined }));
              }}
              maxLength={150}
              placeholder="e.g. Soldering station power outlets not working in Lab B"
            />
          </Field>

          <Field
            id="issue-description"
            label="Details"
            error={localErrors.description ?? cmd.fieldError('description')}
            help="Include dates, people or equipment involved, and what happened (max 2000 characters)."
          >
            <Textarea
              {...describedBy(
                'issue-description',
                localErrors.description ?? cmd.fieldError('description'),
                true,
              )}
              rows={4}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                if (localErrors.description)
                  setLocalErrors((prev) => ({ ...prev, description: undefined }));
              }}
              maxLength={2000}
              placeholder="Describe the problem you are facing clearly so the Central Manager can verify and act on it…"
            />
          </Field>

          <div className="flex justify-end">
            <Button
              type="submit"
              variant="primary"
              icon={Send}
              pending={cmd.pending}
              pendingLabel="Sending…"
            >
              Send to Central Manager
            </Button>
          </div>
        </form>
      </Card>

      <section aria-labelledby="my-issues-heading">
        <h2 id="my-issues-heading" className="mb-3 text-base font-semibold text-brand-navy">
          Your submitted issues ({issues.length})
        </h2>

        {issues.length === 0 ? (
          <EmptyState icon={MessageSquareWarning} title="No issues reported yet">
            When you report an issue to the Central Manager, you can track its verification status
            and response here.
          </EmptyState>
        ) : (
          <div className="space-y-3">
            {issues.map((issue) => (
              <Card key={issue.id} className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="neutral">{STUDENT_ISSUE_CATEGORY_LABELS[issue.category]}</Badge>
                      <Badge tone={STATUS_TONE[issue.status]} marker="●">
                        {STUDENT_ISSUE_STATUS_LABELS[issue.status]}
                      </Badge>
                      <span className="text-xs text-ink-3">
                        Submitted {formatDateTime(issue.createdAt)}
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-ink">{issue.subject}</h3>
                  </div>
                </div>

                <p className="mt-2 whitespace-pre-wrap text-sm text-ink-2">{issue.description}</p>

                {issue.verificationNote ? (
                  <div className="mt-3 rounded-md border border-line bg-subtle/60 px-3.5 py-2.5 text-sm">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-brand-navy">
                      <CheckCircle2
                        aria-hidden
                        size={14}
                        strokeWidth={1.75}
                        className="text-accent"
                      />
                      <span>
                        Central Manager response
                        {issue.verifiedBy ? ` · ${issue.verifiedBy.name}` : ''}
                        {issue.verifiedAt ? ` · ${formatDateTime(issue.verifiedAt)}` : ''}
                      </span>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-ink-2">{issue.verificationNote}</p>
                  </div>
                ) : null}
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
