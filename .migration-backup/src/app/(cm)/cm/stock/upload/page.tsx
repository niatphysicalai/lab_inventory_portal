import type { Metadata } from 'next';
import { getDataSource } from '@/data-access/server';
import { first, type RawSearchParams } from '@/client/search-params';
import { AddOneItemForm } from '@/app/(cm)/cm/stock/upload/AddOneItemForm';
import { UploadFileFlow } from '@/app/(cm)/cm/stock/upload/UploadFileFlow';
import { PageHeader } from '@/components/ui/PageHeader';
import { Tabs } from '@/components/ui/Tabs';

export const metadata: Metadata = { title: 'Upload stock' };

/** S-05 Upload stock (FR-06): a spreadsheet, or one item at a time. */
export default async function UploadStockPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const tab = first((await searchParams).tab) === 'one' ? 'one' : 'file';
  const labs = (await getDataSource().listLabOptions())
    .filter((l) => l.lifecycle === 'ACTIVE' && l.labAssociate)
    .map((l) => ({ id: l.id, name: l.name }));
  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Stock', href: '/cm/stock' }, { label: 'Upload stock' }]}
        title="Upload stock"
        description="Add new items. Nothing is saved until every row is valid."
      />
      <Tabs
        current={tab}
        tabs={[
          { key: 'file', label: 'Upload a file', href: '/cm/stock/upload' },
          { key: 'one', label: 'Add one item', href: '/cm/stock/upload?tab=one' },
        ]}
      />
      {tab === 'file' ? <UploadFileFlow labs={labs} /> : <AddOneItemForm labs={labs} />}
    </>
  );
}
