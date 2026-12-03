'use client';

import { ArrowRight, ClipboardList, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { formatCount, formatDate, plural } from '@/client/format';
import { useCommand } from '@/client/use-command';
import { cancelStudentRequest } from '@/data-access/client-borrowing-is';
import {
  describeStudentRequestProgress,
  type StudentBorrowingRecord,
} from '@/data-access/student/views';
import { Badge, type Tone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { Sub, Table, Td, Th, Tr } from '@/components/ui/Table';
import { useToast } from '@/components/ui/Toast';

interface StudentRequestsListProps {
  requests: StudentBorrowingRecord[];
}

function progressMarker(record: StudentBorrowingRecord, tone: Tone): string {
  if ((record.units.HANDED_OVER ?? 0) > 0) return '→';
  if ((record.units.RETURNED ?? 0) > 0) return record.problemRecorded ? '▲' : '←';
  if (tone === 'reserved') return '◆';
  if (tone === 'danger') return '▲';
  return '●';
}

function hasMyItemsLink(record: StudentBorrowingRecord): boolean {
  return (
    record.status === 'HANDED_OVER' ||
    record.status === 'CLOSED' ||
    (record.units.HANDED_OVER ?? 0) > 0 ||
    (record.units.WITH_STUDENT ?? 0) > 0 ||
    (record.units.RETURNED ?? 0) > 0
  );
}

export function StudentRequestsList({ requests }: StudentRequestsListProps) {
  const router = useRouter();
  const toast = useToast();
  const cancelCmd = useCommand(cancelStudentRequest);
  const [cancelling, setCancelling] = useState<StudentBorrowingRecord | null>(null);

  function openCancelDialog(record: StudentBorrowingRecord) {
    cancelCmd.reset();
    setCancelling(record);
  }

  function closeCancelDialog() {
    if (cancelCmd.pending) return;
    setCancelling(null);
    cancelCmd.reset();
  }

  async function handleConfirmCancel() {
    if (!cancelling) return;
    const target = cancelling;
    const result = await cancelCmd.run(target.id, target.version);
    if (result.ok) {
      setCancelling(null);
      cancelCmd.reset();
      toast(`Cancelled request for ${target.item.name}.`);
      router.refresh();
    }
  }

  return (
    <section aria-labelledby="my-requests-list-heading" className="min-w-0">
      <div className="mb-2.5 flex min-w-0 flex-wrap items-end justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2
              id="my-requests-list-heading"
              className="text-base font-semibold tracking-[-0.01em] text-ink"
            >
              Your requests
            </h2>
            {requests.length > 0 ? (
              <Badge tone="neutral" className="tabular">
                {plural(requests.length, 'request')}
              </Badge>
            ) : null}
          </div>
          <p className="mt-0.5 text-sm text-ink-2">
            Track approval status, Instructor feedback, and handover progress for your borrowing
            requests.
          </p>
        </div>
      </div>

      {requests.length === 0 ? (
        <EmptyState icon={ClipboardList} title="No equipment requests yet">
          Requests you submit will appear here. While a request is waiting for Instructor approval,
          you can cancel it anytime.
        </EmptyState>
      ) : (
        <Table caption="Your equipment borrowing requests">
          <thead>
            <tr>
              <Th className="min-w-[180px]">Equipment</Th>
              <Th align="right" className="w-[76px]">
                Qty
              </Th>
              <Th className="w-[120px]">Requested</Th>
              <Th className="min-w-[200px]">Reason</Th>
              <Th className="min-w-[240px]">Status</Th>
              <Th align="right" className="w-[160px]">
                Action
              </Th>
            </tr>
          </thead>
          <tbody>
            {requests.map((r) => {
              const progress = describeStudentRequestProgress(r);
              const canCancel = r.status === 'WAITING';
              const showItemLink = hasMyItemsLink(r);
              const awaitingAcceptance = (r.units.HANDED_OVER ?? 0) > 0;

              return (
                <Tr key={r.id}>
                  <Td className="align-top py-3">
                    <span className="font-medium text-ink">{r.item.name}</span>
                    {r.item.serialOrTag ? <Sub mono>{r.item.serialOrTag}</Sub> : null}
                  </Td>

                  <Td align="right" className="tabular align-top py-3 font-medium">
                    {formatCount(r.quantity)}
                  </Td>

                  <Td className="tabular align-top py-3 whitespace-nowrap text-ink-2">
                    {formatDate(r.requestedAt)}
                  </Td>

                  <Td className="align-top py-3">
                    <p className="max-w-[320px] break-words text-sm text-ink-2">{r.reason}</p>
                  </Td>

                  <Td className="align-top py-3">
                    <div className="flex min-w-0 flex-col items-start gap-1.5">
                      <Badge tone={progress.tone} marker={progressMarker(r, progress.tone)}>
                        {progress.label}
                      </Badge>

                      {r.status === 'REJECTED' && r.decisionNote ? (
                        <div className="w-full rounded-md border border-danger-line bg-danger-bg px-2.5 py-1.5 text-xs text-danger-fg">
                          <span className="font-semibold">Instructor note:</span> {r.decisionNote}
                        </div>
                      ) : (
                        <p className="text-xs leading-relaxed text-ink-3">{progress.nextStep}</p>
                      )}
                    </div>
                  </Td>

                  <Td align="right" className="align-top py-3">
                    {canCancel ? (
                      <Button
                        variant="danger-text"
                        size="sm"
                        icon={XCircle}
                        onClick={() => openCancelDialog(r)}
                      >
                        Cancel request
                      </Button>
                    ) : showItemLink ? (
                      <Link
                        href={`/student/my-items/${r.id}`}
                        className="inline-flex cursor-pointer items-center gap-1 text-sm font-medium whitespace-nowrap text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
                      >
                        {awaitingAcceptance ? 'Review and accept' : 'View in My items'}
                        <ArrowRight aria-hidden="true" size={14} strokeWidth={1.75} />
                      </Link>
                    ) : (
                      <span className="text-xs text-ink-3" aria-label="No action available">
                        —
                      </span>
                    )}
                  </Td>
                </Tr>
              );
            })}
          </tbody>
        </Table>
      )}

      <ConfirmDialog
        open={cancelling !== null}
        onClose={closeCancelDialog}
        title="Cancel borrowing request"
        confirmLabel="Yes, cancel request"
        pendingLabel="Cancelling…"
        onConfirm={handleConfirmCancel}
        pending={cancelCmd.pending}
        error={cancelCmd.error}
        danger
        confirmDisabled={cancelCmd.error?.code === 'ITEM_CHANGED'}
      >
        {cancelling ? (
          <p className="text-sm text-ink-2">
            Cancel your request for{' '}
            <span className="tabular font-medium text-ink">
              {formatCount(cancelling.quantity)} × {cancelling.item.name}
            </span>
            ? If your Instructor already approved it, cancellation will be refused.
          </p>
        ) : null}
      </ConfirmDialog>
    </section>
  );
}
