import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  Camera,
  ClipboardCheck,
  ClipboardList,
  FilePlus2,
  Package,
  PackageSearch,
  RotateCcw,
} from 'lucide-react';
import { PHOTO_POSITIONS, type PhotoPosition } from '@/contracts';
import { getStudentHome } from '@/data-access/student/queries';
import {
  describeStudentRequestProgress,
  type StudentBorrowingRecord,
} from '@/data-access/student/views';
import { formatDate, plural, units } from '@/client/format';
import { Badge, type Tone } from '@/components/ui/Badge';
import { Banner } from '@/components/ui/Banner';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { PhotoThumb } from '@/components/domain/PhotoThumb';
import { StatusBadge } from '@/components/domain/StatusBadge';

export const metadata: Metadata = { title: 'Home' };

const PHOTO_POSITION_LABEL: Record<PhotoPosition, string> = {
  FRONT: 'Front',
  BACK: 'Back',
  LEFT: 'Left side',
  RIGHT: 'Right side',
};

function getHandoverPhotos(record: StudentBorrowingRecord) {
  const ordered = PHOTO_POSITIONS.flatMap((pos) => {
    const p = record.handoverPhotos[pos];
    return p ? [{ url: p.url, label: PHOTO_POSITION_LABEL[pos] }] : [];
  });
  if (ordered.length > 0) return ordered;
  if (record.legacyHandoverPhoto) {
    return [{ url: record.legacyHandoverPhoto.url, label: 'Handover' }];
  }
  return [];
}

function progressMarker(record: StudentBorrowingRecord, tone: Tone): string {
  if ((record.units.HANDED_OVER ?? 0) > 0) return '→';
  if ((record.units.RETURNED ?? 0) > 0) return record.problemRecorded ? '▲' : '←';
  if (tone === 'reserved') return '◆';
  if (tone === 'danger') return '▲';
  return '●';
}

