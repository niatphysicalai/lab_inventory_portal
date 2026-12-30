import { and, asc, count, eq, gt, inArray, sql } from 'drizzle-orm';
import { labs, sessions, users } from '@/server/db/schema';
import { ConflictError, NotFoundError, type DbExecutor } from '@/server/repositories/types';

export type UserRow = typeof users.$inferSelect;
export type LabRow = typeof labs.$inferSelect;
export type SessionRow = typeof sessions.$inferSelect;

export interface UsersRepository {
  findById(db: DbExecutor, id: string): Promise<UserRow | undefined>;
  /** Case-insensitive lookup by NIAT ID (primary sign-in identifier for all roles). */
  findByNiatId(db: DbExecutor, niatId: string): Promise<UserRow | undefined>;
  /** Case-insensitive lookup by email (optional contact field). */
  findByEmail(db: DbExecutor, email: string): Promise<UserRow | undefined>;
  /** Lookup by normalized phone number (optional recovery contact). */
  findByPhone(db: DbExecutor, phone: string): Promise<UserRow | undefined>;
  insertStaff(
    tx: DbExecutor,
    staff: {
      name: string;
      niatId: string;
      email?: string | null;
      role: 'CENTRAL_MANAGER' | 'LAB_ASSOCIATE' | 'INSTRUCTOR';
      passwordHash?: string | null;
      mustChangePassword?: boolean;
    },
  ): Promise<UserRow>;
  insertStudent(
    tx: DbExecutor,
    student: {
      name: string;
      niatId: string;
      email?: string | null;
      collegeId: string | null;
      collegeName: string | null;
      passwordHash: string;
      mustChangePassword?: boolean;
    },
  ): Promise<UserRow>;
  updateProfile(
    tx: DbExecutor,
    id: string,
    expectedVersion: number,
    patch: Partial<Pick<UserRow, 'name' | 'niatId' | 'email' | 'phone'>>,
  ): Promise<UserRow>;
  setPasswordHash(
    tx: DbExecutor,
    id: string,
    expectedVersion: number,
    passwordHash: string,
    mustChange: boolean,
  ): Promise<UserRow>;
  setMustChangePassword(
    tx: DbExecutor,
    id: string,
    expectedVersion: number,
    mustChange: boolean,
  ): Promise<UserRow>;
  clearMustChangePassword(tx: DbExecutor, id: string, expectedVersion: number): Promise<UserRow>;
  /** Deactivate, never delete; also ends every session of that person (FR-01, FR-04). */
  deactivate(tx: DbExecutor, id: string, expectedVersion: number): Promise<UserRow>;
  /** First SSO sign-in creates the student; later sign-ins refresh the read-only SSO fields (FR-05). */
  upsertStudentFromSso(
    tx: DbExecutor,
    identity: {
      subject: string;
      name: string;
      email: string | null;
      studentId: string | null;
      collegeId: string | null;
      collegeName: string | null;
    },
  ): Promise<UserRow>;
  countActiveCentralManagers(db: DbExecutor): Promise<number>;
}

async function versioned(
  tx: DbExecutor,
  id: string,
  expectedVersion: number,
  set: Partial<typeof users.$inferInsert>,
) {
  const [row] = await tx
    .update(users)
    .set({ ...set, version: expectedVersion + 1 })
    .where(and(eq(users.id, id), eq(users.version, expectedVersion)))
    .returning();
  if (!row) {
    const [exists] = await tx.select({ v: users.version }).from(users).where(eq(users.id, id));
    if (!exists) throw new NotFoundError(`Person ${id} not found.`);
    throw new ConflictError('This person has changed since it was read.', exists.v);
  }
  return row;
}

