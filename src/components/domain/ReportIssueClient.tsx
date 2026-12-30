'use client';

import { Building2, Check, GraduationCap, Send, UserCog, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { type StudentIssueCategory } from '@/contracts/student-issues';
import { createStudentIssue } from '@/data-access/client';
import { useCommand } from '@/client/use-command';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { CommandErrorBanner } from '@/components/ui/CommandErrorBanner';
import { Textarea, describedBy } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/components/ui/cn';

interface CategoryOption {
  value: StudentIssueCategory;
  label: string;
  help: string;
  placeholder: string;
  icon: LucideIcon;
  selectedFill: string;
  selectedIconFill: string;
}

const CATEGORY_OPTIONS: CategoryOption[] = [
  {
    value: 'LAB_MANAGER',
    label: 'Lab Manager',
    help: 'Availability, handover or return delays, or lab management concerns.',
    placeholder:
      'Describe what happened — include dates, handover or return issues, or any lab management concerns…',
    icon: UserCog,
    selectedFill: 'bg-[#fdf1d6]',
    selectedIconFill: 'bg-apricot',
  },
  {
    value: 'INSTRUCTOR',
    label: 'Instructor',
    help: 'Approval delays, guidance, or instructor-related concerns.',
    placeholder:
      'Describe what happened — include relevant dates, approval delays, or any instructor-related concerns…',
    icon: GraduationCap,
    selectedFill: 'bg-[#e6f3fe]',
    selectedIconFill: 'bg-sky-soft',
  },
  {
    value: 'LAB_FACILITIES',
    label: 'Lab Facilities',
    help: 'Workbenches, power, tools, safety, or equipment condition in the lab.',
    placeholder:
      'Describe the facility issue — mention the area, workbench, tools, power, or safety concern…',
    icon: Building2,
    selectedFill: 'bg-[#e7f3ea]',
    selectedIconFill: 'bg-sage',
  },
];

export function ReportIssueClient({ labName }: { labName: string | null }) {
  const toast = useToast();
  const cmd = useCommand(createStudentIssue);

  const [category, setCategory] = useState<StudentIssueCategory>('LAB_FACILITIES');
  const [description, setDescription] = useState('');
  const [descriptionError, setDescriptionError] = useState<string | undefined>();

  const selectedOption =
    CATEGORY_OPTIONS.find((opt) => opt.value === category) ?? CATEGORY_OPTIONS[2]!;
  const resolvedError = descriptionError ?? cmd.fieldError('description');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (description.trim().length < 10) {
      setDescriptionError('Describe the issue in at least 10 characters.');
      return;
    }
    setDescriptionError(undefined);

    const r = await cmd.run({
      category,
      description: description.trim(),
    });
    if (r.ok) {
      setDescription('');
      setDescriptionError(undefined);
      toast('Your report has been sent confidentially to the Central Manager.');
    }
  };

  return (
    <div className="space-y-6">
      <Card className="p-6 sm:p-7">
        <CommandErrorBanner error={cmd.error} className="mb-5" />

        <form onSubmit={(e) => void submit(e)} className="space-y-6">
          <fieldset>
            <legend className="mb-3 text-sm font-semibold text-ink">
              What is this issue about?
            </legend>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {CATEGORY_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const selected = category === opt.value;
                return (
                  <label
                    key={opt.value}
                    className={cn(
                      'group relative flex cursor-pointer flex-col rounded-2xl border-2 p-4 sm:p-5',
                      'transition-[transform,box-shadow,background-color,border-color] duration-150 ease-out',
                      'active:translate-x-0 active:translate-y-0 active:shadow-none',
                      'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-black/30 has-[:focus-visible]:ring-offset-2',
                      selected
                        ? cn(
                            '-translate-x-0.5 -translate-y-0.5 border-black shadow-[4px_4px_0_#000]',
                            opt.selectedFill,
                          )
                        : 'border-line-strong bg-[#fafaf7] shadow-[0_0_0_#000] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:border-black hover:bg-surface hover:shadow-[3px_3px_0_#000]',
                    )}
                  >
                    <input
                      type="radio"
                      name="issue-category"
                      value={opt.value}
                      checked={selected}
                      onChange={() => setCategory(opt.value)}
                      className="sr-only"
                    />

                    <div className="flex items-start justify-between gap-3">
                      <span
                        aria-hidden
                        className={cn(
                          'grid size-10 shrink-0 place-items-center rounded-xl border-[1.5px] transition-all duration-150 ease-out',
                          selected
                            ? cn(
                                'border-black text-ink shadow-[2px_2px_0_#000]',
                                opt.selectedIconFill,
                              )
                            : 'border-line-strong bg-surface text-ink-2 group-hover:border-black group-hover:text-ink',
                        )}
                      >
                        <Icon aria-hidden size={18} strokeWidth={1.85} />
                      </span>

                      <span
                        aria-hidden
                        className={cn(
                          'grid size-5 shrink-0 place-items-center rounded-full border-[1.5px] transition-all duration-150 ease-out',
                          selected
                            ? 'scale-100 border-black bg-[#3c3c39] text-white'
                            : 'scale-95 border-line-strong bg-surface text-transparent group-hover:border-black',
                        )}
                      >
                        <Check
                          aria-hidden
                          size={12}
                          strokeWidth={2.75}
                          className={cn(
                            'transition-transform duration-150 ease-out',
                            selected ? 'scale-100' : 'scale-0',
                          )}
                        />
                      </span>
                    </div>

                    <span className="mt-3.5 block text-[15px] font-semibold tracking-[-0.01em] text-ink">
                      {opt.label}
                    </span>
                    <span className="mt-1 block text-xs leading-relaxed text-ink-2">
                      {opt.help}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div>
            <div className="mb-1.5 flex items-baseline justify-between gap-3">
              <label htmlFor="issue-description" className="block text-sm font-medium text-ink">
                Description
              </label>
              <span className="tabular text-xs text-ink-3">{description.length} / 2000</span>
            </div>
            <Textarea
              {...describedBy('issue-description', resolvedError, false)}
              rows={5}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                if (descriptionError) setDescriptionError(undefined);
              }}
              maxLength={2000}
              placeholder={selectedOption.placeholder}
            />
            {resolvedError ? (
              <p id="issue-description-error" role="alert" className="mt-1 text-xs text-danger-fg">
                {resolvedError}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col-reverse items-start justify-between gap-4 border-t border-line pt-5 sm:flex-row sm:items-center">
            <p className="max-w-xl text-xs leading-relaxed text-ink-2">
              This report is strictly confidential. Only the Central Manager can read it — no one
              else at your campus is notified or given access.
              {labName ? ` (${labName} is attached automatically.)` : ''}
            </p>
            <Button
              type="submit"
              variant="primary"
              icon={Send}
              pending={cmd.pending}
              pendingLabel="Sending…"
              className="shrink-0"
            >
              Send to Central Manager
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
