import { FileSpreadsheet, PlusCircle } from 'lucide-react';
import type { Metadata } from 'next';
import { getDataSource } from '@/data-access/server';
import { first, type RawSearchParams } from '@/client/search-params';
import { AddOneItemForm } from '@/app/(cm)/cm/stock/upload/AddOneItemForm';
import { UploadFileFlow } from '@/app/(cm)/cm/stock/upload/UploadFileFlow';
import { PageHeader } from '@/components/ui/PageHeader';
import { Tabs } from '@/components/ui/Tabs';

export const metadata: Metadata = { title: 'Upload stock' };

/** S-05 Upload stock (FR-06): bulk CSV upload, or one item at a time. */
export default async function UploadStockPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const tab = first((await searchParams).tab) === 'one' ? 'one' : 'file';
  const labs = (await getDataSource().listLabOptions())
    .filter((l) => l.lifecycle === 'ACTIVE' && l.labAssociate)
    .map((l) => ({ id: l.id, name: l.name, collegeName: l.collegeName }));

  return (
    <div className="min-w-0">
      <PageHeader
        crumbs={[{ label: 'Stock', href: '/cm/stock' }, { label: 'Upload stock' }]}
        title="Upload stock"
        description="Import inventory in bulk from Google Sheets, Excel or CSV or enter a single item manually. Nothing is saved until every row is valid."
      />
      <Tabs
        label="Upload method"
        current={tab}
        tabs={[
          {
            key: 'file',
            label: (
              <>
                <FileSpreadsheet aria-hidden size={16} strokeWidth={1.75} />
                <span>Upload a CSV file</span>
              </>
            ),
            href: '/cm/stock/upload',
          },
          {
            key: 'one',
            label: (
              <>
                <PlusCircle aria-hidden size={16} strokeWidth={1.75} />
                <span>Add one item</span>
              </>
            ),
            href: '/cm/stock/upload?tab=one',
          },
        ]}
      />
      <div className="min-w-0">
        {tab === 'file' ? <UploadFileFlow labs={labs} /> : <AddOneItemForm labs={labs} />}
      </div>
    </div>
  );
}
