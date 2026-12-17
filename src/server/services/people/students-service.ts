/**
 * Central Manager student account management: list, create, bulk CSV import, reset password, deactivate.
 * Students sign in with NIAT ID + password (default initial password: 'nxtwave').
 */
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { AuthContext } from '@/contracts/auth/context';
import type { ApiList } from '@/contracts/api/common';
import { ExpectedVersion, ListQuery, Uuid } from '@/contracts/api/common';
import { ACCOUNT_STATUSES, type AccountStatus } from '@/contracts/domain/enums';
import { users } from '@/server/db/schema';
import { labsRepository, usersRepository, type DbExecutor } from '@/server/repositories';
import { authRecordsRepository } from '@/server/repositories/access/auth-records';
import { DEFAULT_INITIAL_PASSWORD, hashPassword } from '@/server/auth/password';
import { runCommand } from '@/server/services/shared/command';
import { requirePermission, type ServiceDeps } from '@/server/services/shared/context';
import { ServiceError, notFound } from '@/server/services/shared/errors';
import { parseInput, toList } from '@/server/services/shared/mappers';

const NiatId = z.string().trim().min(1, 'Enter a NIAT ID.').max(64);
const OptionalEmail = z
  .union([z.literal(''), z.null(), z.string().trim().toLowerCase().pipe(z.email())])
  .transform((v) => (v ? v : null))
  .optional();

export const StudentListQuery = ListQuery.extend({
  labId: Uuid.optional(),
  status: z.enum(ACCOUNT_STATUSES).optional(),
});
export type StudentListQuery = z.infer<typeof StudentListQuery>;

export const CreateStudentRequest = z.object({
  name: z.string().trim().min(1, 'Enter the student’s name.').max(120),
  niatId: NiatId,
  labId: Uuid,
  email: OptionalEmail,
});
export type CreateStudentRequest = z.infer<typeof CreateStudentRequest>;

export const BulkImportStudentsRequest = z.object({
  rows: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(120),
        niatId: NiatId,
        campus: z.string().trim().min(1).max(160),
        email: OptionalEmail,
      }),
    )
    .min(1, 'Add at least one student row.')
    .max(500, 'Import at most 500 students at a time.'),
});
export type BulkImportStudentsRequest = z.infer<typeof BulkImportStudentsRequest>;

export const DeactivateStudentRequest = z.object({ expectedVersion: ExpectedVersion });
export const ResetStudentPasswordRequest = z.object({
  expectedVersion: ExpectedVersion.optional(),
});

export interface StudentAccountSummary {
  id: string;
  name: string;
  niatId: string;
  email: string | null;
  collegeName: string | null;
  lab: { id: string; name: string } | null;
  status: AccountStatus;
  version: number;
}

export interface BulkImportStudentsResult {
  created: number;
  skipped: number;
}

async function managedStudent(tx: DbExecutor, id: string) {
  const person = await usersRepository.findById(tx, id);
  if (!person || person.role !== 'STUDENT') throw notFound('this student');
  return person;
}

