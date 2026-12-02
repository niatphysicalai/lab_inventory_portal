import { Send } from 'lucide-react';
import type { Metadata } from 'next';
import { getDataSource } from '@/data-access/server';
import { formatCount, formatDate } from '@/client/format';
import { first, type RawSearchParams } from '@/client/search-params';
import { SendWizard } from '@/app/(cm)/cm/send/SendWizard';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { Table, Td, Th, Tr } from '@/components/ui/Table';
import { Tabs } from '@/components/ui/Tabs';

export const metadata: Metadata = { title: 'Send to lab' };

/** S-06 Send to lab (FR-08) and the shipments still waiting for acceptance (§10: unaccepted shipments stay open). */
export default async function SendPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const sp = await searchParams;
  const tab = first(sp.tab) === 'open' ? 'open' : 'new';
  const data = getDataSource();
  const header = (
    <>
      <PageHeader
        title="Send to lab"
        description="Ship items from the central store. You stay responsible until the Lab Associate accepts them."
      />
      <Tabs
        current={tab}
        tabs={[
          { key: 'new', label: 'New shipment', href: '/cm/send' },
          { key: 'open', label: 'Open shipments', href: '/cm/send?tab=open' },
        ]}
      />
    </>
  );

  if (tab === 'open') {
    const shipments = (
      await data.listShipments({ kind: 'CENTRAL_TO_LAB', page: 1, pageSize: 100 })
    ).data.filter((s) => s.state !== 'COMPLETED');
    return (
      <>
        {header}
        {shipments.length ? (
          <>
            <Table caption="Shipments waiting for acceptance">
              <thead>
                <tr>
                  <Th>Sent on</Th>
                  <Th>To lab</Th>
                  <Th>Items</Th>
                  <Th align="right">Units</Th>
                  <Th align="right">Received so far</Th>
                </tr>
              </thead>
              <tbody>
                {shipments.map((s) => (
                  <Tr key={s.id}>
                    <Td>{formatDate(s.shippedAt ?? s.createdAt)}</Td>
                    <Td>{s.toLab?.name}</Td>
                    <Td className="max-w-[360px]">{s.itemsSummary}</Td>
                    <Td align="right">{formatCount(s.units)}</Td>
                    <Td align="right">
                      {s.unitsReceived
                        ? `${formatCount(s.unitsReceived)} of ${formatCount(s.units)}`
                        : 'None yet'}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            <p className="mt-2 text-sm text-ink-3">
              Shipments stay open until the receiving Lab Associate accepts or flags every item.
              There is no cancel step.
            </p>
          </>
        ) : (
          <EmptyState icon={Send} title="No shipments are waiting">
            Shipments appear here until the Lab Associate accepts them.
          </EmptyState>
        )}
      </>
    );
  }

  const [stock, labs] = await Promise.all([
    data.listStock({ central: true, status: 'WITH_CENTRAL_MANAGER', page: 1, pageSize: 100 }),
    data.listLabOptions(),
  ]);
  const preselected = (first(sp.alloc) ?? '').split(',').filter(Boolean);
  return (
    <>
      {header}
      <SendWizard rows={stock.data} labs={labs} preselected={preselected} />
    </>
  );
}
