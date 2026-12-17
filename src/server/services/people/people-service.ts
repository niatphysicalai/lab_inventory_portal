/**
 * People management (FR-04, W10). The Central Manager creates, edits, deactivates and replaces Lab
 * Associates and Instructors. People are never deleted; their name stays on every history line.
 * Role changes are refused (Q-28; also enforced by the database). Duplicate emails are refused.
 * First-password delivery is pending Q-17: no password is created here.
 */
import type { AuthContext } from '@/contracts/auth/context';
import type { ApiList } from '@/contracts/api/common';
import {
  CreateStaffRequest,
  DeactivateStaffRequest,
  StaffListQuery,
  UpdateStaffRequest,
  type CreateStaffResponse,
  type StaffSummary,
} from '@/contracts/api/staff';
import { z } from 'zod';
import { ExpectedVersion, Uuid } from '@/contracts/api/common';
import { usersRepository, ConflictError, type DbExecutor } from '@/server/repositories';
import { listStaff, type StaffRecord } from '@/server/repositories/read';
import { labsRepository } from '@/server/repositories';
import { runCommand } from '@/server/services/shared/command';
import { requirePermission, type ServiceDeps } from '@/server/services/shared/context';
import { ServiceError, notFound } from '@/server/services/shared/errors';
import { parseInput, toList } from '@/server/services/shared/mappers';
import { lockLabs, newCorrelationId } from '@/server/services/shared/transition';
import { reassignLabHoldings } from '@/server/services/labs/reassign';
import { DEFAULT_INITIAL_PASSWORD, hashPassword } from '@/server/auth/password';
import { authRecordsRepository } from '@/server/repositories/access/auth-records';

const summary = (r: StaffRecord): StaffSummary => ({
  id: r.id,
  name: r.name,
  niatId: r.niatId,
  email: r.email,
  role: r.role,
  status: r.status,
  labs: r.labs,
  version: r.version,
});

/** A staff member the CM manages (Lab Associate or Instructor). The CM account itself is not managed here. */
async function managedStaff(tx: DbExecutor, id: string) {
  const person = await usersRepository.findById(tx, id);
  if (!person || (person.role !== 'LAB_ASSOCIATE' && person.role !== 'INSTRUCTOR'))
    throw notFound('this person');
  return person;
}

const niatIdTaken = (name: string) =>
  new ServiceError(
    'DUPLICATE',
    `This NIAT ID is already used by ${name}. Each NIAT ID can be used once.`,
    {
      action: 'Use a different NIAT ID.',
      fieldErrors: [{ path: 'niatId', message: `Already used by ${name}.` }],
    },
  );

/** Design wording (SCREEN_SPECIFICATIONS S-03): names who has the email so the CM can act. */
const emailTaken = (name: string) =>
  new ServiceError(
    'DUPLICATE',
    `This email is already used by ${name}. Each email can be used once.`,
    {
      action: 'Use a different email address.',
      fieldErrors: [{ path: 'email', message: `Already used by ${name}.` }],
    },
  );

export const ResetPasswordRequest = z.object({ expectedVersion: ExpectedVersion.optional() });

/** Replays never repeat a temporary password: it is shown exactly once. */
const withoutPassword = (data: unknown) => {
  const rest = { ...((data ?? {}) as Record<string, unknown>) };
  delete rest.temporaryPassword;
  return { ...rest, temporaryPasswordShownOnce: true };
};

export const ReplaceStaffRequest = z.object({
  expectedVersion: ExpectedVersion,
  replacementId: Uuid,
});

export interface DeactivateStaffResult extends StaffSummary {
  /** Q-29 decision 2026-12-02: deactivation is allowed; the CM is warned about what the person still holds. */
  warnings: { responsibleUnits: number; labs: { id: string; name: string }[] };
}

export interface ReplaceStaffResult {
  replaced: StaffSummary;
  replacement: StaffSummary;
  labs: { id: string; name: string }[];
  reassigned: { allocations: number; units: number };
}

