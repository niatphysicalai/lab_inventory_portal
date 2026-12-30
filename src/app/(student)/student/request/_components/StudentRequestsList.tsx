'use client';

import { ArrowRight, ClipboardList, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { formatCount, formatDate } from '@/client/format';
import { useCommand } from '@/client/use-command';
import { cancelStudentRequest } from '@/data-access/client-borrowing-is';
import {
  describeStudentRequestProgress,
  type StudentBorrowingRecord,
} from '@/data-access/student/views';
import { studentProgressIcon } from '@/components/domain/StatusBadge';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { Sub, Table, Td, Th, Tr } from '@/components/ui/Table';
import { useToast } from '@/components/ui/Toast';

interface StudentRequestsListProps {
  requests: StudentBorrowingRecord[];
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
      <h2 id="my-requests-list-heading" className="sr-only">
        Your requests
      </h2>

      {requests.length === 0 ? (
        <EmptyState icon={ClipboardList} title="No equipment requests yet">
          Requests you submit will appear here. While a request is waiting for Instructor approval,
          you can cancel it anytime.
        </EmptyState>
      ) : (
        <Table
          caption="Your equipment borrowing requests"
          className="max-xl:[&_table]:block max-xl:[&_tbody]:block"
        >
          <thead className="max-xl:sr-only">
            <tr>
              <Th className="min-w-[150px]">Equipment</Th>
              <Th align="right" className="w-[64px]">
                Qty
              </Th>
              <Th className="w-[112px]">Requested</Th>
              <Th className="min-w-[160px]">Reason</Th>
              <Th className="min-w-[210px]">Status</Th>
              <Th align="right" className="w-[150px]">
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
                <Tr
                  key={r.id}
                  className="max-xl:grid max-xl:grid-cols-[minmax(0,1fr)_auto] max-xl:items-start max-xl:gap-x-4 max-xl:gap-y-2.5 max-xl:border-b max-xl:border-line max-xl:p-5 max-xl:last:border-b-0"
                >
                  <Td className="py-4! align-top max-xl:block max-xl:h-auto! max-xl:border-b-0! max-xl:p-0! max-xl:text-base">
                    <span className="font-semibold text-ink">{r.item.name}</span>
                    {r.item.serialOrTag ? <Sub mono>{r.item.serialOrTag}</Sub> : null}
                  </Td>

                  <Td
                    align="right"
                    className="tabular py-4! align-top text-base font-semibold max-xl:block max-xl:h-auto! max-xl:border-b-0! max-xl:p-0! max-xl:before:mr-1.5 max-xl:before:text-xs max-xl:before:font-medium max-xl:before:text-ink-3 max-xl:before:content-['Qty']"
                  >
                    {formatCount(r.quantity)}
                  </Td>

                  <Td className="tabular py-4! align-top whitespace-nowrap text-ink-2 max-xl:block max-xl:h-auto! max-xl:border-b-0! max-xl:p-0! max-xl:col-span-2 max-xl:before:mr-1.5 max-xl:before:text-xs max-xl:before:font-medium max-xl:before:text-ink-3 max-xl:before:content-['Requested']">
                    {formatDate(r.requestedAt)}
                  </Td>

                  <Td className="py-4! align-top max-xl:block max-xl:h-auto! max-xl:border-b-0! max-xl:p-0! max-xl:col-span-2">
                    <p className="max-w-[320px] max-xl:max-w-none break-words text-sm text-ink-2">
                      {r.reason}
                    </p>
                  </Td>

                  <Td className="py-4! align-top max-xl:block max-xl:h-auto! max-xl:border-b-0! max-xl:p-0! max-sm:col-span-2">
                    <div className="flex min-w-0 flex-col items-start gap-1.5">
                      <Badge tone={progress.tone} icon={studentProgressIcon(r)}>
                        {progress.label}
                      </Badge>

                      {r.status === 'REJECTED' && r.decisionNote ? (
                        <div className="w-full rounded-xl bg-danger-bg px-3 py-2 text-xs leading-relaxed break-words text-ink">
                          <span className="font-semibold">Instructor note:</span> {r.decisionNote}
                        </div>
                      ) : (
                        <p className="text-xs leading-relaxed text-ink-2">{progress.nextStep}</p>
                      )}
                    </div>
                  </Td>

                  <Td
                    align="right"
                    className="py-4! align-top max-xl:block max-xl:h-auto! max-xl:border-b-0! max-xl:p-0! max-xl:self-end max-sm:col-span-2 max-sm:text-left!"
                  >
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
                        className="inline-flex h-[34px] cursor-pointer items-center gap-1 rounded-full border border-line-strong bg-surface px-3.5 text-[13px] font-semibold whitespace-nowrap text-ink transition-colors duration-150 hover:border-ink/40 hover:bg-sky-soft"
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
          <p className="text-sm leading-relaxed text-ink-2">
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
