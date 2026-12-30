'use client';

import { ChevronDown, Minus, PackageOpen, Phone, Plus, Search, Send, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { formatCount, plural } from '@/client/format';
import { runEach, type FailedPart } from '@/client/run-each';
import { createStudentRequest } from '@/data-access/client-borrowing-is';
import type { StudentCatalogItem } from '@/data-access/student/views';
import { PhoneRequiredModal } from '@/components/domain/PhoneRequiredModal';
import { PartImage } from '@/components/flow/PartImage';
import { Banner } from '@/components/ui/Banner';
import { Button, IconButton } from '@/components/ui/Button';
import { cn } from '@/components/ui/cn';
import { EmptyState } from '@/components/ui/EmptyState';
import { inputClass, Select } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toast';

export interface PickerItem extends StudentCatalogItem {
  categories: string[];
}

interface Chosen {
  item: PickerItem;
  quantity: number;
}

const MAX_REASON = 500;
const PAGE = 24;

function Stepper({
  item,
  quantity,
  onChange,
  className,
}: {
  item: PickerItem;
  quantity: number;
  onChange: (quantity: number) => void;
  className?: string;
}) {
  const button =
    'grid size-7 cursor-pointer place-items-center rounded-full transition-colors duration-150 hover:bg-black/10 disabled:cursor-not-allowed disabled:opacity-35';
  return (
    <span
      className={cn('inline-flex h-9 shrink-0 items-center gap-0.5 rounded-full px-1', className)}
    >
      <button
        type="button"
        aria-label={quantity === 1 ? `Remove ${item.name}` : `One less ${item.name}`}
        onClick={() => onChange(quantity - 1)}
        className={button}
      >
        <Minus aria-hidden size={14} strokeWidth={2.2} />
      </button>
      <input
        inputMode="numeric"
        aria-label={`Quantity of ${item.name}`}
        value={quantity}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          const next = Number(e.target.value.replace(/\D/g, ''));
          if (next > 0) onChange(next);
        }}
        className="tabular w-8 bg-transparent text-center text-sm font-semibold"
      />
      <button
        type="button"
        aria-label={`One more ${item.name}`}
        disabled={quantity >= item.availableQuantity}
        onClick={() => onChange(quantity + 1)}
        className={button}
      >
        <Plus aria-hidden size={14} strokeWidth={2.2} />
      </button>
    </span>
  );
}

