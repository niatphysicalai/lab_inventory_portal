/**
 * DEVELOPMENT ONLY (D-030 §5): act as a fictional Instructor or Student for a demo, before their modules exist.
 * It runs the SAME borrowing services and checks as the real app, with an AuthContext built from that person's
 * database record (`buildAuthContext`). There is no screen, route or API for this, and there never will be.
 *
 * Refused when NODE_ENV=production, when ALLOW_DEV_SEED is not "1", or when APP_ORIGIN is https (mirrors the seed CLI).
 *
 *   npm run dev:act -- list [--lab "Hyderabad Lab"]
 *   npm run dev:act -- request --student <studentId|ssoSubject> --item <itemId|name|serial> --qty 5 --reason "Line follower"
 *   npm run dev:act -- approve <studentRequestId> [--as instructor@example.org]
 *   npm run dev:act -- reject  <studentRequestId> --note "Please ask in class first" [--as instructor@example.org]
 *   npm run dev:act -- accept  <studentRequestId>     (the student accepts the handed-over items)
 *   npm run dev:act -- return  <studentRequestId>     (the student starts the return)
 */
import { randomUUID } from 'node:crypto';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { REQUEST_STATUS_LABEL } from '@/contracts/domain/enums';
import * as schema from '@/server/db/schema';
import { assertDevelopment } from '@/server/db/seed/dev-accounts';
import { buildAuthContext } from '@/server/auth/session';
import { labsRepository, type DbExecutor, type UserRow } from '@/server/repositories';
import { borrowingRepository } from '@/server/repositories/borrowing/borrowing';
import { borrowingService } from '@/server/services/borrowing/borrowing-service';
import type { CommandResult } from '@/server/services/shared/command';
import type { ServiceDeps } from '@/server/services/shared/context';

function arg(argv: string[], name: string): string | undefined {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : undefined;
}

/** The development guards, exported for tests. */
export function assertDevActAllowed(env: NodeJS.ProcessEnv = process.env): void {
  assertDevelopment(env);
  if (env.ALLOW_DEV_SEED !== '1')
    throw new Error('Refused: set ALLOW_DEV_SEED=1 to confirm this is a development database.');
  if ((env.APP_ORIGIN ?? '').startsWith('https://'))
    throw new Error('Refused: APP_ORIGIN is https, which looks like a live deployment.');
}

async function contextOf(db: DbExecutor, user: UserRow | undefined, role: UserRow['role']) {
  if (!user || user.role !== role)
    throw new Error(`No ${role === 'STUDENT' ? 'student' : 'Instructor'} found for that.`);
  if (user.status !== 'ACTIVE') throw new Error(`${user.name}'s account is deactivated.`);
  return buildAuthContext(db, user, 'dev-cli', `dev-cli-${randomUUID()}`);
}

function report<T>(r: CommandResult<T>, success: (data: T) => string) {
  if (!r.ok) throw new Error(`${r.error.message}${r.error.action ? ` ${r.error.action}` : ''}`);
  console.log(success(r.data));
}

async function requestOrFail(db: DbExecutor, id: string | undefined) {
  if (!id) throw new Error('Give the student request id.');
  const req = await borrowingRepository.findRequest(db, id);
  if (!req) throw new Error('No student request has that id.');
  return req;
}

