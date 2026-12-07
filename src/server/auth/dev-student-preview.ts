import 'server-only';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { labs, users } from '@/server/db/schema';
import type { DbExecutor } from '@/server/repositories/types';

export const DEMO_CAMPUS_NAME = 'Demo Campus';
export const DEMO_CAMPUS_KEY = 'demo-campus-test';
export const DEMO_CAMPUS_LABEL = 'DEMO / TESTING ONLY';

export const DEMO_STUDENT_IDENTITIES = [
  {
    name: 'testing_1',
    email: 'testing_1@demo.nxtwave.local',
    ssoSubject: 'demo-record-only:testing_1',
  },
  {
    name: 'testing_2',
    email: 'testing_2@demo.nxtwave.local',
    ssoSubject: 'demo-record-only:testing_2',
  },
  {
    name: 'testing_3',
    email: 'testing_3@demo.nxtwave.local',
    ssoSubject: 'demo-record-only:testing_3',
  },
  {
    name: 'testing_4',
    email: 'testing_4@demo.nxtwave.local',
    ssoSubject: 'demo-record-only:testing_4',
  },
  {
    name: 'testing_5',
    email: 'testing_5@demo.nxtwave.local',
    ssoSubject: 'demo-record-only:testing_5',
  },
] as const;

export type DemoStudentPreviewAccount = Pick<
  typeof users.$inferSelect,
  'id' | 'name' | 'email' | 'role' | 'status' | 'ssoSubject' | 'collegeId' | 'collegeName'
>;

/** Requires both a development-only opt-in and the runtime's non-deployment environment. */
export function isDemoStudentPreviewEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return (
    env.ENABLE_DEMO_STUDENT_PREVIEW === '1' &&
    env.NODE_ENV !== 'production' &&
    !env.REPLIT_DEPLOYMENT
  );
}

function isExpectedDemoStudent(row: DemoStudentPreviewAccount): boolean {
  const expected = DEMO_STUDENT_IDENTITIES.find(
    (identity) =>
      identity.name === row.name &&
      identity.email === row.email &&
      identity.ssoSubject === row.ssoSubject,
  );
  return (
    Boolean(expected) &&
    row.role === 'STUDENT' &&
    row.status === 'ACTIVE' &&
    row.collegeId === DEMO_CAMPUS_KEY &&
    row.collegeName === DEMO_CAMPUS_LABEL
  );
}

/** Returns only the five explicitly created, record-only demo identities at the active demo campus. */
export async function listDemoStudentPreviewAccounts(
  db: DbExecutor,
): Promise<DemoStudentPreviewAccount[]> {
  const [campus] = await db
    .select({ id: labs.id })
    .from(labs)
    .where(
      and(
        eq(labs.name, DEMO_CAMPUS_NAME),
        eq(labs.collegeKey, DEMO_CAMPUS_KEY),
        eq(labs.collegeName, DEMO_CAMPUS_LABEL),
        eq(labs.lifecycle, 'ACTIVE'),
      ),
    )
    .limit(1);
  if (!campus) return [];

  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      status: users.status,
      ssoSubject: users.ssoSubject,
      collegeId: users.collegeId,
      collegeName: users.collegeName,
    })
    .from(users)
    .where(
      and(
        eq(users.role, 'STUDENT'),
        eq(users.status, 'ACTIVE'),
        eq(users.collegeId, DEMO_CAMPUS_KEY),
        eq(users.collegeName, DEMO_CAMPUS_LABEL),
        inArray(
          users.email,
          DEMO_STUDENT_IDENTITIES.map((identity) => identity.email),
        ),
        inArray(
          users.ssoSubject,
          DEMO_STUDENT_IDENTITIES.map((identity) => identity.ssoSubject),
        ),
      ),
    )
    .orderBy(asc(users.name));

  return rows.filter(isExpectedDemoStudent);
}

export async function findDemoStudentPreviewAccount(db: DbExecutor, id: string) {
  return (await listDemoStudentPreviewAccounts(db)).find((student) => student.id === id);
}

export function isDemoStudentPreviewEmail(email: string | null | undefined): boolean {
  return DEMO_STUDENT_IDENTITIES.some((identity) => identity.email === email);
}