export default async function StudentHomePage() {
  const {
    student,
    lab,
    labActive,
    activeRequests,
    awaitingAcceptance,
    currentlyHeld,
    returnsInProgress,
  } = await getStudentHome();

  const handoverItems = awaitingAcceptance.filter((r) => (r.units.HANDED_OVER ?? 0) > 0);

  const headerDescription = lab
    ? labActive
      ? `${student.name} · ${lab.name}`
      : `${student.name} · ${lab.name} (${lab.lifecycle === 'CLOSING' ? 'Closing' : 'Inactive'})`
    : `${student.name} · No campus lab assigned yet`;

  return (
    <div className="min-w-0 space-y-5">
      <PageHeader
        title="Home"
        description={headerDescription}
        actions={
          <>
            <LinkButton href="/student/stock" variant="primary" icon={PackageSearch}>
              Browse equipment
            </LinkButton>
            {labActive ? (
              <LinkButton href="/student/request" variant="secondary" icon={FilePlus2}>
                Request equipment
              </LinkButton>
            ) : null}
          </>
        }
      />

      {!lab ? (
        <Banner tone="info" title="No campus lab is linked to your college yet">
          Your college does not have an active campus lab in the portal yet, so new equipment
          requests are not available right now. You can still view any existing borrowed equipment
          and borrowing history below or in My items.
        </Banner>
      ) : !labActive ? (
        <Banner
          tone="info"
          title={
            lab.lifecycle === 'CLOSING'
              ? `${lab.name} is closing`
              : `${lab.name} is currently inactive`
          }
        >
          {lab.lifecycle === 'CLOSING'
            ? 'New equipment requests are paused while this campus lab closes. You can still accept pending handovers, manage equipment in your care, and view your borrowing history.'
            : 'New equipment requests are not available while this campus lab is inactive. You can still view any existing borrowed equipment and borrowing history.'}
        </Banner>
      ) : null}

      {handoverItems.length > 0 ? (
        <section aria-labelledby="awaiting-acceptance-heading" className="min-w-0">
          <Card className="border-warning-line bg-warning-bg/35 p-5">
            <div className="mb-3.5 flex min-w-0 flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <ClipboardCheck
                    aria-hidden="true"
                    size={18}
                    strokeWidth={1.75}
                    className="shrink-0 text-warning-fg"
                  />
                  <h2
                    id="awaiting-acceptance-heading"
                    className="text-base font-semibold tracking-[-0.01em] text-ink"
                  >
                    Awaiting your acceptance
                  </h2>
                  <Badge tone="warning" marker="→" className="tabular">
                    {plural(handoverItems.length, 'item')}
                  </Badge>
                </div>
                <p className="mt-1 text-sm text-ink-2">
                  Your Lab Manager has handed over this equipment. Responsibility remains with the
                  Lab Manager until you inspect the condition and accept.
                </p>
              </div>
            </div>

            <ul className="divide-y divide-warning-line/70 rounded-md border border-warning-line/80 bg-surface">
              {handoverItems.map((r) => {
                const qty = r.units.HANDED_OVER ?? r.quantity;
                const photos = getHandoverPhotos(r);
                const firstPhoto = photos[0];
                return (
                  <li
                    key={r.id}
                    className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-3 px-4 py-3.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className="font-medium text-ink">{r.item.name}</span>
                        {r.item.serialOrTag ? (
                          <span className="font-mono text-xs text-ink-3">{r.item.serialOrTag}</span>
                        ) : null}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-2">
                        <span className="tabular font-medium text-ink">{units(qty)}</span>
                        {r.handedOverAt ? (
                          <span className="tabular">Handed over {formatDate(r.handedOverAt)}</span>
                        ) : null}
                        {photos.length > 0 ? (
                          <span className="inline-flex items-center gap-1 tabular text-ink-2">
                            <Camera
                              aria-hidden="true"
                              size={13}
                              strokeWidth={1.75}
                              className="shrink-0 text-ink-3"
                            />
                            {plural(photos.length, 'handover photo')}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-3">
                      {firstPhoto ? (
                        <PhotoThumb
                          url={firstPhoto.url}
                          label={firstPhoto.label}
                          description={`${r.item.name} — handover photo${
                            r.handedOverAt ? ` taken ${formatDate(r.handedOverAt)}` : ''
                          }`}
                          small
                        />
                      ) : null}
                      <LinkButton
                        href={`/student/my-items/${r.id}`}
                        variant="primary"
                        size="sm"
                        icon={ClipboardCheck}
                      >
                        Review and accept
                      </LinkButton>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>
        </section>
      ) : null}

      <div className="grid min-w-0 grid-cols-1 items-start gap-5 lg:grid-cols-2">
        <section aria-labelledby="my-requests-heading" className="min-w-0">
          <div className="mb-2.5 flex min-w-0 flex-wrap items-end justify-between gap-2">
            <div className="min-w-0">
              <h2
                id="my-requests-heading"
                className="text-base font-semibold tracking-[-0.01em] text-ink"
              >
                My requests
              </h2>
              <p className="mt-0.5 text-sm text-ink-2">Active and recent borrowing requests</p>
            </div>
            <Link
              href="/student/request"
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 text-sm font-medium text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
            >
              View all requests
              <ArrowRight aria-hidden="true" size={14} strokeWidth={1.75} />
            </Link>
          </div>

          {activeRequests.length === 0 ? (
            <EmptyState
              icon={ClipboardList}
              title="No equipment requests yet"
              action={
                labActive ? (
                  <LinkButton
                    href="/student/stock"
                    variant="primary"
                    size="sm"
                    icon={PackageSearch}
                  >
                    Browse equipment
                  </LinkButton>
                ) : undefined
              }
            >
              {labActive
                ? 'Browse equipment available in your campus lab and submit a request when you need items for your work.'
                : 'You do not have any active or recent equipment requests.'}
            </EmptyState>
          ) : (
            <Card className="overflow-hidden">
              <ul className="divide-y divide-line">
                {activeRequests.map((r) => {
                  const progress = describeStudentRequestProgress(r);
                  const isHandedOver = (r.units.HANDED_OVER ?? 0) > 0;
                  const hasItemDetail =
                    isHandedOver ||
                    (r.units.WITH_STUDENT ?? 0) > 0 ||
                    (r.units.RETURNED ?? 0) > 0 ||
                    r.status === 'APPROVED';
                  const href = hasItemDetail ? `/student/my-items/${r.id}` : '/student/request';

                  return (
                    <li key={r.id} className="min-w-0 px-4 py-3.5">
                      <div className="flex min-w-0 flex-wrap items-start justify-between gap-x-3 gap-y-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                            <span className="font-medium text-ink">{r.item.name}</span>
                            {r.item.serialOrTag ? (
                              <span className="font-mono text-xs text-ink-3">
                                {r.item.serialOrTag}
                              </span>
                            ) : null}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-3">
                            <span className="tabular font-medium text-ink-2">
                              {units(r.quantity)}
                            </span>
                            <span className="tabular">Requested {formatDate(r.requestedAt)}</span>
                          </div>
                        </div>

                        <Badge tone={progress.tone} marker={progressMarker(r, progress.tone)}>
                          {progress.label}
                        </Badge>
                      </div>

                      {r.status === 'REJECTED' && r.decisionNote ? (
                        <p className="mt-2 rounded-md border border-danger-line bg-danger-bg px-2.5 py-1.5 text-xs text-danger-fg">
                          Instructor note: {r.decisionNote}
                        </p>
                      ) : null}

                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                        <p className="min-w-0 flex-1 text-xs text-ink-2">
                          {r.status === 'REJECTED' && r.decisionNote
                            ? 'This request was not approved.'
                            : progress.nextStep}
                        </p>
                        <Link
                          href={href}
                          className="inline-flex shrink-0 cursor-pointer items-center gap-1 text-xs font-medium text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
                        >
                          {isHandedOver ? 'Review and accept' : 'View details'}
                          <ArrowRight aria-hidden="true" size={13} strokeWidth={1.75} />
                        </Link>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}
        </section>

        <div className="flex min-w-0 flex-col gap-5">
          <section aria-labelledby="current-equipment-heading" className="min-w-0">
            <div className="mb-2.5 flex min-w-0 flex-wrap items-end justify-between gap-2">
              <div className="min-w-0">
                <h2
                  id="current-equipment-heading"
                  className="text-base font-semibold tracking-[-0.01em] text-ink"
                >
                  My current equipment
                </h2>
                <p className="mt-0.5 text-sm text-ink-2">Equipment currently in your care</p>
              </div>
              <Link
                href="/student/my-items"
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 text-sm font-medium text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
              >
                Manage in My items
                <ArrowRight aria-hidden="true" size={14} strokeWidth={1.75} />
              </Link>
            </div>

            {currentlyHeld.length === 0 ? (
              <EmptyState icon={Package} title="No equipment in your care right now">
                Equipment appears here after you accept a handover from your Lab Manager.
              </EmptyState>
            ) : (
              <Card className="overflow-hidden">
                <ul className="divide-y divide-line">
                  {currentlyHeld.map((r) => {
                    const heldQty = r.units.WITH_STUDENT ?? r.quantity;
                    return (
                      <li
                        key={r.id}
                        className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                            <span className="font-medium text-ink">{r.item.name}</span>
                            {r.item.serialOrTag ? (
                              <span className="font-mono text-xs text-ink-3">
                                {r.item.serialOrTag}
                              </span>
                            ) : null}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-3">
                            <span className="tabular font-medium text-ink-2">{units(heldQty)}</span>
                            {r.acceptedAt ? (
                              <span className="tabular">Accepted {formatDate(r.acceptedAt)}</span>
                            ) : null}
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center gap-3">
                          <StatusBadge status="WITH_STUDENT" />
                          <Link
                            href={`/student/my-items/${r.id}`}
                            className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
                          >
                            View details
                            <ArrowRight aria-hidden="true" size={13} strokeWidth={1.75} />
                          </Link>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            )}
          </section>

          {returnsInProgress.length > 0 ? (
            <section aria-labelledby="returns-in-progress-heading" className="min-w-0">
              <Card className="p-4">
                <div className="mb-3 flex min-w-0 flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <RotateCcw
                        aria-hidden="true"
                        size={16}
                        strokeWidth={1.75}
                        className="shrink-0 text-warning-fg"
                      />
                      <h2
                        id="returns-in-progress-heading"
                        className="text-base font-semibold tracking-[-0.01em] text-ink"
                      >
                        Returns in progress
                      </h2>
                      <Badge tone="warning" marker="←" className="tabular">
                        {plural(returnsInProgress.length, 'item')}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-ink-2">
                      Responsibility remains with you until the Lab Manager inspects and accepts the
                      returned equipment.
                    </p>
                  </div>
                </div>

                <ul className="divide-y divide-line rounded-md border border-line bg-surface">
                  {returnsInProgress.map((r) => {
                    const returnedQty = r.units.RETURNED ?? r.quantity;
                    return (
                      <li key={r.id} className="min-w-0 px-3.5 py-3">
                        <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                              <span className="font-medium text-ink">{r.item.name}</span>
                              {r.item.serialOrTag ? (
                                <span className="font-mono text-xs text-ink-3">
                                  {r.item.serialOrTag}
                                </span>
                              ) : null}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-3">
                              <span className="tabular font-medium text-ink-2">
                                {units(returnedQty)}
                              </span>
                              {r.returnStartedAt ? (
                                <span className="tabular">
                                  Return started {formatDate(r.returnStartedAt)}
                                </span>
                              ) : null}
                            </div>
                          </div>

                          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
                            <StatusBadge status="RETURNED" />
                            {r.problemRecorded ? (
                              <Badge tone="danger" marker="▲">
                                Discrepancy recorded
                              </Badge>
                            ) : null}
                            <Link
                              href={`/student/my-items/${r.id}`}
                              className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
                            >
                              View details
                              <ArrowRight aria-hidden="true" size={13} strokeWidth={1.75} />
                            </Link>
                          </div>
                        </div>
                        {r.problemRecorded && r.problemNote ? (
                          <p className="mt-2 rounded-md border border-danger-line bg-danger-bg px-2.5 py-1.5 text-xs text-danger-fg">
                            Lab Manager note: {r.problemNote}
                          </p>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </Card>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