export const studentsService = {
  async list(
    deps: ServiceDeps,
    ctx: AuthContext,
    query: unknown,
  ): Promise<ApiList<StudentAccountSummary>> {
    requirePermission(ctx, 'staff.read');
    const q = parseInput(StudentListQuery, query ?? {});
    const [allLabs, allStudents] = await Promise.all([
      labsRepository.list(deps.db),
      deps.db.select().from(users).where(eq(users.role, 'STUDENT')).orderBy(asc(users.name)),
    ]);

    const labByCollegeKey = new Map(
      allLabs.filter((l) => l.collegeKey).map((l) => [l.collegeKey!.toLowerCase(), l]),
    );
    const needle = q.q?.trim().toLowerCase() ?? '';

    const filtered: StudentAccountSummary[] = [];
    for (const s of allStudents) {
      if (q.status && s.status !== q.status) continue;
      const lab = s.collegeId ? (labByCollegeKey.get(s.collegeId.toLowerCase()) ?? null) : null;
      if (q.labId && lab?.id !== q.labId) continue;
      const niatId = s.niatId ?? s.studentId ?? '';
      if (
        needle &&
        !s.name.toLowerCase().includes(needle) &&
        !niatId.toLowerCase().includes(needle) &&
        !(s.email ?? '').toLowerCase().includes(needle) &&
        !(s.collegeName ?? '').toLowerCase().includes(needle) &&
        !(lab?.name ?? '').toLowerCase().includes(needle)
      ) {
        continue;
      }
      filtered.push({
        id: s.id,
        name: s.name,
        niatId,
        email: s.email ?? null,
        collegeName: s.collegeName ?? null,
        lab: lab ? { id: lab.id, name: lab.name } : null,
        status: s.status,
        version: s.version,
      });
    }

    const start = (q.page - 1) * q.pageSize;
    return toList(filtered.slice(start, start + q.pageSize), filtered.length, q);
  },

  create(deps: ServiceDeps, ctx: AuthContext, input: unknown, key: string) {
    return runCommand<{ student: StudentAccountSummary; initialPassword: string }>(
      deps,
      ctx,
      {
        name: 'student.create',
        idempotencyKey: key,
        input,
        guard: () => requirePermission(ctx, 'staff.create'),
      },
      async (tx) => {
        const data = parseInput(CreateStudentRequest, input);
        const lab = await labsRepository.findById(tx, data.labId);
        if (!lab)
          throw new ServiceError('VALIDATION_FAILED', 'Select a valid campus lab.', {
            fieldErrors: [{ path: 'labId', message: 'Campus lab not found.' }],
          });
        const idClash = await usersRepository.findByNiatId(tx, data.niatId);
        if (idClash)
          throw new ServiceError(
            'DUPLICATE',
            `This NIAT ID is already used by ${idClash.name}. Each NIAT ID can be used once.`,
            { fieldErrors: [{ path: 'niatId', message: `Already used by ${idClash.name}.` }] },
          );
        if (data.email) {
          const emailClash = await usersRepository.findByEmail(tx, data.email);
          if (emailClash)
            throw new ServiceError(
              'DUPLICATE',
              `This email is already used by ${emailClash.name}.`,
              { fieldErrors: [{ path: 'email', message: `Already used by ${emailClash.name}.` }] },
            );
        }
        const created = await usersRepository.insertStudent(tx, {
          name: data.name,
          niatId: data.niatId,
          email: data.email ?? null,
          collegeId: lab.collegeKey ?? lab.name,
          collegeName: lab.collegeName,
          passwordHash: await hashPassword(DEFAULT_INITIAL_PASSWORD),
          mustChangePassword: true,
        });
        return {
          student: {
            id: created.id,
            name: created.name,
            niatId: created.niatId ?? data.niatId,
            email: created.email ?? null,
            collegeName: created.collegeName ?? null,
            lab: { id: lab.id, name: lab.name },
            status: created.status,
            version: created.version,
          },
          initialPassword: DEFAULT_INITIAL_PASSWORD,
        };
      },
    );
  },

  bulkImport(deps: ServiceDeps, ctx: AuthContext, input: unknown, key: string) {
    return runCommand<BulkImportStudentsResult>(
      deps,
      ctx,
      {
        name: 'student.bulkImport',
        idempotencyKey: key,
        input,
        guard: () => requirePermission(ctx, 'staff.create'),
      },
      async (tx) => {
        const data = parseInput(BulkImportStudentsRequest, input);
        const allLabs = await labsRepository.list(tx);
        const findLab = (campus: string) => {
          const k = campus.trim().toLowerCase();
          return allLabs.find(
            (l) =>
              l.name.toLowerCase() === k ||
              l.collegeName.toLowerCase() === k ||
              (l.collegeKey ?? '').toLowerCase() === k,
          );
        };

        const passwordHash = await hashPassword(DEFAULT_INITIAL_PASSWORD);
        const seenIds = new Set<string>();
        let created = 0;
        let skipped = 0;

        for (let i = 0; i < data.rows.length; i++) {
          const row = data.rows[i]!;
          const normId = row.niatId.toLowerCase();
          if (seenIds.has(normId)) {
            skipped += 1;
            continue;
          }
          seenIds.add(normId);
          const lab = findLab(row.campus);
          if (!lab) {
            throw new ServiceError(
              'VALIDATION_FAILED',
              `Row ${i + 1} (${row.niatId}): campus "${row.campus}" did not match any lab.`,
              { action: 'Use an exact campus lab name or college name from your Labs list.' },
            );
          }
          const existing = await usersRepository.findByNiatId(tx, row.niatId);
          if (existing) {
            skipped += 1;
            continue;
          }
          if (row.email) {
            const emailClash = await usersRepository.findByEmail(tx, row.email);
            if (emailClash) {
              throw new ServiceError(
                'DUPLICATE',
                `Row ${i + 1} (${row.niatId}): email ${row.email} is already used by ${emailClash.name}.`,
              );
            }
          }
          await usersRepository.insertStudent(tx, {
            name: row.name,
            niatId: row.niatId,
            email: row.email ?? null,
            collegeId: lab.collegeKey ?? lab.name,
            collegeName: lab.collegeName,
            passwordHash,
            mustChangePassword: true,
          });
          created += 1;
        }
        return { created, skipped };
      },
    );
  },

  resetPassword(deps: ServiceDeps, ctx: AuthContext, id: string, input: unknown, key: string) {
    return runCommand<{ temporaryPassword: string }>(
      deps,
      ctx,
      {
        name: 'student.resetPassword',
        idempotencyKey: key,
        input: { id, input },
        guard: () => requirePermission(ctx, 'staff.resetPassword'),
      },
      async (tx) => {
        const { expectedVersion } = parseInput(ResetStudentPasswordRequest, input ?? {});
        const student = await managedStudent(tx, id);
        if (student.status !== 'ACTIVE')
          throw new ServiceError('TRANSITION_NOT_ALLOWED', `${student.name} is deactivated.`);
        const version = expectedVersion ?? student.version;
        await usersRepository.setPasswordHash(
          tx,
          id,
          version,
          await hashPassword(DEFAULT_INITIAL_PASSWORD),
          true,
        );
        await authRecordsRepository.deleteSessionsOfUser(tx, id);
        return { temporaryPassword: DEFAULT_INITIAL_PASSWORD };
      },
    );
  },

  deactivate(deps: ServiceDeps, ctx: AuthContext, id: string, input: unknown, key: string) {
    return runCommand<{ id: string; status: AccountStatus; version: number }>(
      deps,
      ctx,
      {
        name: 'student.deactivate',
        idempotencyKey: key,
        input: { id, input },
        guard: () => requirePermission(ctx, 'staff.deactivate'),
      },
      async (tx) => {
        const { expectedVersion } = parseInput(DeactivateStudentRequest, input);
        const student = await managedStudent(tx, id);
        if (student.status === 'DEACTIVATED')
          throw new ServiceError(
            'TRANSITION_NOT_ALLOWED',
            `${student.name} is already deactivated.`,
          );
        const updated = await usersRepository.deactivate(tx, id, expectedVersion);
        return { id: updated.id, status: updated.status, version: updated.version };
      },
    );
  },
};