export async function runDevAct(deps: ServiceDeps, argv: string[]): Promise<void> {
  const db = deps.db;
  const [command, target] = argv;
  switch (command) {
    case 'list': {
      const labName = arg(argv, 'lab');
      const labs = await labsRepository.list(db);
      const lab = labName
        ? labs.find((l) => l.name.toLowerCase() === labName.toLowerCase())
        : undefined;
      if (labName && !lab) throw new Error('No lab has that name.');
      const rows = await borrowingRepository.listRequests(db, lab ? { labId: lab.id } : {});
      for (const r of rows)
        console.log(
          `${r.request.id}  ${REQUEST_STATUS_LABEL[r.request.status].padEnd(20)} ${r.labName} · ${r.studentName} (${r.studentNumber ?? '—'}) · ${r.itemName} × ${r.request.quantity}`,
        );
      if (!rows.length) console.log('No student requests.');
      return;
    }
    case 'request': {
      const studentKey = arg(argv, 'student');
      const itemKey = arg(argv, 'item');
      const qty = Number(arg(argv, 'qty') ?? '1');
      const reason = arg(argv, 'reason');
      if (!studentKey || !itemKey || !reason)
        throw new Error(
          'Usage: request --student <studentId> --item <itemId|name> --qty N --reason "…"',
        );
      const student = await borrowingRepository.findStudent(db, studentKey);
      const ctx = await contextOf(db, student, 'STUDENT');
      const scope = ctx.labScope;
      const labId = scope.kind === 'STUDENT_LAB' ? scope.labId : null;
      const candidates = await borrowingRepository.findItems(db, itemKey);
      let itemId: string | undefined;
      for (const c of candidates)
        if (labId && (await borrowingRepository.inLabUnits(db, labId, c.id)) > 0) {
          itemId = c.id;
          break;
        }
      if (!itemId) throw new Error("No item with that id or name is In lab at the student's lab.");
      report(
        await borrowingService.createRequest(
          deps,
          ctx,
          { itemId, quantity: qty, reason },
          randomUUID(),
        ),
        (d) => `Request ${d.requestId} sent by ${student!.name}: Waiting for approval.`,
      );
      return;
    }
    case 'approve':
    case 'reject': {
      const req = await requestOrFail(db, target);
      const as = arg(argv, 'as');
      const lab = await labsRepository.findById(db, req.labId);
      const instructor = as
        ? await borrowingRepository.findStaffByEmailAnyRole(db, as)
        : lab?.instructorId
          ? await borrowingRepository.findUser(db, lab.instructorId)
          : undefined;
      const ctx = await contextOf(db, instructor, 'INSTRUCTOR');
      if (command === 'approve')
        report(
          await borrowingService.approve(deps, ctx, req.id, { version: req.version }, randomUUID()),
          (d) => `Approved by ${instructor!.name}: ${d.reserved} set aside (Reserved for student).`,
        );
      else {
        const note = arg(argv, 'note');
        if (!note) throw new Error('A rejection needs --note "…" that the student can see.');
        report(
          await borrowingService.reject(
            deps,
            ctx,
            req.id,
            { version: req.version, note },
            randomUUID(),
          ),
          () => `Rejected by ${instructor!.name}. Nothing was reserved.`,
        );
      }
      return;
    }
    case 'accept':
    case 'return': {
      const req = await requestOrFail(db, target);
      const student = await borrowingRepository.findUser(db, req.studentId);
      const ctx = await contextOf(db, student, 'STUDENT');
      if (command === 'accept')
        report(
          await borrowingService.studentAccept(deps, ctx, req.id, {}, randomUUID()),
          (d) =>
            `${student!.name} accepted ${d.quantity}: now With student, and the student is responsible.`,
        );
      else
        report(
          await borrowingService.startReturn(deps, ctx, req.id, {}, randomUUID()),
          (d) =>
            `${student!.name} returned ${d.quantity}: now Returned, waiting for the Lab Manager's check.`,
        );
      return;
    }
    default:
      throw new Error('Unknown command. Use list, request, approve, reject, accept or return.');
  }
}

async function main(): Promise<void> {
  assertDevActAllowed();
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is required.');
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema }) as unknown as DbExecutor;
  try {
    await runDevAct({ db }, process.argv.slice(2));
  } finally {
    await pool.end();
  }
}

// Run only as a script (tests import the functions above).
if (process.argv[1] && /act-cli\.[cm]?[jt]s$/.test(process.argv[1]))
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
