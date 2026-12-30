'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowRight, Calendar, CheckCircle2, Clock, CornerDownLeft, MapPin } from 'lucide-react';
import { PHOTO_POSITIONS } from '@/contracts/domain/enums';
import { formatDate, formatDateTime, units } from '@/client/format';
import { useCommand } from '@/client/use-command';
import { PhotoThumb } from '@/components/domain/PhotoThumb';
import { StatusBadge, studentProgressIcon } from '@/components/domain/StatusBadge';
import { Badge } from '@/components/ui/Badge';
import { Banner } from '@/components/ui/Banner';
import { Button, LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/components/ui/cn';
import { acceptStudentHandover, startStudentReturn } from '@/data-access/client-borrowing-is';
import {
  describeStudentRequestProgress,
  type StudentBorrowingRecord,
  type StudentMyItemsPageData,
} from '@/data-access/student/views';
import { PHOTO_POSITION_LABEL } from '@/data-access/views-lm-borrowing';
import { HandoverPhotoGallery } from '@/app/(student)/student/my-items/_components/HandoverPhotoGallery';

type TabKey = 'awaiting' | 'held' | 'returns' | 'history' | 'all';

function ItemSummaryBox({ record }: { record: StudentBorrowingRecord }) {
  return (
    <div className="mb-4 rounded-2xl bg-[#f4f5f1] px-4 py-3.5 text-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-base font-semibold text-ink">{record.item.name}</p>
        <span className="tabular font-semibold text-ink">{units(record.quantity)}</span>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-ink-2">
        {record.item.serialOrTag ? (
          <span className="font-mono text-ink-2">{record.item.serialOrTag}</span>
        ) : null}
        <span>{record.lab.name}</span>
      </div>
    </div>
  );
}

/**
 * Reusable contextual action buttons + confirmation dialogs for Accepting a handover
 * or Starting a return. Used on both the My Items list and the request detail page.
 */
export function StudentItemActionButtons({ record }: { record: StudentBorrowingRecord }) {
  const router = useRouter();
  const toast = useToast();
  const [acceptOpen, setAcceptOpen] = useState(false);
  const [returnOpen, setReturnOpen] = useState(false);

  const acceptCmd = useCommand(acceptStudentHandover);
  const returnCmd = useCommand(startStudentReturn);

  const canAccept = (record.units.HANDED_OVER ?? 0) > 0;
  const canReturn = (record.units.WITH_STUDENT ?? 0) > 0;

  if (!canAccept && !canReturn) return null;

  async function handleConfirmAccept() {
    const res = await acceptCmd.run(record.id, record.version);
    if (res.ok) {
      setAcceptOpen(false);
      router.refresh();
      toast(
        'Equipment accepted. You are now responsible for it until the Lab Manager accepts its return.',
      );
    }
  }

  async function handleConfirmReturn() {
    const res = await returnCmd.run(record.id, record.version);
    if (res.ok) {
      setReturnOpen(false);
      router.refresh();
      toast('Return started. Bring the equipment physically to your Lab Manager for inspection.');
    }
  }

  return (
    <>
      {canAccept ? (
        <>
          <Button
            variant="primary"
            icon={CheckCircle2}
            onClick={() => {
              acceptCmd.reset();
              setAcceptOpen(true);
            }}
          >
            Accept equipment
          </Button>
          <ConfirmDialog
            open={acceptOpen}
            onClose={() => {
              if (!acceptCmd.pending) {
                setAcceptOpen(false);
                acceptCmd.reset();
              }
            }}
            title="Accept equipment"
            confirmLabel="Accept equipment"
            pendingLabel="Accepting…"
            onConfirm={handleConfirmAccept}
            pending={acceptCmd.pending}
            error={acceptCmd.error}
          >
            <ItemSummaryBox record={record} />
            <p className="text-sm leading-relaxed text-ink">
              By accepting, you confirm that you have received the listed equipment. You will be
              responsible for it until the Lab Manager accepts its return.
            </p>
          </ConfirmDialog>
        </>
      ) : null}

      {canReturn ? (
        <>
          <Button
            variant="primary"
            icon={CornerDownLeft}
            onClick={() => {
              returnCmd.reset();
              setReturnOpen(true);
            }}
          >
            Return equipment
          </Button>
          <ConfirmDialog
            open={returnOpen}
            onClose={() => {
              if (!returnCmd.pending) {
                setReturnOpen(false);
                returnCmd.reset();
              }
            }}
            title="Return equipment"
            confirmLabel="Return equipment"
            pendingLabel="Starting return…"
            onConfirm={handleConfirmReturn}
            pending={returnCmd.pending}
            error={returnCmd.error}
          >
            <ItemSummaryBox record={record} />
            <p className="text-sm leading-relaxed text-ink">
              Return this equipment physically to your Lab Manager. You remain responsible until the
              Lab Manager inspects and accepts it.
            </p>
          </ConfirmDialog>
        </>
      ) : null}
    </>
  );
}

function AwaitingAcceptanceCard({
  record,
  onAcceptClick,
}: {
  record: StudentBorrowingRecord;
  onAcceptClick: (record: StudentBorrowingRecord) => void;
}) {
  return (
    <Card className="p-5 sm:p-6">
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
        <div className="min-w-[min(100%,320px)] flex-1">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-semibold tracking-[-0.02em] break-words text-ink">
                {record.item.name}
              </h3>
              <StatusBadge status="HANDED_OVER" />
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-ink-2">
              <span className="tabular font-semibold text-ink">{units(record.quantity)}</span>
              {record.item.serialOrTag ? (
                <span className="font-mono text-xs text-ink-2">Tag: {record.item.serialOrTag}</span>
              ) : null}
              <span className="inline-flex items-center gap-1">
                <MapPin aria-hidden="true" size={13} strokeWidth={1.75} className="text-ink-3" />
                {record.lab.name}
              </span>
              {record.handedOverAt ? (
                <span className="tabular inline-flex items-center gap-1">
                  <Calendar
                    aria-hidden="true"
                    size={13}
                    strokeWidth={1.75}
                    className="text-ink-3"
                  />
                  Handed over {formatDateTime(record.handedOverAt)} IST
                </span>
              ) : null}
            </div>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <LinkButton
            href={`/student/my-items/${record.id}`}
            variant="secondary"
            size="sm"
            icon={ArrowRight}
          >
            View full details
          </LinkButton>
          <Button
            variant="primary"
            size="sm"
            icon={CheckCircle2}
            onClick={() => onAcceptClick(record)}
          >
            Accept equipment
          </Button>
        </div>
      </div>

      <div className="mt-5 border-t border-line pt-5">
        <HandoverPhotoGallery
          handoverPhotos={record.handoverPhotos}
          legacyHandoverPhoto={record.legacyHandoverPhoto}
          handedOverAt={record.handedOverAt}
          showEmpty
        />
      </div>
    </Card>
  );
}

function CurrentlyHeldCard({
  record,
  onReturnClick,
}: {
  record: StudentBorrowingRecord;
  onReturnClick: (record: StudentBorrowingRecord) => void;
}) {
  const overdue = record.isOverdue;
  return (
    <Card className="p-5 sm:p-6">
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
        <div className="min-w-[min(100%,320px)] flex-1">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-semibold tracking-[-0.02em] break-words text-ink">
                {record.item.name}
              </h3>
              <StatusBadge status="WITH_STUDENT" />
              {overdue ? <Badge tone="danger">Overdue</Badge> : null}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-ink-2">
              <span className="tabular font-semibold text-ink">{units(record.quantity)}</span>
              {record.dueAt ? (
                <span className={overdue ? 'font-medium text-danger-fg' : 'text-ink-2'}>
                  Due {formatDate(record.dueAt)}
                </span>
              ) : null}
              {record.item.serialOrTag ? (
                <span className="font-mono text-xs text-ink-2">Tag: {record.item.serialOrTag}</span>
              ) : null}
              <span className="inline-flex items-center gap-1">
                <MapPin aria-hidden="true" size={13} strokeWidth={1.75} className="text-ink-3" />
                {record.lab.name}
              </span>
              {record.acceptedAt ? (
                <span className="tabular inline-flex items-center gap-1">
                  <Calendar
                    aria-hidden="true"
                    size={13}
                    strokeWidth={1.75}
                    className="text-ink-3"
                  />
                  Accepted {formatDateTime(record.acceptedAt)} IST
                </span>
              ) : null}
            </div>
            <p className="mt-2.5 text-sm leading-relaxed text-ink-3">
              You are responsible for this equipment until the Lab Manager inspects and accepts its
              return.
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <LinkButton
            href={`/student/my-items/${record.id}`}
            variant="secondary"
            size="sm"
            icon={ArrowRight}
          >
            View details
          </LinkButton>
          <Button
            variant="primary"
            size="sm"
            icon={CornerDownLeft}
            onClick={() => onReturnClick(record)}
          >
            Return equipment
          </Button>
        </div>
      </div>
    </Card>
  );
}

function ReturnInProgressCard({ record }: { record: StudentBorrowingRecord }) {
  return (
    <Card className="p-5 sm:p-6">
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
        <div className="min-w-[min(100%,320px)] flex-1">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-semibold tracking-[-0.02em] break-words text-ink">
                {record.item.name}
              </h3>
              <StatusBadge status="RETURNED" />
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-ink-2">
              <span className="tabular font-semibold text-ink">{units(record.quantity)}</span>
              {record.item.serialOrTag ? (
                <span className="font-mono text-xs text-ink-2">Tag: {record.item.serialOrTag}</span>
              ) : null}
              <span className="inline-flex items-center gap-1">
                <MapPin aria-hidden="true" size={13} strokeWidth={1.75} className="text-ink-3" />
                {record.lab.name}
              </span>
              {record.returnStartedAt ? (
                <span className="tabular inline-flex items-center gap-1">
                  <Clock aria-hidden="true" size={13} strokeWidth={1.75} className="text-ink-3" />
                  Return started {formatDateTime(record.returnStartedAt)} IST
                </span>
              ) : null}
            </div>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <LinkButton
            href={`/student/my-items/${record.id}`}
            variant="secondary"
            size="sm"
            icon={ArrowRight}
          >
            View details
          </LinkButton>
        </div>
      </div>

      <Banner tone="warning" title="Waiting for Lab Manager physical verification" className="mt-5">
        Hand the equipment physically to your Lab Manager at {record.lab.name}. You remain
        responsible for it until the Lab Manager inspects and accepts the return.
      </Banner>

      {record.problemRecorded && record.problemNote ? (
        <Banner tone="danger" title="Discrepancy recorded on return" className="mt-3">
          <p>{record.problemNote}</p>
        </Banner>
      ) : null}

      {record.returnPhoto ? (
        <div className="mt-5">
          <HandoverPhotoGallery
            handoverPhotos={{}}
            returnPhoto={record.returnPhoto}
            returnedAt={record.returnStartedAt}
            returnProblemRecorded={record.problemRecorded}
            compact
          />
        </div>
      ) : null}
    </Card>
  );
}

function HistoryRecordCard({ record }: { record: StudentBorrowingRecord }) {
  const progress = describeStudentRequestProgress(record);
  const fourPhotos = PHOTO_POSITIONS.flatMap((pos) => {
    const p = record.handoverPhotos[pos];
    return p ? [{ position: pos, photo: p }] : [];
  });
  const hasAnyPhotos =
    fourPhotos.length > 0 || Boolean(record.legacyHandoverPhoto) || Boolean(record.returnPhoto);
  const handedWhen = record.handedOverAt ? ` on ${formatDateTime(record.handedOverAt)} IST` : '';
  const returnedDate = record.returnedAcceptedAt ?? record.returnStartedAt;
  const returnedWhen = returnedDate ? ` on ${formatDateTime(returnedDate)} IST` : '';

  return (
    <Card className="p-5 sm:p-6">
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
        <div className="min-w-[min(100%,320px)] flex-1">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-semibold tracking-[-0.02em] break-words text-ink">
                {record.item.name}
              </h3>
              <Badge tone={progress.tone} icon={studentProgressIcon(record)}>
                {progress.label}
              </Badge>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-2">
              <span className="tabular font-semibold text-ink">{units(record.quantity)}</span>
              {record.item.serialOrTag ? (
                <span className="font-mono text-xs text-ink-2">Tag: {record.item.serialOrTag}</span>
              ) : null}
              <span>{record.lab.name}</span>
            </div>
          </div>
        </div>
        <div className="shrink-0">
          <Link
            href={`/student/my-items/${record.id}`}
            className="inline-flex h-[34px] cursor-pointer items-center gap-1.5 rounded-full border border-line-strong bg-surface px-3.5 text-[13px] font-semibold whitespace-nowrap text-ink transition-colors duration-150 hover:border-ink/40 hover:bg-brand-surface"
          >
            View timeline
            <ArrowRight aria-hidden="true" size={13} strokeWidth={1.75} />
          </Link>
        </div>
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
        <div className="min-w-0 rounded-2xl bg-[#f4f5f1] px-4 py-3">
          <dt className="font-medium text-ink-2">Requested</dt>
          <dd className="tabular mt-1 text-sm font-semibold text-ink">
            {formatDate(record.requestedAt)}
          </dd>
        </div>
        <div className="min-w-0 rounded-2xl bg-[#f4f5f1] px-4 py-3">
          <dt className="font-medium text-ink-2">Handed over</dt>
          <dd className="tabular mt-1 text-sm font-semibold text-ink">
            {record.handedOverAt ? formatDate(record.handedOverAt) : '—'}
          </dd>
        </div>
        <div className="min-w-0 rounded-2xl bg-[#f4f5f1] px-4 py-3">
          <dt className="font-medium text-ink-2">Accepted</dt>
          <dd className="tabular mt-1 text-sm font-semibold text-ink">
            {record.acceptedAt ? formatDate(record.acceptedAt) : '—'}
          </dd>
        </div>
        <div className="min-w-0 rounded-2xl bg-[#f4f5f1] px-4 py-3">
          <dt className="font-medium text-ink-2">Returned</dt>
          <dd className="tabular mt-1 text-sm font-semibold text-ink">
            {returnedDate ? formatDate(returnedDate) : '—'}
          </dd>
        </div>
      </dl>

      {record.status === 'REJECTED' && record.decisionNote ? (
        <div className="mt-3 rounded-2xl bg-danger-bg px-4 py-3 text-sm break-words text-ink">
          <span className="font-semibold text-danger-fg">Instructor note: </span>
          {record.decisionNote}
        </div>
      ) : null}

      {record.problemRecorded && record.problemNote ? (
        <Banner tone="danger" title="Discrepancy recorded on return" className="mt-3">
          <p>{record.problemNote}</p>
        </Banner>
      ) : null}

      {hasAnyPhotos ? (
        <div className="mt-5 border-t border-line pt-4">
          <p className="mb-3 text-sm font-semibold text-ink">Recorded photos</p>
          <div className="flex flex-wrap items-center gap-3">
            {fourPhotos.map(({ position, photo }) => (
              <div key={position} className="flex flex-col items-center gap-1">
                <PhotoThumb
                  url={photo.url}
                  label={`Handover — ${PHOTO_POSITION_LABEL[position]}`}
                  description={`${PHOTO_POSITION_LABEL[position]} photograph recorded at handover${handedWhen}.`}
                  small
                />
                <span className="text-xs text-ink-2">{PHOTO_POSITION_LABEL[position]}</span>
              </div>
            ))}
            {fourPhotos.length === 0 && record.legacyHandoverPhoto ? (
              <div className="flex flex-col items-center gap-1">
                <PhotoThumb
                  url={record.legacyHandoverPhoto.url}
                  label="Handover"
                  description={`Handover photograph recorded by the Lab Manager${handedWhen}.`}
                  small
                />
                <span className="text-xs text-ink-2">Handover</span>
              </div>
            ) : null}
            {record.returnPhoto ? (
              <div className="flex flex-col items-center gap-1">
                <PhotoThumb
                  url={record.returnPhoto.url}
                  label={record.problemRecorded ? 'Return discrepancy' : 'Return inspection'}
                  description={`Return photograph recorded by the Lab Manager${returnedWhen}.`}
                  small
                />
                <span className="text-xs text-ink-2">
                  {record.problemRecorded ? 'Return discrepancy' : 'Return'}
                </span>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </Card>
  );
}

export function MyItemsClient({ data }: { data: StudentMyItemsPageData }) {
  const router = useRouter();
  const toast = useToast();

  const defaultTab: TabKey =
    data.awaitingAcceptance.length > 0
      ? 'awaiting'
      : data.currentlyHeld.length > 0
        ? 'held'
        : data.returnsInProgress.length > 0
          ? 'returns'
          : data.borrowingHistory.length > 0
            ? 'history'
            : 'all';

  const [activeTab, setActiveTab] = useState<TabKey>(defaultTab);
  const [acceptTarget, setAcceptTarget] = useState<StudentBorrowingRecord | null>(null);
  const [returnTarget, setReturnTarget] = useState<StudentBorrowingRecord | null>(null);

  const acceptCmd = useCommand(acceptStudentHandover);
  const returnCmd = useCommand(startStudentReturn);

  const totalCount =
    data.awaitingAcceptance.length +
    data.currentlyHeld.length +
    data.returnsInProgress.length +
    data.borrowingHistory.length;

  const tabs: {
    key: TabKey;
    label: string;
    count: number;
    badgeTone?: 'warning' | 'info' | 'danger' | 'neutral';
  }[] = [
    {
      key: 'awaiting',
      label: 'Awaiting acceptance',
      count: data.awaitingAcceptance.length,
      badgeTone: data.awaitingAcceptance.length > 0 ? 'warning' : 'neutral',
    },
    {
      key: 'held',
      label: 'Currently held',
      count: data.currentlyHeld.length,
      badgeTone: data.currentlyHeld.length > 0 ? 'info' : 'neutral',
    },
    {
      key: 'returns',
      label: 'Returns in progress',
      count: data.returnsInProgress.length,
      badgeTone: data.returnsInProgress.some((r) => r.problemRecorded)
        ? 'danger'
        : data.returnsInProgress.length > 0
          ? 'warning'
          : 'neutral',
    },
    {
      key: 'history',
      label: 'Borrowing history',
      count: data.borrowingHistory.length,
      badgeTone: 'neutral',
    },
    {
      key: 'all',
      label: 'All',
      count: totalCount,
      badgeTone: 'neutral',
    },
  ];

  function openAcceptDialog(record: StudentBorrowingRecord) {
    acceptCmd.reset();
    setAcceptTarget(record);
  }

  function openReturnDialog(record: StudentBorrowingRecord) {
    returnCmd.reset();
    setReturnTarget(record);
  }

  async function confirmAccept() {
    if (!acceptTarget) return;
    const res = await acceptCmd.run(acceptTarget.id, acceptTarget.version);
    if (res.ok) {
      setAcceptTarget(null);
      router.refresh();
      toast(
        'Equipment accepted. You are now responsible for it until the Lab Manager accepts its return.',
      );
    }
  }

  async function confirmReturn() {
    if (!returnTarget) return;
    const res = await returnCmd.run(returnTarget.id, returnTarget.version);
    if (res.ok) {
      setReturnTarget(null);
      router.refresh();
      toast('Return started. Bring the equipment physically to your Lab Manager for inspection.');
    }
  }

  const showAwaiting =
    activeTab === 'awaiting' || (activeTab === 'all' && data.awaitingAcceptance.length > 0);
  const showHeld = activeTab === 'held' || (activeTab === 'all' && data.currentlyHeld.length > 0);
  const showReturns =
    activeTab === 'returns' || (activeTab === 'all' && data.returnsInProgress.length > 0);
  const showHistory =
    activeTab === 'history' || (activeTab === 'all' && data.borrowingHistory.length > 0);

  return (
    <div className="min-w-0">
      <div className="rounded-[24px] border border-line bg-surface p-5 shadow-card sm:p-6">
        <div className="flex justify-center border-b border-line pb-5">
          <div
            role="tablist"
            aria-label="My items sections"
            className="flex w-fit max-w-full flex-wrap justify-center gap-1 rounded-[24px] border border-line bg-neutral-bg p-1"
          >
            {tabs.map((tab) => {
              const selected = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  id={`tab-${tab.key}`}
                  aria-selected={selected}
                  aria-controls={`panel-${tab.key}`}
                  onClick={() => setActiveTab(tab.key)}
                  className={cn(
                    'inline-flex h-9 cursor-pointer items-center gap-2 rounded-full pr-2 pl-4 text-sm font-medium whitespace-nowrap transition-colors duration-150',
                    selected
                      ? 'bg-[#3c3c39] font-semibold text-white'
                      : 'text-ink-2 hover:bg-black/[0.05] hover:text-ink',
                  )}
                >
                  <span>{tab.label}</span>
                  <span
                    className={cn(
                      'tabular inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-full px-1.5 text-xs font-semibold',
                      tab.badgeTone === 'warning'
                        ? 'bg-apricot text-ink'
                        : tab.badgeTone === 'info'
                          ? 'bg-sky-soft text-ink'
                          : tab.badgeTone === 'danger'
                            ? 'bg-coral text-ink'
                            : 'bg-surface text-ink',
                    )}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div
          id={`panel-${activeTab}`}
          role="tabpanel"
          aria-labelledby={`tab-${activeTab}`}
          className="min-w-0 space-y-9 pt-6"
        >
          {activeTab === 'all' && totalCount === 0 ? (
            <EmptyState
              title="You have no borrowed equipment yet"
              className="border-0 bg-transparent py-10"
              action={
                <LinkButton href="/student/stock" variant="primary">
                  Browse available stock
                </LinkButton>
              }
            >
              Once your Instructor approves a borrowing request and your Lab Manager hands over the
              equipment, it will appear here for acceptance and tracking.
            </EmptyState>
          ) : null}

          {showAwaiting ? (
            <section aria-labelledby="section-awaiting" className="min-w-0">
              <div className="mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
                <div className="min-w-0">
                  <h2
                    id="section-awaiting"
                    className="text-xl font-semibold tracking-[-0.025em] text-ink"
                  >
                    Awaiting acceptance
                  </h2>
                  <p className="mt-0.5 text-sm text-ink-2">
                    Review the four handover photographs before confirming that you have received
                    the equipment.
                  </p>
                </div>
                <span className="tabular rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-ink-2">
                  {data.awaitingAcceptance.length}{' '}
                  {data.awaitingAcceptance.length === 1 ? 'item' : 'items'}
                </span>
              </div>
              {data.awaitingAcceptance.length > 0 ? (
                <div className="space-y-4">
                  {data.awaitingAcceptance.map((record) => (
                    <AwaitingAcceptanceCard
                      key={record.id}
                      record={record}
                      onAcceptClick={openAcceptDialog}
                    />
                  ))}
                </div>
              ) : (
                <EmptyState
                  title="No items awaiting your acceptance"
                  className="border-0 bg-transparent py-8"
                  action={
                    data.currentlyHeld.length > 0 ? (
                      <Button variant="secondary" onClick={() => setActiveTab('held')}>
                        View currently held ({data.currentlyHeld.length})
                      </Button>
                    ) : undefined
                  }
                >
                  When your Lab Manager hands over approved equipment, the handover photos will
                  appear here for you to review and accept.
                </EmptyState>
              )}
            </section>
          ) : null}

          {showHeld ? (
            <section aria-labelledby="section-held" className="min-w-0">
              <div className="mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
                <div className="min-w-0">
                  <h2
                    id="section-held"
                    className="text-xl font-semibold tracking-[-0.025em] text-ink"
                  >
                    Currently held
                  </h2>
                  <p className="mt-0.5 text-sm text-ink-2">
                    Equipment currently in your care. Start a return when you are ready to bring it
                    back to your Lab Manager.
                  </p>
                </div>
                <span className="tabular rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-ink-2">
                  {data.currentlyHeld.length} {data.currentlyHeld.length === 1 ? 'item' : 'items'}
                </span>
              </div>
              {data.currentlyHeld.length > 0 ? (
                <div className="space-y-4">
                  {data.currentlyHeld.map((record) => (
                    <CurrentlyHeldCard
                      key={record.id}
                      record={record}
                      onReturnClick={openReturnDialog}
                    />
                  ))}
                </div>
              ) : (
                <EmptyState
                  title="No equipment currently held"
                  className="border-0 bg-transparent py-8"
                  action={
                    <LinkButton href="/student/stock" variant="secondary">
                      Browse available stock
                    </LinkButton>
                  }
                >
                  Equipment you accept from your Lab Manager will be listed here until you return
                  it.
                </EmptyState>
              )}
            </section>
          ) : null}

          {showReturns ? (
            <section aria-labelledby="section-returns" className="min-w-0">
              <div className="mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
                <div className="min-w-0">
                  <h2
                    id="section-returns"
                    className="text-xl font-semibold tracking-[-0.025em] text-ink"
                  >
                    Returns in progress
                  </h2>
                  <p className="mt-0.5 text-sm text-ink-2">
                    Equipment waiting for physical inspection and acceptance by your Lab Manager.
                  </p>
                </div>
                <span className="tabular rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-ink-2">
                  {data.returnsInProgress.length}{' '}
                  {data.returnsInProgress.length === 1 ? 'item' : 'items'}
                </span>
              </div>
              {data.returnsInProgress.length > 0 ? (
                <div className="space-y-4">
                  {data.returnsInProgress.map((record) => (
                    <ReturnInProgressCard key={record.id} record={record} />
                  ))}
                </div>
              ) : (
                <EmptyState title="No returns in progress" className="border-0 bg-transparent py-8">
                  When you start a return for an item you hold, it will appear here until your Lab
                  Manager completes physical inspection.
                </EmptyState>
              )}
            </section>
          ) : null}

          {showHistory ? (
            <section aria-labelledby="section-history" className="min-w-0">
              <div className="mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
                <div className="min-w-0">
                  <h2
                    id="section-history"
                    className="text-xl font-semibold tracking-[-0.025em] text-ink"
                  >
                    Borrowing history
                  </h2>
                  <p className="mt-0.5 text-sm text-ink-2">
                    Completed returns and past request decisions. These historical records are
                    read-only.
                  </p>
                </div>
                <span className="tabular rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-ink-2">
                  {data.borrowingHistory.length}{' '}
                  {data.borrowingHistory.length === 1 ? 'record' : 'records'}
                </span>
              </div>
              {data.borrowingHistory.length > 0 ? (
                <div className="space-y-4">
                  {data.borrowingHistory.map((record) => (
                    <HistoryRecordCard key={record.id} record={record} />
                  ))}
                </div>
              ) : (
                <EmptyState
                  title="No borrowing history yet"
                  className="border-0 bg-transparent py-8"
                >
                  Completed returns, cancelled requests, and past decisions will remain here as a
                  read-only record.
                </EmptyState>
              )}
            </section>
          ) : null}
        </div>
      </div>

      {/* Confirm Accept Equipment Dialog */}
      <ConfirmDialog
        open={Boolean(acceptTarget)}
        onClose={() => {
          if (!acceptCmd.pending) {
            setAcceptTarget(null);
            acceptCmd.reset();
          }
        }}
        title="Accept equipment"
        confirmLabel="Accept equipment"
        pendingLabel="Accepting…"
        onConfirm={confirmAccept}
        pending={acceptCmd.pending}
        error={acceptCmd.error}
      >
        {acceptTarget ? <ItemSummaryBox record={acceptTarget} /> : null}
        <p className="text-sm leading-relaxed text-ink">
          By accepting, you confirm that you have received the listed equipment. You will be
          responsible for it until the Lab Manager accepts its return.
        </p>
      </ConfirmDialog>

      {/* Confirm Return Equipment Dialog */}
      <ConfirmDialog
        open={Boolean(returnTarget)}
        onClose={() => {
          if (!returnCmd.pending) {
            setReturnTarget(null);
            returnCmd.reset();
          }
        }}
        title="Return equipment"
        confirmLabel="Return equipment"
        pendingLabel="Starting return…"
        onConfirm={confirmReturn}
        pending={returnCmd.pending}
        error={returnCmd.error}
      >
        {returnTarget ? <ItemSummaryBox record={returnTarget} /> : null}
        <p className="text-sm leading-relaxed text-ink">
          Return this equipment physically to your Lab Manager. You remain responsible until the Lab
          Manager inspects and accepts it.
        </p>
      </ConfirmDialog>
    </div>
  );
}
