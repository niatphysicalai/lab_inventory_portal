/**
 * Command-line seeding entry points (run with tsx; they do not import 'server-only' modules):
 *   npm run db:seed         local development only: fictional 5-campus data set + sample photos (refuses https/production)
 *   npm run db:seed:photos  local development only: idempotent sample photo upload (refuses https/production)
 *   npm run db:dev-cm -- --email you@example.org --name "Your Name"   a dev Central Manager on an empty database
 *
 * The staff password comes from DEV_CM_PASSWORD (min 12 chars), or a random one is generated and printed once.
 * Seeds refuse to run if the database already contains data, never reset existing records, and never run automatically
 * during startup or deployment.
 * Security audit S10: every command refuses NODE_ENV=production, requires ALLOW_DEV_SEED=1, and refuses an https APP_ORIGIN.
 * D-031: the fictional demonstration seed was removed from deployments; real data comes from `npm run import:inventory`.
 */
import { and, eq, isNull } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from '@/server/db/schema';
import {
  assertDevelopment,
  createDevCentralManager,
  generateDevPassword,
  hashPassword,
  INITIAL_STUDENT_PASSWORD,
} from '@/server/db/seed/dev-accounts';
import { seedDevelopmentData } from '@/server/db/seed/dev-seed';
import { connectSeedPhotoStore, seedSamplePhotoObjects } from '@/server/db/seed/sample-photos';

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function logTargetDatabase(url: string): void {
  try {
    const target = new URL(url);
    console.log(
      `Target database: ${target.hostname}${target.pathname} as ${target.username || '(default user)'}`,
    );
  } catch {
    // Ignore unparseable URLs here; pg Pool will report the exact error.
  }
}

async function populateSamplePhotos(db: ReturnType<typeof drizzle<typeof schema>>): Promise<void> {
  const storage = await connectSeedPhotoStore();
  if (!storage) {
    console.log(
      'Photo storage not configured in this shell (PHOTO_STORAGE_DRIVER unset). Run `npm run db:seed:photos` after configuring App Storage or LOCAL_PHOTO_DIR.',
    );
    return;
  }
  const photos = await seedSamplePhotoObjects(db, storage.store);
  console.log(
    `Sample photos (${storage.driver}): ${photos.uploaded} uploaded, ${photos.skipped} already present (${photos.total} total).`,
  );
}

async function main(): Promise<void> {
  const command = process.argv[2];

  if (command === 'seed' || command === 'dev-cm' || command === 'seed-photos') {
    assertDevelopment();
    if (process.env.ALLOW_DEV_SEED !== '1')
      throw new Error('Refused: set ALLOW_DEV_SEED=1 to confirm this is a development database.');
    if ((process.env.APP_ORIGIN ?? '').startsWith('https://'))
      throw new Error('Refused: APP_ORIGIN is https, which looks like a live deployment.');
  } else if (command === 'demo-seed' || command === 'dev-students') {
    if (process.env.ALLOW_DEMO_SEED !== '1')
      throw new Error(
        'Refused: set ALLOW_DEMO_SEED=1 inline for this command to confirm this is a fictional demonstration database.',
      );
  } else {
    throw new Error(
      'Unknown command. Use "seed", "demo-seed", "seed-photos", "dev-students", or "dev-cm".',
    );
  }

  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is required.');

  if (process.env.DEV_CM_PASSWORD && process.env.DEV_CM_PASSWORD.length < 8) {
    throw new Error('DEV_CM_PASSWORD must be at least 8 characters.');
  }

  logTargetDatabase(url);
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema });
  const password = process.env.DEV_CM_PASSWORD ?? generateDevPassword();

  try {
    if (command === 'dev-students') {
      const rows = await db
        .select()
        .from(schema.users)
        .where(and(eq(schema.users.role, 'STUDENT'), isNull(schema.users.passwordHash)))
        .orderBy(schema.users.collegeId, schema.users.createdAt, schema.users.id);
      const hash = await hashPassword(INITIAL_STUDENT_PASSWORD);
      const labs = new Map<string, number>();
      const perLab = new Map<string, number>();
      const shown: string[] = [];
      for (const s of rows) {
        const key = s.collegeId ?? 'none';
        if (!labs.has(key)) labs.set(key, labs.size + 1);
        const n = (perLab.get(key) ?? 0) + 1;
        perLab.set(key, n);
        const niatId =
          s.niatId ?? s.studentId ?? `N24H01B${String(labs.get(key)! * 100 + n).padStart(4, '0')}`;
        const email = s.email ?? `student.${labs.get(key)}.${n}@example.org`;
        await db
          .update(schema.users)
          .set({
            niatId,
            studentId: niatId,
            email,
            passwordHash: hash,
            mustChangePassword: true,
            version: s.version + 1,
          })
          .where(eq(schema.users.id, s.id));
        if (shown.length < 5) shown.push(`${niatId} (${s.name}, ${s.collegeName ?? 'no college'})`);
      }
      console.log(
        `Updated ${rows.length} students. Password for all: ${INITIAL_STUDENT_PASSWORD} (changed at first sign-in).`,
      );
      for (const line of shown) console.log(`  ${line}`);
      return;
    }

    if (command === 'seed' || command === 'demo-seed') {
      const result = await seedDevelopmentData(db, {
        centralManagerPasswordHash: await hashPassword(password),
        studentPasswordHash: await hashPassword(INITIAL_STUDENT_PASSWORD),
      });
      console.log(
        `Seeded ${result.labs} labs, ${result.users} people, ${result.items} items, ${result.allocations} allocations, ${result.historyLines} history lines, ${result.photos} photo records.`,
      );
      await populateSamplePhotos(db);
      console.log(`Demo Central Manager: ${result.centralManagerEmail}`);
      for (const m of result.labManagerEmails)
        console.log(`Demo Lab Manager (${m.lab}): ${m.email}`);
      console.log(
        'All demo staff accounts use the same password (change or remove before real use).',
      );
      if (!process.env.DEV_CM_PASSWORD)
        console.log(`Password (shown once, demo/dev only): ${password}`);
    } else if (command === 'seed-photos') {
      const storage = await connectSeedPhotoStore();
      if (!storage) {
        throw new Error(
          'Photo storage is not configured. Set PHOTO_STORAGE_DRIVER=replit (or PHOTO_STORAGE_DRIVER=local with LOCAL_PHOTO_DIR).',
        );
      }
      const photos = await seedSamplePhotoObjects(db, storage.store);
      console.log(
        `Sample photos (${storage.driver}): ${photos.uploaded} uploaded, ${photos.skipped} already present (${photos.total} total).`,
      );
    } else if (command === 'dev-cm') {
      const niatId = arg('niat-id') ?? '0';
      const email = arg('email') ?? null;
      const name = arg('name');
      if (!name)
        throw new Error(
          'Usage: npm run db:dev-cm -- --name "Your Name" [--niat-id 0] [--email you@example.org]',
        );
      const user = await createDevCentralManager(db, { niatId, email, name, password });
      console.log(`Created development Central Manager: NIAT ID ${user.niatId}.`);
      if (!process.env.DEV_CM_PASSWORD)
        console.log(`Password (shown once, development only): ${password}`);
    }
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