export const usersRepository: UsersRepository = {
  async findById(db, id) {
    const [row] = await db.select().from(users).where(eq(users.id, id));
    return row;
  },
  async findByNiatId(db, niatId) {
    const [row] = await db
      .select()
      .from(users)
      .where(sql`lower(${users.niatId}) = lower(${niatId.trim()})`);
    return row;
  },
  async findByEmail(db, email) {
    const [row] = await db
      .select()
      .from(users)
      .where(sql`lower(${users.email}) = lower(${email})`);
    return row;
  },
  async findByPhone(db, phone) {
    const [row] = await db.select().from(users).where(eq(users.phone, phone));
    return row;
  },
  async insertStaff(tx, s) {
    const email = s.email?.trim() ? s.email.trim().toLowerCase() : null;
    const [row] = await tx
      .insert(users)
      .values({
        role: s.role,
        name: s.name,
        niatId: s.niatId.trim(),
        email,
        passwordHash: s.passwordHash ?? null,
        mustChangePassword: s.mustChangePassword ?? true,
      })
      .returning();
    return row as UserRow;
  },
  async insertStudent(tx, s) {
    const niatId = s.niatId.trim();
    const email = s.email?.trim() ? s.email.trim().toLowerCase() : null;
    const [row] = await tx
      .insert(users)
      .values({
        role: 'STUDENT',
        name: s.name.trim(),
        niatId,
        studentId: niatId,
        email,
        collegeId: s.collegeId,
        collegeName: s.collegeName,
        passwordHash: s.passwordHash,
        mustChangePassword: s.mustChangePassword ?? true,
      })
      .returning();
    return row as UserRow;
  },
  updateProfile: (tx, id, v, patch) =>
    versioned(tx, id, v, {
      ...patch,
      ...(patch.niatId !== undefined ? { niatId: patch.niatId ? patch.niatId.trim() : null } : {}),
      ...(patch.email !== undefined
        ? { email: patch.email?.trim() ? patch.email.trim().toLowerCase() : null }
        : {}),
      ...(patch.phone !== undefined
        ? { phone: patch.phone?.trim() ? patch.phone.trim() : null }
        : {}),
    }),
  setPasswordHash: (tx, id, v, passwordHash, mustChangePassword) =>
    versioned(tx, id, v, { passwordHash, mustChangePassword }),
  setMustChangePassword: (tx, id, v, mustChangePassword) =>
    versioned(tx, id, v, { mustChangePassword }),
  clearMustChangePassword: (tx, id, v) => versioned(tx, id, v, { mustChangePassword: false }),
  async deactivate(tx, id, expectedVersion) {
    const row = await versioned(tx, id, expectedVersion, {
      status: 'DEACTIVATED',
      deactivatedAt: new Date(),
    });
    await tx.delete(sessions).where(eq(sessions.userId, id));
    return row;
  },
  async upsertStudentFromSso(tx, id) {
    const [existing] = await tx
      .select()
      .from(users)
      .where(eq(users.ssoSubject, id.subject))
      .for('update');
    const fields = {
      name: id.name,
      email: id.email,
      studentId: id.studentId,
      collegeId: id.collegeId,
      collegeName: id.collegeName,
    };
    if (!existing) {
      const [row] = await tx
        .insert(users)
        .values({ role: 'STUDENT', ssoSubject: id.subject, ...fields })
        .returning();
      return row as UserRow;
    }
    return versioned(tx, existing.id, existing.version, fields);
  },
  async countActiveCentralManagers(db) {
    const [r] = await db
      .select({ n: count() })
      .from(users)
      .where(and(eq(users.role, 'CENTRAL_MANAGER'), eq(users.status, 'ACTIVE')));
    return r?.n ?? 0;
  },
};

