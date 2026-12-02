import 'server-only';
import type { PersonRef } from '@/contracts';
import type { CentralManagerDataSource } from '@/data-access/types';
import type { StaffOption } from '@/app/(cm)/cm/labs/_components/LabFormDrawer';

/** Active Lab Associates (with their current lab) and Instructors for assignment pickers. */
export async function staffOptions(
  data: CentralManagerDataSource,
): Promise<{ labAssociates: StaffOption[]; instructors: PersonRef[] }> {
  const [las, ins] = await Promise.all([
    data.listStaff({ role: 'LAB_ASSOCIATE', status: 'ACTIVE', page: 1, pageSize: 100 }),
    data.listStaff({ role: 'INSTRUCTOR', status: 'ACTIVE', page: 1, pageSize: 100 }),
  ]);
  return {
    labAssociates: las.data.map((p) => ({
      id: p.id,
      name: p.name,
      assignedLab: p.labs[0]?.name ?? null,
    })),
    instructors: ins.data.map((p) => ({ id: p.id, name: p.name })),
  };
}