/** Pick parts from the photo grid, then send them together from the bar at the bottom. */
export function PartPicker({
  items,
  preselectedItemId,
  initialPhone,
  initialEmail,
}: {
  items: PickerItem[];
  preselectedItemId: string | null;
  initialPhone: string | null;
  initialEmail: string | null;
}) {
  const router = useRouter();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [shown, setShown] = useState(PAGE);
  const [quantities, setQuantities] = useState<ReadonlyMap<string, number>>(
    () => new Map(preselectedItemId ? [[preselectedItemId, 1]] : []),
  );
  const [open, setOpen] = useState(Boolean(preselectedItemId));
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState(false);
  const [phone, setPhone] = useState<string | null>(initialPhone);
  const [phoneModalOpen, setPhoneModalOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState<FailedPart<Chosen>[]>([]);
  const keys = useRef(new Map<string, string>());
  const [firstSent, setFirstSent] = useState<string | null>(null);
  const reasonRef = useRef<HTMLTextAreaElement>(null);

  const categories = [...new Set(items.flatMap((i) => i.categories))].sort((a, b) =>
    a.localeCompare(b),
  );
  const needle = search.trim().toLowerCase();
  const matches = items.filter(
    (i) =>
      (!category || i.categories.includes(category)) &&
      (!needle ||
        [i.name, i.serialOrTag ?? '', ...i.categories].some((t) =>
          t.toLowerCase().includes(needle),
        )),
  );
  const chosen: Chosen[] = items.flatMap((item) => {
    const quantity = quantities.get(item.itemId);
    return quantity ? [{ item, quantity: Math.min(quantity, item.availableQuantity) }] : [];
  });
  const totalUnits = chosen.reduce((sum, c) => sum + c.quantity, 0);

  function setQuantity(item: PickerItem, quantity: number) {
    setFailed([]);
    // A changed quantity is a different request, so it must not reuse the earlier key.
    keys.current.delete(item.itemId);
    setQuantities((prev) => {
      const next = new Map(prev);
      if (quantity < 1) next.delete(item.itemId);
      else next.set(item.itemId, Math.min(quantity, item.availableQuantity));
      return next;
    });
  }

  async function submit(bypassPhoneCheck = false) {
    // Always open the review & request-name popup first (without flashing an error) if it's currently closed.
    if (!open) {
      setOpen(true);
      setReasonError(false);
      requestAnimationFrame(() => reasonRef.current?.focus());
      return;
    }
    const why = reason.trim();
    if (!why) {
      setReasonError(true);
      requestAnimationFrame(() => reasonRef.current?.focus());
      return;
    }
    if (!bypassPhoneCheck && !phone) {
      setPhoneModalOpen(true);
      return;
    }
    setPending(true);
    setFailed([]);
    let focus = firstSent;
    const result = await runEach(
      chosen,
      (c) => c.item.itemId,
      keys.current,
      async (c, key) => {
        const sent = await createStudentRequest(
          { itemId: c.item.itemId, quantity: c.quantity, reason: why },
          key,
        );
        if (sent.ok) focus ??= sent.data.requestId;
        return sent;
      },
    );
    if (result.failed.length === 0) {
      toast('Request sent to your Instructor.');
      router.push(`/student?request=${focus}`);
      router.refresh();
      return;
    }
    setPending(false);
    setFirstSent(focus);
    if (result.failed.some((f) => f.error.fieldErrors?.some((fe) => fe.path === 'phone'))) {
      setPhone(null);
      setPhoneModalOpen(true);
      return;
    }
    setFailed(result.failed);
    setOpen(true);
    setQuantities(new Map(result.failed.map((f) => [f.part.item.itemId, f.part.quantity])));
    router.refresh();
  }

  if (items.length === 0) {
    return (
      <EmptyState icon={PackageOpen} title="No parts available right now">
        Nothing is available to borrow in your campus lab at the moment. Check again later.
      </EmptyState>
    );
  }

  return (
    <div className="min-w-0">
      <div className="mb-5 flex min-w-0 flex-wrap items-center gap-3 rounded-lg border border-line bg-surface p-3.5 shadow-card">
        <label className="relative min-w-[240px] flex-1">
          <span className="sr-only">Search parts</span>
          <Search
            aria-hidden
            size={16}
            strokeWidth={1.75}
            className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-ink-3"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setShown(PAGE);
            }}
            placeholder="Search Arduino, sensor, servo…"
            className={cn(inputClass, 'pl-10!')}
          />
        </label>
        <Select
          aria-label="Category"
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setShown(PAGE);
          }}
          className="w-auto! max-w-[240px]"
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </Select>
        <p aria-live="polite" className="tabular px-1 text-sm text-ink-2">
          {plural(matches.length, 'part')}
        </p>
      </div>

      {matches.length === 0 ? (
        <EmptyState icon={Search} title="No parts match">
          Try a different word or choose another category.
        </EmptyState>
      ) : (
        <ul className="grid min-w-0 grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-4 xl:gap-5">
          {matches.slice(0, shown).map((item) => {
            const quantity = quantities.get(item.itemId) ?? 0;
            return (
              <li
                key={item.itemId}
                className={cn(
                  'flex min-w-0 flex-col justify-between rounded-[26px] bg-surface p-2.5 pb-3.5 transition-[transform,box-shadow] duration-200',
                  quantity > 0
                    ? 'shadow-rail ring-2 ring-sky'
                    : 'shadow-card ring-1 ring-line hover:-translate-y-0.5 hover:shadow-rail',
                )}
              >
                <button
                  type="button"
                  aria-pressed={quantity > 0}
                  disabled={pending}
                  onClick={() => setQuantity(item, quantity > 0 ? 0 : 1)}
                  className="min-w-0 cursor-pointer rounded-[18px] text-left"
                >
                  <PartImage
                    src={item.imageUrl}
                    className="aspect-[4/3] w-full rounded-[18px] p-3"
                  />
                  <span className="mt-3 block truncate px-2 text-[13px] font-medium text-ink-3">
                    {item.categories.join(', ')}
                  </span>
                  <span className="mt-0.5 line-clamp-2 min-h-[44px] px-2 text-base font-medium break-words">
                    {item.name}
                    {item.serialOrTag ? (
                      <span className="block font-mono text-xs text-ink-3">{item.serialOrTag}</span>
                    ) : null}
                  </span>
                </button>
                <div className="mt-2.5 flex min-h-9 items-center justify-between gap-2 px-2">
                  <span className="tabular inline-flex min-w-0 items-center gap-1.5 text-[13px] text-ink-2">
                    <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-success-fg" />
                    {formatCount(item.availableQuantity)} left
                  </span>
                  {quantity > 0 ? (
                    <Stepper
                      item={item}
                      quantity={quantity}
                      onChange={(q) => setQuantity(item, q)}
                      className="bg-sky"
                    />
                  ) : (
                    <button
                      type="button"
                      aria-label={`Add ${item.name}`}
                      disabled={pending}
                      onClick={() => setQuantity(item, 1)}
                      className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-full bg-neutral-bg px-3.5 text-[13px] font-semibold transition-colors duration-150 hover:bg-sky"
                    >
                      <Plus aria-hidden size={14} strokeWidth={2.2} />
                      Add
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {matches.length > shown ? (
        <div className="mt-6 flex justify-center">
          <Button onClick={() => setShown((n) => n + PAGE)}>
            Show more parts ({formatCount(matches.length - shown)})
          </Button>
        </div>
      ) : null}

      {chosen.length > 0 ? (
        <section
          aria-label="Your request"
          className="sticky bottom-4 z-20 mx-auto mt-8 w-full max-w-[700px] motion-safe:animate-[backdrop-rise_320ms_cubic-bezier(0.22,1,0.36,1)_both]"
        >
          {open ? (
            <div className="absolute inset-x-0 bottom-full mb-3 flex max-h-[calc(100dvh-13rem)] flex-col rounded-[24px] border-2 border-black bg-surface p-5 shadow-[6px_6px_0_#000]">
              <div className="flex items-start justify-between gap-3 border-b border-line pb-3">
                <div className="min-w-0">
                  <h2 className="text-lg font-semibold">Your request</h2>
                  <p className="text-sm text-ink-2">
                    Check the quantities and give this request a name or reason before sending.
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={pending}
                    onClick={() => {
                      setQuantities(new Map());
                      setFailed([]);
                      keys.current.clear();
                    }}
                  >
                    Clear all
                  </Button>
                  <IconButton
                    icon={ChevronDown}
                    label="Close request summary"
                    onClick={() => setOpen(false)}
                  />
                </div>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto">
                {failed.length > 0 ? (
                  <Banner
                    tone="danger"
                    title={`${plural(failed.length, 'part')} could not be sent`}
                    className="mt-3"
                  >
                    <ul className="space-y-1">
                      {failed.map((f) => (
                        <li key={f.part.item.itemId}>
                          <span className="font-medium text-ink">{f.part.item.name}:</span>{' '}
                          {f.error.message} {f.error.action}
                        </li>
                      ))}
                    </ul>
                    {firstSent ? <p className="mt-1">The other parts were sent.</p> : null}
                  </Banner>
                ) : null}
                <ul className="mt-3 max-h-[230px] space-y-2 overflow-y-auto">
                  {chosen.map(({ item, quantity }) => (
                    <li
                      key={item.itemId}
                      className="flex min-w-0 items-center justify-between gap-3 rounded-[14px] bg-[#f4f5f1] px-3 py-2"
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        <PartImage src={item.imageUrl} className="h-10 w-12 rounded-sm bg-white!" />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium">{item.name}</span>
                          <span className="tabular block text-xs text-ink-2">
                            {formatCount(item.availableQuantity)} available
                          </span>
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1">
                        <Stepper
                          item={item}
                          quantity={quantity}
                          onChange={(q) => setQuantity(item, q)}
                          className="border border-line-strong bg-surface"
                        />
                        <IconButton
                          icon={X}
                          label={`Remove ${item.name} from the request`}
                          onClick={() => setQuantity(item, 0)}
                        />
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="p-1 pt-4">
                  <label htmlFor="request-reason" className="text-sm font-semibold">
                    Request name / what are the parts for?
                  </label>
                  <textarea
                    ref={reasonRef}
                    id="request-reason"
                    name="reason"
                    rows={2}
                    maxLength={MAX_REASON}
                    value={reason}
                    disabled={pending}
                    aria-invalid={reasonError || undefined}
                    aria-describedby={reasonError ? 'request-reason-error' : undefined}
                    onChange={(e) => {
                      setReason(e.target.value);
                      if (e.target.value.trim()) setReasonError(false);
                    }}
                    placeholder="For example: Smart irrigation prototype"
                    className={cn(
                      'mt-1.5 w-full resize-none rounded-[14px] border bg-surface px-4 py-2.5 text-sm placeholder:text-ink-3',
                      reasonError ? 'border-danger-solid bg-danger-bg' : 'border-line-strong',
                    )}
                  />
                  {reasonError ? (
                    <p id="request-reason-error" className="mt-1 text-sm text-danger-fg">
                      Enter a request name or reason. Your Instructor sees this.
                    </p>
                  ) : null}
                  {!phone ? (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-warning-line bg-warning-bg/50 px-3.5 py-2.5 text-xs text-ink">
                      <span className="flex items-center gap-2">
                        <Phone aria-hidden size={14} strokeWidth={2} className="shrink-0" />
                        <span>
                          A phone number is required before sending requests so lab staff can reach
                          you.
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setPhoneModalOpen(true)}
                        className="cursor-pointer font-semibold text-ink underline underline-offset-2 hover:text-accent"
                      >
                        Add phone number
                      </button>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}

          <div className="flex items-center justify-between gap-3 rounded-full border-2 border-black bg-surface px-3 py-2.5 shadow-[5px_5px_0_#000]">
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpen((v) => !v)}
              className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-full p-1 text-left transition-colors duration-150 hover:bg-subtle"
            >
              <span className="flex shrink-0 -space-x-2.5">
                {chosen.slice(0, 4).map(({ item }) => (
                  <PartImage
                    key={item.itemId}
                    src={item.imageUrl}
                    className="size-10 rounded-full border-2 border-white"
                  />
                ))}
                {chosen.length > 4 ? (
                  <span className="tabular z-10 grid size-10 place-items-center rounded-full border-2 border-white bg-black text-xs font-semibold text-white">
                    +{chosen.length - 4}
                  </span>
                ) : null}
              </span>
              <span className="min-w-0 flex-1">
                <span className="tabular block truncate text-base font-semibold">
                  {plural(chosen.length, 'part')}, {plural(totalUnits, 'unit')}
                </span>
                <span className="block truncate text-[13px] text-ink-2">
                  {reason.trim() || 'Review and say what they are for'}
                </span>
              </span>
              <ChevronDown
                aria-hidden
                size={18}
                strokeWidth={1.75}
                className={cn('shrink-0 transition-transform', !open && 'rotate-180')}
              />
            </button>
            <Button
              variant="primary"
              icon={Send}
              pending={pending}
              pendingLabel="Sending…"
              onClick={() => void submit()}
              className="h-12! shrink-0 px-6! text-base!"
            >
              Send request
            </Button>
          </div>
        </section>
      ) : null}

      <PhoneRequiredModal
        open={phoneModalOpen}
        onClose={() => setPhoneModalOpen(false)}
        initialEmail={initialEmail}
        continueLabel={reason.trim() && open ? 'Save & send request' : 'Save phone number'}
        onSaved={(savedPhone) => {
          setPhone(savedPhone);
          setPhoneModalOpen(false);
          if (open && reason.trim() && chosen.length > 0) {
            void submit(true);
          }
        }}
      />
    </div>
  );
}