export const peopleService = {
  /* ---------- reads ---------- */

  async list(deps: ServiceDeps, ctx: AuthContext, query: unknown): Promise<ApiList<StaffSummary>> {
    requirePermission(ctx, 'staff.read');
    const q = parseInput(StaffListQuery, query ?? {});
    const all = await listStaff(deps.db, { role: q.role, status: q.status, q: q.q });
    const start = (q.page - 1) * q.pageSize;
    return toList(all.slice(start, start + q.pageSize).map(summary), all.length, q);
  },

  /** Person detail with the units they are currently responsible for (CA-13). */
  async get(deps: ServiceDeps, ctx: AuthContext, id: string) {
    requirePermission(ctx, 'staff.read');
    const [person] = await listStaff(deps.db, { id });
    return person ?? null;
  },

  /* ---------- commands ---------- */

  create(deps: ServiceDeps, ctx: AuthContext, input: unknown, key: string) {
    return runCommand<CreateStaffResponse>(
      deps,
      ctx,
      {
        name: 'staff.create',
        idempotencyKey: key,
        input,
        guard: () => requirePermission(ctx, 'staff.create'),
        redactForReplay: withoutPassword,
      },
      async (tx) => {
        const data = parseInput(CreateStaffRequest, input);
        const idClash = await usersRepository.findByNiatId(tx, data.niatId);
        if (idClash) throw niatIdTaken(idClash.name);
        if (data.email) {
          const emailClash = await usersRepository.findByEmail(tx, data.email);
          if (emailClash) throw emailTaken(emailClash.name);
        }
        const temporaryPassword = DEFAULT_INITIAL_PASSWORD;
        const created = await usersRepository.insertStaff(tx, {
          name: data.name,
          niatId: data.niatId,
          email: data.email ?? null,
          role: data.role,
          passwordHash: await hashPassword(temporaryPassword),
          mustChangePassword: true,
        });
        const [record] = await listStaff(tx, { id: created.id });
        return { staff: summary(record!), temporaryPassword };
      },
    );
  },

  /** Name and email only. The role never changes (Q-28). */
  update(deps: ServiceDeps, ctx: AuthContext, id: string, input: unknown, key: string) {
    return runCommand<StaffSummary>(
      deps,
      ctx,
      {
        name: 'staff.update',
        idempotencyKey: key,
        input: { id, input },
        guard: () => requirePermission(ctx, 'staff.update'),
      },
      async (tx) => {
        const raw = (input ?? {}) as Record<string, unknown>;
        if ('role' in raw)
          throw new ServiceError('VALIDATION_FAILED', "A person's role can't be changed.", {
            action: 'Create a new account with the other role instead.',
          });
        const { expectedVersion, ...patch } = parseInput(UpdateStaffRequest, input);
        await managedStaff(tx, id);
        if (patch.niatId) {
          const otherId = await usersRepository.findByNiatId(tx, patch.niatId);
          if (otherId && otherId.id !== id) throw niatIdTaken(otherId.name);
        }
        if (patch.email) {
          const other = await usersRepository.findByEmail(tx, patch.email);
          if (other && other.id !== id) throw emailTaken(other.name);
        }
        await usersRepository.updateProfile(tx, id, expectedVersion, patch);
        const [record] = await listStaff(tx, { id });
        return summary(record!);
      },
    );
  },

  /**
   * Q-17 decision: the Central Manager gives a person a new one-time temporary password (e.g. forgotten
   * password). Their sessions end and they must change it at next sign-in. No email is sent (out of scope).
   */
  resetPassword(deps: ServiceDeps, ctx: AuthContext, id: string, input: unknown, key: string) {
    return runCommand<{ temporaryPassword?: string }>(
      deps,
      ctx,
      {
        name: 'staff.resetPassword',
        idempotencyKey: key,
        input: { id, input },
        guard: () => requirePermission(ctx, 'staff.resetPassword'),
        redactForReplay: withoutPassword,
      },
      async (tx) => {
        const { expectedVersion } = parseInput(ResetPasswordRequest, input ?? {});
        const person = await managedStaff(tx, id);
        if (person.status !== 'ACTIVE')
          throw new ServiceError('TRANSITION_NOT_ALLOWED', `${person.name} is deactivated.`);
        const version = expectedVersion ?? person.version;
        const temporaryPassword = DEFAULT_INITIAL_PASSWORD;
        await usersRepository.setPasswordHash(
          tx,
          id,
          version,
          await hashPassword(temporaryPassword),
          true,
        );
        await authRecordsRepository.deleteSessionsOfUser(tx, id);
        return { temporaryPassword };
      },
    );
  },

  /**
   * Deactivate, never delete (FR-04). Ends their sessions; they can no longer sign in. Their lab assignments
   * and the items they hold stay as they are until the CM replaces them (W10, Q-29 warning only).
   */
  deactivate(deps: ServiceDeps, ctx: AuthContext, id: string, input: unknown, key: string) {
    return runCommand<DeactivateStaffResult>(
      deps,
      ctx,
      {
        name: 'staff.deactivate',
        idempotencyKey: key,
        input: { id, input },
        guard: () => requirePermission(ctx, 'staff.deactivate'),
      },
      async (tx) => {
        const { expectedVersion } = parseInput(DeactivateStaffRequest, input);
        const person = await managedStaff(tx, id);
        if (person.status === 'DEACTIVATED')
          throw new ServiceError(
            'TRANSITION_NOT_ALLOWED',
            `${person.name} is already deactivated.`,
          );
        await usersRepository.deactivate(tx, id, expectedVersion);
        const [record] = await listStaff(tx, { id });
        return {
          ...summary(record!),
          warnings: { responsibleUnits: record!.responsibleUnits, labs: record!.labs },
        };
      },
    );
  },

  /**
   * Replace a person on every lab they cover (W10 step 3): the replacement must have the same role and be
   * active. For a Lab Associate, everything they hold for that lab moves to the replacement (Q-12 decision).
   * The old account is not deactivated here; that is its own step (W10 step 2).
   */
  replace(deps: ServiceDeps, ctx: AuthContext, id: string, input: unknown, key: string) {
    return runCommand<ReplaceStaffResult>(
      deps,
      ctx,
      {
        name: 'staff.replace',
        idempotencyKey: key,
        input: { id, input },
        guard: () => {
          requirePermission(ctx, 'lab.assignStaff');
          requirePermission(ctx, 'staff.reassign');
        },
      },
      async (tx, now) => {
        const req = parseInput(ReplaceStaffRequest, input);
        const person = await managedStaff(tx, id);
        if (person.version !== req.expectedVersion)
          throw new ConflictError('This person has changed since it was read.', person.version);
        if (req.replacementId === id)
          throw new ServiceError(
            'VALIDATION_FAILED',
            'Choose a different person as the replacement.',
          );
        const replacement = await managedStaff(tx, req.replacementId);
        if (replacement.role !== person.role)
          throw new ServiceError(
            'VALIDATION_FAILED',
            `The replacement must also be a ${person.role === 'LAB_ASSOCIATE' ? 'Lab Manager' : 'Instructor'}.`,
          );
        if (replacement.status !== 'ACTIVE')
          throw new ServiceError(
            'VALIDATION_FAILED',
            `${replacement.name} is deactivated and can't be assigned.`,
          );

        const labIds = await labsRepository.labIdsForStaff(tx, id);
        const locked = await lockLabs(tx, labIds, 'update');
        if (person.role === 'LAB_ASSOCIATE') {
          const already = await labsRepository.labIdsForStaff(tx, replacement.id);
          if (already.length)
            throw new ServiceError(
              'DUPLICATE',
              `${replacement.name} is already the Lab Manager of another lab.`,
            );
        }
        const correlationId = newCorrelationId();
        const totals = { allocations: 0, units: 0 };
        const labs: { id: string; name: string }[] = [];
        for (const lab of locked.values()) {
          const isLa = lab.labAssociateId === id;
          await labsRepository.assignStaff(tx, lab.id, lab.version, {
            labAssociateId: isLa ? replacement.id : lab.labAssociateId,
            instructorId: lab.instructorId === id ? replacement.id : lab.instructorId,
          });
          if (isLa) {
            const r = await reassignLabHoldings(tx, {
              labId: lab.id,
              fromUserId: id,
              toUserId: replacement.id,
              actorId: ctx.userId,
              now,
              correlationId,
            });
            totals.allocations += r.allocations;
            totals.units += r.units;
          }
          labs.push({ id: lab.id, name: lab.name });
        }
        const [a, b] = await Promise.all([
          listStaff(tx, { id }),
          listStaff(tx, { id: replacement.id }),
        ]);
        return { replaced: summary(a[0]!), replacement: summary(b[0]!), labs, reassigned: totals };
      },
    );
  },
};
