import type { Metadata } from 'next';
import { PageHeader } from '@/components/ui/PageHeader';
import { getStudentMyItems } from '@/data-access/student/queries';
import { MyItemsClient } from '@/app/(student)/student/my-items/_components/MyItemsClient';

export const metadata: Metadata = { title: 'My items' };

export default async function StudentMyItemsPage() {
  const data = await getStudentMyItems();

  return (
    <>
      <PageHeader
        title="My items"
        description="Review handover photos, accept equipment, start returns, and view your borrowing history."
      />
      <MyItemsClient data={data} />
    </>
  );
}
