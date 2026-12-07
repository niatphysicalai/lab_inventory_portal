import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { requireCentralManager } from '@/data-access/server';
import {
  isDemoStudentPreviewEnabled,
  listDemoStudentPreviewAccounts,
} from '@/server/auth/dev-student-preview';
import { getHttpRuntime } from '@/server/http/runtime';
import { StudentPreviewPicker } from '@/components/student/StudentPreviewPicker';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Student preview' };

export default async function StudentPreviewPage() {
  if (!isDemoStudentPreviewEnabled()) notFound();
  await requireCentralManager();
  const runtime = await getHttpRuntime();
  const students = await listDemoStudentPreviewAccounts(runtime.deps.db);

  return (
    <div className="min-w-0 space-y-5">
      <PageHeader
        title="Student preview"
        description="Open the student interface as one of the Demo Campus test accounts."
      />
      <Card className="border-warning-line bg-warning-bg/35 p-5">
        <h2 className="font-semibold text-ink">Development-only preview</h2>
        <p className="mt-1 text-sm leading-relaxed text-ink-2">
          This replaces your Central Manager session in this browser. Ending the preview signs you
          out; sign in again to return to staff. The preview uses the normal session protections and
          is disabled in published production.
        </p>
      </Card>
      <Card className="p-5">
        <StudentPreviewPicker
          students={students.map(({ id, name, email }) => ({ id, name, email: email ?? '' }))}
        />
      </Card>
    </div>
  );
}
