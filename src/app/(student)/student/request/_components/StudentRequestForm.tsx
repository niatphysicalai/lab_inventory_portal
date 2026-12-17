'use client';

import {
  CheckCircle2,
  Home,
  Info,
  PackageOpen,
  PackageSearch,
  Plus,
  Send,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { ApiError, UUID } from '@/contracts';
import { formatCount } from '@/client/format';
import { createStudentRequest } from '@/data-access/client-borrowing-is';
import type { StudentCatalogItem } from '@/data-access/student/views';
import { Badge } from '@/components/ui/Badge';
import { Banner } from '@/components/ui/Banner';
import { Button, LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { CommandErrorBanner } from '@/components/ui/CommandErrorBanner';
import { EmptyState } from '@/components/ui/EmptyState';
import { QuantityInput, Select, Textarea, describedBy } from '@/components/ui/Field';
import { FieldError, focusFirstInvalid } from '@/components/ui/FieldError';

const MAX_REASON_LENGTH = 500;

interface StudentRequestFormProps {
  availableItems: StudentCatalogItem[];
  preselectedItemId: UUID | null;
  labName: string;
}

interface RequestLine {
  key: string;
  itemId: string;
  quantityText: string;
}

interface LineErrors {
  itemId?: string;
  quantity?: string;
}

interface ValidationErrors {
  lines: Record<string, LineErrors>;
  reason?: string;
}

interface SubmittedItem {
  itemName: string;
  serialOrTag: string | null;
  quantity: number;
}

function newLineKey(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `line-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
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

  const [lines, setLines] = useState<RequestLine[]>(() => [
    { key: 'initial-0', itemId: preselectedItemId ?? '', quantityText: '1' },
  ]);
  const [reason, setReason] = useState<string>('');
  const [clientErrors, setClientErrors] = useState<ValidationErrors>({ lines: {} });
  const [serverError, setServerError] = useState<ApiError['error'] | null>(null);
  const [pending, setPending] = useState(false);
  const [submitted, setSubmitted] = useState<SubmittedItem[] | null>(null);

  const itemById = new Map(availableItems.map((item) => [item.itemId, item]));
  const selectedIds = new Set(lines.map((l) => l.itemId).filter(Boolean));
  const canAddMore = lines.length < availableItems.length;

  const summaryItems: { fieldId: string; message: string }[] = [];
  lines.forEach((line, idx) => {
    const errs = clientErrors.lines[line.key];
    if (errs?.itemId) {
      summaryItems.push({
        fieldId: `request-item-${line.key}`,
        message: lines.length > 1 ? `Item ${idx + 1}: ${errs.itemId}` : errs.itemId,
      });
    }
    if (errs?.quantity) {
      summaryItems.push({
        fieldId: `request-quantity-${line.key}`,
        message: lines.length > 1 ? `Item ${idx + 1}: ${errs.quantity}` : errs.quantity,
      });
    }
  });
  if (clientErrors.reason) {
    summaryItems.push({ fieldId: 'request-reason', message: clientErrors.reason });
  }

  function updateLine(key: string, patch: Partial<Pick<RequestLine, 'itemId' | 'quantityText'>>) {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
    setClientErrors((prev) => {
      if (!prev.lines[key]) return prev;
      const nextLines = { ...prev.lines };
      const cur = { ...nextLines[key] };
      if ('itemId' in patch) {
        delete cur.itemId;
        delete cur.quantity;
      }
      if ('quantityText' in patch) delete cur.quantity;
      if (!cur.itemId && !cur.quantity) delete nextLines[key];
      else nextLines[key] = cur;
      return { ...prev, lines: nextLines };
    });
    if (serverError) setServerError(null);
  }

  function addLine() {
    setLines((prev) => [...prev, { key: newLineKey(), itemId: '', quantityText: '1' }]);
  }

  function removeLine(key: string) {
    setLines((prev) => (prev.length > 1 ? prev.filter((l) => l.key !== key) : prev));
    setClientErrors((prev) => {
      if (!prev.lines[key]) return prev;
      const nextLines = { ...prev.lines };
      delete nextLines[key];
      return { ...prev, lines: nextLines };
    });
  }

  function validate(): {
    errors: ValidationErrors;
    parsed: { key: string; item: StudentCatalogItem; quantity: number }[];
  } {
    const errors: ValidationErrors = { lines: {} };
    const parsed: { key: string; item: StudentCatalogItem; quantity: number }[] = [];
    const seenItems = new Set<string>();

    for (const line of lines) {
      const lineErr: LineErrors = {};
      const item = line.itemId ? (itemById.get(line.itemId) ?? null) : null;

      if (!item) {
        lineErr.itemId = 'Select the equipment you want to borrow.';
      } else if (seenItems.has(item.itemId)) {
        lineErr.itemId = 'This item is already in your request. Adjust its quantity instead.';
      } else {
        seenItems.add(item.itemId);
      }

      const trimmedQty = line.quantityText.trim();
      const isWholeNumber = /^\d+$/.test(trimmedQty);
      const parsedQuantity = isWholeNumber ? Number(trimmedQty) : Number.NaN;

      if (!isWholeNumber || !Number.isSafeInteger(parsedQuantity) || parsedQuantity < 1) {
        lineErr.quantity = 'Enter a whole number of 1 or more.';
      } else if (item && parsedQuantity > item.availableQuantity) {
        lineErr.quantity = `Only ${formatCount(item.availableQuantity)} available in ${labName} right now.`;
      }

      if (lineErr.itemId || lineErr.quantity) {
        errors.lines[line.key] = lineErr;
      } else if (item) {
        parsed.push({ key: line.key, item, quantity: parsedQuantity });
      }
    }

    const trimmedReason = reason.trim();
    if (trimmedReason.length === 0) {
      errors.reason = 'Explain why you need this equipment.';
    } else if (trimmedReason.length > MAX_REASON_LENGTH) {
      errors.reason = `Use at most ${MAX_REASON_LENGTH} characters.`;
    }

    return { errors, parsed };
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { errors, parsed } = validate();
    setClientErrors(errors);
    setServerError(null);

    if (Object.keys(errors.lines).length > 0 || errors.reason || parsed.length === 0) {
      focusFirstInvalid();
      return;
    }

    setPending(true);
    const trimmedReason = reason.trim();
    const succeeded: SubmittedItem[] = [];
    const succeededKeys = new Set<string>();

    try {
      for (const entry of parsed) {
        const result = await createStudentRequest(
          {
            itemId: entry.item.itemId,
            quantity: entry.quantity,
            reason: trimmedReason,
          },
          newLineKey(),
        );
        if (result.ok) {
          succeeded.push({
            itemName: entry.item.name,
            serialOrTag: entry.item.serialOrTag,
            quantity: entry.quantity,
          });
          succeededKeys.add(entry.key);
        } else {
          setServerError(result.error);
          if (succeededKeys.size > 0) {
            setLines((prev) => prev.filter((l) => !succeededKeys.has(l.key)));
            router.refresh();
          }
          setPending(false);
          return;
        }
      }

      setSubmitted(succeeded);
      setClientErrors({ lines: {} });
      router.refresh();
    } catch {
      setServerError({
        code: 'INTERNAL',
        message: 'Something went wrong while submitting your request.',
        action: 'Check your connection and try again.',
        requestId: 'client',
      });
    } finally {
      setPending(false);
    }
  }

  function handleSubmitAnother() {
    setSubmitted(null);
    setLines([{ key: newLineKey(), itemId: '', quantityText: '1' }]);
    setReason('');
    setClientErrors({ lines: {} });
    setServerError(null);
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
              {submitted.length === 1
                ? 'Request submitted'
                : `${submitted.length} requests submitted`}
            </h2>
          </div>

          <Banner
            tone="success"
            title={
              submitted.length === 1
                ? 'Your request has been sent to your Instructor for approval.'
                : 'Your requests have been sent to your Instructor for approval.'
            }
          >
            <ul className="mt-1.5 list-disc space-y-1 pl-4">
              {submitted.map((entry, i) => (
                <li key={`${entry.itemName}-${i}`}>
                  <span className="tabular font-medium text-ink">
                    {formatCount(entry.quantity)} × {entry.itemName}
                  </span>
                  {entry.serialOrTag ? (
                    <>
                      {' '}
                      <span className="font-mono text-xs text-ink-3">({entry.serialOrTag})</span>
                    </>
                  ) : null}
                </li>
              ))}
            </ul>
            <p className="mt-2">
              Requested from {labName}. Equipment is not reserved until your Instructor approves
              each item.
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
            Borrowing from <span className="font-medium text-ink">{labName}</span>. Add one or more
            parts below.
          </p>
        </div>

        <CommandErrorBanner error={serverError} className="mb-4" />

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
          <div className="mb-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-ink">
                Equipment {lines.length > 1 ? `(${lines.length} items)` : ''}
              </span>
              {canAddMore ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  icon={Plus}
                  disabled={pending}
                  onClick={addLine}
                >
                  Add another item
                </Button>
              ) : null}
            </div>

            {lines.map((line, index) => {
              const selectedItem = line.itemId ? (itemById.get(line.itemId) ?? null) : null;
              const lineErr = clientErrors.lines[line.key];
              const itemFieldId = `request-item-${line.key}`;
              const qtyFieldId = `request-quantity-${line.key}`;

              return (
                <div key={line.key} className="rounded-lg border border-line bg-subtle/40 p-3.5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                    <div className="min-w-0 flex-1">
                      <label
                        htmlFor={itemFieldId}
                        className="mb-1 block text-xs font-medium text-ink-2"
                      >
                        {lines.length > 1 ? `Item ${index + 1}` : 'Item'}
                      </label>
                      <Select
                        {...describedBy(itemFieldId, lineErr?.itemId, false)}
                        name={`itemId-${index}`}
                        value={line.itemId}
                        disabled={pending}
                        onChange={(event) => updateLine(line.key, { itemId: event.target.value })}
                      >
                        <option value="">Choose a part…</option>
                        {availableItems.map((item) => {
                          const takenElsewhere =
                            item.itemId !== line.itemId && selectedIds.has(item.itemId);
                          return (
                            <option key={item.itemId} value={item.itemId} disabled={takenElsewhere}>
                              {formatItemOption(item)}
                              {takenElsewhere ? ' — already added' : ''}
                            </option>
                          );
                        })}
                      </Select>
                      {lineErr?.itemId ? (
                        <FieldError id={itemFieldId}>{lineErr.itemId}</FieldError>
                      ) : null}
                    </div>

                    <div className="w-full shrink-0 sm:w-28">
                      <label
                        htmlFor={qtyFieldId}
                        className="mb-1 block text-xs font-medium text-ink-2"
                      >
                        Quantity
                      </label>
                      <QuantityInput
                        {...describedBy(qtyFieldId, lineErr?.quantity, false)}
                        name={`quantity-${index}`}
                        min={1}
                        max={selectedItem?.availableQuantity}
                        value={line.quantityText}
                        disabled={pending}
                        onChange={(event) =>
                          updateLine(line.key, { quantityText: event.target.value })
                        }
                      />
                      {lineErr?.quantity ? (
                        <FieldError id={qtyFieldId}>{lineErr.quantity}</FieldError>
                      ) : null}
                    </div>

                    {lines.length > 1 ? (
                      <div className="sm:pt-5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          icon={Trash2}
                          disabled={pending}
                          aria-label={`Remove item ${index + 1}`}
                          onClick={() => removeLine(line.key)}
                        >
                          Remove
                        </Button>
                      </div>
                    ) : null}
                  </div>

                  {selectedItem ? (
                    <div className="mt-2.5 flex min-w-0 flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-2 text-xs">
                      <span className="truncate text-ink-2">
                        {selectedItem.serialOrTag ? (
                          <span className="font-mono text-ink-3">{selectedItem.serialOrTag}</span>
                        ) : (
                          'Bulk item'
                        )}
                      </span>
                      <Badge tone="success" marker="●" className="tabular">
                        {formatCount(selectedItem.availableQuantity)} available
                      </Badge>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>

          <div
            aria-live="polite"
            className="mb-4 rounded-md border border-accent-line bg-accent-subtle/60 px-3.5 py-2.5 text-xs text-ink-2"
          >
            <p className="flex items-start gap-1.5 leading-relaxed text-ink-2">
              <Info
                aria-hidden="true"
                size={14}
                strokeWidth={1.75}
                className="mt-0.5 shrink-0 text-accent"
              />
              <span>
                Submitting a request does not reserve equipment yet — your Instructor reviews each
                item and reserves it upon approval.
              </span>
            </p>
          </div>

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
              {...describedBy('request-reason', clientErrors.reason, true)}
              name="reason"
              rows={4}
              maxLength={MAX_REASON_LENGTH}
              required
              disabled={pending}
              value={reason}
              placeholder="Explain why you need this equipment and what you will use it for."
              onChange={(event) => {
                setReason(event.target.value);
                setClientErrors((prev) => ({ ...prev, reason: undefined }));
                if (serverError) setServerError(null);
              }}
            />
            {clientErrors.reason ? (
              <FieldError id="request-reason">{clientErrors.reason}</FieldError>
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
              pending={pending}
              pendingLabel={
                lines.length > 1 ? `Submitting ${lines.length} requests…` : 'Submitting request…'
              }
            >
              {lines.length > 1 ? `Submit ${lines.length} requests` : 'Submit request'}
            </Button>
          </div>
        </form>
      </Card>
    </section>
  );
}