export interface LabsRepository {
  insert(
    tx: DbExecutor,
    lab: Pick<LabRow, 'name' | 'location' | 'collegeKey' | 'collegeName'>,
  ): Promise<LabRow>;
  findById(db: DbExecutor, id: string): Promise<LabRow | undefined>;
  /**
   * Reads labs with a row lock, in ascending id order. FOR SHARE when a command only depends on the lab's
   * lifecycle and staff (a concurrent lifecycle change waits); FOR UPDATE when the command changes the lab.
   * Added in the backend phase (requested by backend-engineer, see HANDOFF).
   */
  lock(tx: DbExecutor, ids: string[], mode: 'share' | 'update'): Promise<LabRow[]>;
  list(db: DbExecutor): Promise<LabRow[]>;
  /** Lab ids a staff member is assigned to (lab scope for AuthContext, D-014). */
  labIdsForStaff(db: DbExecutor, userId: string): Promise<string[]>;
  updateDetails(
    tx: DbExecutor,
    id: string,
    expectedVersion: number,
    patch: Partial<Pick<LabRow, 'name' | 'location' | 'collegeName'>>,
  ): Promise<LabRow>;
  assignStaff(
    tx: DbExecutor,
    id: string,
    expectedVersion: number,
    staff: { labAssociateId: string | null; instructorId: string | null },
  ): Promise<LabRow>;
  setLifecycle(
    tx: DbExecutor,
    id: string,
    expectedVersion: number,
    change: Pick<LabRow, 'lifecycle'> & Partial<Pick<LabRow, 'closingStartedAt' | 'deactivatedAt'>>,
  ): Promise<LabRow>;
}

async function labVersioned(
  tx: DbExecutor,
  id: string,
  expectedVersion: number,
  set: Partial<typeof labs.$inferInsert>,
) {
  const [row] = await tx
    .update(labs)
    .set({ ...set, version: expectedVersion + 1 })
    .where(and(eq(labs.id, id), eq(labs.version, expectedVersion)))
    .returning();
  if (!row) {
    const [exists] = await tx.select({ v: labs.version }).from(labs).where(eq(labs.id, id));
    if (!exists) throw new NotFoundError(`Lab ${id} not found.`);
    throw new ConflictError('This lab has changed since it was read.', exists.v);
  }
  return row;
}

export const labsRepository: LabsRepository = {
  async insert(tx, lab) {
    const [row] = await tx.insert(labs).values(lab).returning();
    return row as LabRow;
  },
  async findById(db, id) {
    const [row] = await db.select().from(labs).where(eq(labs.id, id));
    return row;
  },
  async lock(tx, ids, mode) {
    const unique = [...new Set(ids.filter(Boolean))].sort();
    if (!unique.length) return [];
    return tx.select().from(labs).where(inArray(labs.id, unique)).orderBy(asc(labs.id)).for(mode);
  },
  async list(db) {
    return db.select().from(labs).orderBy(asc(labs.name));
  },
  async labIdsForStaff(db, userId) {
    const rows = await db
      .select({ id: labs.id })
      .from(labs)
      .where(sql`${labs.labAssociateId} = ${userId} or ${labs.instructorId} = ${userId}`);
    return rows.map((r) => r.id);
  },
  updateDetails: (tx, id, v, patch) => labVersioned(tx, id, v, patch),
  assignStaff: (tx, id, v, staff) => labVersioned(tx, id, v, staff),
  setLifecycle: (tx, id, v, change) => labVersioned(tx, id, v, change),
};

/** Sessions (D-015). Deletable: a session is not history. */
export interface SessionsRepository {
  insert(
    tx: DbExecutor,
    s: Pick<SessionRow, 'id' | 'userId' | 'expiresAt'> &
      Partial<Pick<SessionRow, 'createdAt' | 'lastSeenAt'>> & {
        userAgentHash?: string | null;
        otpVerifiedAt?: Date | null;
      },
  ): Promise<SessionRow>;
  findValid(db: DbExecutor, idHash: string, now: Date): Promise<SessionRow | undefined>;
  clearOtpVerified(tx: DbExecutor, idHash: string): Promise<void>;
  delete(tx: DbExecutor, idHash: string): Promise<void>;
}

export const sessionsRepository: SessionsRepository = {
  async insert(tx, s) {
    const [row] = await tx.insert(sessions).values(s).returning();
    return row as SessionRow;
  },
  async findValid(db, idHash, now) {
    const [row] = await db
      .select()
      .from(sessions)
      .where(and(eq(sessions.id, idHash), gt(sessions.expiresAt, now)));
    return row;
  },
  async clearOtpVerified(tx, idHash) {
    await tx.update(sessions).set({ otpVerifiedAt: null }).where(eq(sessions.id, idHash));
  },
  async delete(tx, idHash) {
    await tx.delete(sessions).where(eq(sessions.id, idHash));
  },
};
