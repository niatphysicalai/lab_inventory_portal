import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getDataSource } from '@/data-access/server';
import { ReplaceWizard } from '@/app/(cm)/cm/people/[userId]/replace/ReplaceWizard';
import { PageHeader } from '@/components/ui/PageHeader';

export const metadata: Metadata = { title: 'Replace Lab Associate' };

/** W10 Replace a Lab Associate (design S-03). Assigning the new Lab Associate moves the old one's items for the lab (Q-12 decision 2026-12-02). */
export default async function ReplacePage({ params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  const data = getDataSource();
  const person = await data.getStaff(userId);
  if (
    !person ||
    person.role !== 'LAB_ASSOCIATE' ||
    person.status !== 'ACTIVE' ||
    !person.labs.length
  )
    notFound();
  const [candidates, lab] = await Promise.all([
    data.listStaff({ role: 'LAB_ASSOCIATE', status: 'ACTIVE', page: 1, pageSize: 100 }),
    data.getLab((person.labs[0] as { id: string }).id),
  ]);
  if (!lab) notFound();
  return (
    <>
      <PageHeader
        crumbs={[
          { label: 'People', href: '/cm/people' },
          { label: person.name, href: `/cm/people/${person.id}` },
          { label: 'Replace' },
        ]}
        title={`Replace ${person.name}`}
        description={`Hand ${lab.name} over to another Lab Associate.`}
      />
      <ReplaceWizard
        oldPerson={{
          id: person.id,
          name: person.name,
          version: person.version,
          responsibleUnits: person.responsibleUnits,
        }}
        lab={{
          id: lab.id,
          name: lab.name,
          version: lab.version,
          instructorId: lab.instructor?.id ?? null,
        }}
        candidates={candidates.data
          .filter((c) => c.labs.length === 0)
          .map((c) => ({ id: c.id, name: c.name }))}
      />
    </>
  );
}
