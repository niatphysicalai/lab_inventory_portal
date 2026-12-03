'use client';

import {
  CheckCircle2,
  Home,
  Info,
  PackageOpen,
  PackageSearch,
  Plus,
  Send,
  TriangleAlert,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { UUID } from '@/contracts';
import { formatCount } from '@/client/format';
import { useCommand } from '@/client/use-command';
import { createStudentRequest } from '@/data-access/client-borrowing-is';
import type { StudentCatalogItem } from '@/data-access/student/views';
import { Badge } from '@/components/ui/Badge';
import { Banner } from '@/components/ui/Banner';
import { Button, LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { CommandErrorBanner } from '@/components/ui/CommandErrorBanner';
import { EmptyState } from '@/components/ui/EmptyState';
import { Field, QuantityInput, Select, Textarea, describedBy } from '@/components/ui/Field';
import { FieldError, focusFirstInvalid } from '@/components/ui/FieldError';

const MAX_REASON_LENGTH = 500;

interface StudentRequestFormProps {
  availableItems: StudentCatalogItem[];
  preselectedItemId: UUID | null;
  labName: string;
}

interface ValidationErrors {
  itemId?: string;
  quantity?: string;
  reason?: string;
}

interface SubmittedSummary {
  itemName: string;
  serialOrTag: string | null;
  quantity: number;
}

function formatItemOption(item: StudentCatalogItem): string {
  const availability = `${formatCount(item.availableQuantity)} available`;
  return item.serialOrTag
    ? `${item.name} (${item.serialOrTag} · ${availability})`
    : `${item.name} (${availability})`;
}

export function StudentRequestForm({
  availableItems,
  preselectedItemId,
  labName,
}: StudentRequestFormProps) {
  const router = useRouter();
  const cmd = useCommand(createStudentRequest);

  const [itemId, setItemId] = useState<string>(preselectedItemId ?? '');
  const [quantityText, setQuantityText] = useState<string>('1');
  const [reason, setReason] = useState<string>('');
  const [clientErrors, setClientErrors] = useState<ValidationErrors>({});
  const [submitted, setSubmitted] = useState<SubmittedSummary | null>(null);

  const selectedItem = availableItems.find((item) => item.itemId === itemId) ?? null;

  const itemError = clientErrors.itemId ?? cmd.fieldError('itemId');
  const quantityError = clientErrors.quantity ?? cmd.fieldError('quantity');
  const reasonError = clientErrors.reason ?? cmd.fieldError('reason');

  const summaryItems: { fieldId: string; message: string }[] = [];
  if (itemError) summaryItems.push({ fieldId: 'request-item', message: itemError });
  if (quantityError) summaryItems.push({ fieldId: 'request-quantity', message: quantityError });
  if (reasonError) summaryItems.push({ fieldId: 'request-reason', message: reasonError });

  function validate(): { errors: ValidationErrors; parsedQuantity: number } {
    const errors: ValidationErrors = {};

    if (!itemId || !selectedItem) {
      errors.itemId = 'Select the equipment you want to borrow.';
    }

    const trimmedQty = quantityText.trim();
    const isWholeNumber = /^\d+$/.test(trimmedQty);
    const parsedQuantity = isWholeNumber ? Number(trimmedQty) : Number.NaN;

    if (!isWholeNumber || !Number.isSafeInteger(parsedQuantity) || parsedQuantity < 1) {
      errors.quantity = 'Enter a whole number of 1 or more.';
    } else if (selectedItem && parsedQuantity > selectedItem.availableQuantity) {
      errors.quantity = `Only ${formatCount(selectedItem.availableQuantity)} available in ${labName} right now.`;
    }

    const trimmedReason = reason.trim();
    if (trimmedReason.length === 0) {
      errors.reason = 'Explain why you need this equipment.';
    } else if (trimmedReason.length > MAX_REASON_LENGTH) {
      errors.reason = `Use at most ${MAX_REASON_LENGTH} characters.`;
    }

    return { errors, parsedQuantity };
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { errors, parsedQuantity } = validate();
    setClientErrors(errors);

    if (Object.keys(errors).length > 0 || !selectedItem) {
      focusFirstInvalid();
      return;
    }

    const result = await cmd.run({
      itemId: selectedItem.itemId,
      quantity: parsedQuantity,
      reason: reason.trim(),
    });

    if (result.ok) {
      setSubmitted({
        itemName: selectedItem.name,
        serialOrTag: selectedItem.serialOrTag,
        quantity: parsedQuantity,
      });
      setClientErrors({});
      router.refresh();
    } else if (result.error.fieldErrors?.length) {
      focusFirstInvalid();
    }
  }

  function handleSubmitAnother() {
    setSubmitted(null);
    setItemId('');
    setQuantityText('1');
    setReason('');
    setClientErrors({});
    cmd.reset();
  }

  function jumpToField(fieldId: string) {
    const element = document.getElementById(fieldId);
    if (element instanceof HTMLElement) {
      element.focus();
      element.scrollIntoView({ block: 'nearest' });
    }
  }

  if (submitted) {
    return (
      <section aria-labelledby="request-submitted-heading" className="min-w-0 max-w-2xl">
        <Card className="border-success-line p-5">
          <div className="mb-3 flex items-center gap-2 text-success-fg">
            <CheckCircle2 aria-hidden="true" size={18} strokeWidth={1.75} className="shrink-0" />
            <h2
              id="request-submitted-heading"
              className="text-base font-semibold tracking-[-0.01em] text-ink"
            >
              Request submitted
            </h2>
          </div>

          <Banner
            tone="success"
            title="Your request has been sent to your Instructor for approval."
          >
            <p className="mt-0.5">
              Requested{' '}
              <span className="tabular font-medium text-ink">
                {formatCount(submitted.quantity)} × {submitted.itemName}
              </span>
              {submitted.serialOrTag ? (
                <>
                  {' '}
                  <span className="font-mono text-xs text-ink-3">({submitted.serialOrTag})</span>
                </>
              ) : null}{' '}
              from {labName}. Equipment is not reserved until your Instructor approves the request.
            </p>
          </Banner>

          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <Button variant="primary" icon={Plus} onClick={handleSubmitAnother}>
              Submit another request
            </Button>
            <LinkButton href="/student/stock" variant="secondary" icon={PackageSearch}>
              Browse available stock
            </LinkButton>
            <LinkButton href="/student" variant="ghost" icon={Home}>
              Back to Home
            </LinkButton>
          </div>
        </Card>
      </section>
    );
  }

  if (availableItems.length === 0) {
    return (
      <section aria-label="New borrowing request" className="min-w-0 max-w-2xl">
        <EmptyState
          icon={PackageOpen}
          title="No equipment available to request right now"
          action={
            <LinkButton href="/student/stock" variant="secondary" icon={PackageSearch}>
              Browse available stock
            </LinkButton>
          }
        >
          There are currently no items available in {labName}. Check back later or review your
          existing requests below.
        </EmptyState>
      </section>
    );
  }

  const quantityHelp = selectedItem
    ? `Up to ${formatCount(selectedItem.availableQuantity)} available in ${labName} right now.`
    : 'Select an equipment item first to see how many units are available.';

  return (
    <section aria-labelledby="new-request-heading" className="min-w-0 max-w-2xl">
      <Card className="p-5">
        <div className="mb-4 min-w-0">
          <h2
            id="new-request-heading"
            className="text-base font-semibold tracking-[-0.01em] text-ink"
          >
            New borrowing request
          </h2>
          <p className="mt-0.5 text-sm text-ink-2">
            Borrowing from <span className="font-medium text-ink">{labName}</span>.
          </p>
        </div>

        <CommandErrorBanner error={cmd.error} className="mb-4" />

        {summaryItems.length > 0 ? (
          <div
            role="alert"
            tabIndex={-1}
            className="mb-4 rounded-lg border border-danger-line border-l-[3px] border-l-danger-fg bg-danger-bg px-4 py-3 text-sm text-ink focus:outline-none"
          >
            <div className="flex items-start gap-2.5">
              <TriangleAlert
                aria-hidden="true"
                size={16}
                strokeWidth={1.75}
                className="mt-0.5 shrink-0 text-danger-fg"
              />
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-ink">Please check the form before submitting</p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-danger-fg">
                  {summaryItems.map((entry) => (
                    <li key={entry.fieldId}>
                      <button
                        type="button"
                        onClick={() => jumpToField(entry.fieldId)}
                        className="cursor-pointer text-left underline-offset-2 hover:underline"
                      >
                        {entry.message}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} noValidate className="min-w-0">
          <Field id="request-item" label="Equipment" error={itemError}>
            <Select
              {...describedBy('request-item', itemError, false)}
              name="itemId"
              value={itemId}
              disabled={cmd.pending}
              onChange={(event) => {
                const nextId = event.target.value;
                setItemId(nextId);
                setClientErrors((prev) => ({ ...prev, itemId: undefined, quantity: undefined }));
                if (cmd.error) cmd.reset();
              }}
            >
              <option value="">Select equipment…</option>
              {availableItems.map((item) => (
                <option key={item.itemId} value={item.itemId}>
                  {formatItemOption(item)}
                </option>
              ))}
            </Select>
          </Field>

          <div
            aria-live="polite"
            className="mb-4 rounded-md border border-accent-line bg-accent-subtle/60 px-3.5 py-2.5 text-xs text-ink-2"
          >
            {selectedItem ? (
              <div className="mb-1.5 flex min-w-0 flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm">
                  <span className="font-medium text-ink">{selectedItem.name}</span>
                  {selectedItem.serialOrTag ? (
                    <span className="font-mono text-xs text-ink-3">{selectedItem.serialOrTag}</span>
                  ) : null}
                </div>
                <Badge tone="success" marker="●" className="tabular">
                  {formatCount(selectedItem.availableQuantity)} available
                </Badge>
              </div>
            ) : null}
            <p className="flex items-start gap-1.5 leading-relaxed text-ink-2">
              <Info
                aria-hidden="true"
                size={14}
                strokeWidth={1.75}
                className="mt-0.5 shrink-0 text-accent"
              />
              <span>
                Submitting a request does not reserve equipment yet — it is reserved once your
                Instructor approves.
              </span>
            </p>
          </div>

          <Field id="request-quantity" label="Quantity" help={quantityHelp} error={quantityError}>
            <div className="flex flex-wrap items-center gap-3">
              <QuantityInput
                {...describedBy('request-quantity', quantityError, true)}
                name="quantity"
                min={1}
                max={selectedItem?.availableQuantity}
                value={quantityText}
                disabled={cmd.pending}
                className="w-28"
                onChange={(event) => {
                  setQuantityText(event.target.value);
                  setClientErrors((prev) => ({ ...prev, quantity: undefined }));
                  if (cmd.error) cmd.reset();
                }}
              />
              {selectedItem ? (
                <span className="tabular text-xs text-ink-3">
                  of {formatCount(selectedItem.availableQuantity)} available
                </span>
              ) : null}
            </div>
          </Field>

          <div className="mb-5 flex flex-col gap-1.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <label htmlFor="request-reason" className="text-sm font-medium text-ink">
                Reason for borrowing
              </label>
              <span
                className={`tabular text-xs ${
                  reason.length > MAX_REASON_LENGTH ? 'font-medium text-danger-fg' : 'text-ink-3'
                }`}
              >
                {formatCount(reason.length)} / {formatCount(MAX_REASON_LENGTH)}
              </span>
            </div>
            <Textarea
              {...describedBy('request-reason', reasonError, true)}
              name="reason"
              rows={4}
              maxLength={MAX_REASON_LENGTH}
              required
              disabled={cmd.pending}
              value={reason}
              placeholder="Explain why you need this equipment and what you will use it for."
              onChange={(event) => {
                setReason(event.target.value);
                setClientErrors((prev) => ({ ...prev, reason: undefined }));
                if (cmd.error) cmd.reset();
              }}
            />
            {reasonError ? (
              <FieldError id="request-reason">{reasonError}</FieldError>
            ) : (
              <p id="request-reason-help" className="text-xs text-ink-3">
                Your Instructor sees this note when deciding whether to approve your request.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-line pt-4">
            <LinkButton href="/student/stock" variant="secondary">
              Browse available stock
            </LinkButton>
            <Button
              type="submit"
              variant="primary"
              icon={Send}
              pending={cmd.pending}
              pendingLabel="Submitting request…"
            >
              Submit request
            </Button>
          </div>
        </form>
      </Card>
    </section>
  );
}
