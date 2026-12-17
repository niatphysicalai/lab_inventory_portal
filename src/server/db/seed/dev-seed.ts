/**
 * DEVELOPMENT SEED ONLY. Loads the fictional fixtures (src/mocks/fixtures.ts: five demo campus labs (D-029), staff, stock in all
 * nine statuses, shipments, transfers, audits, day-end, history) into PostgreSQL inside ONE transaction, so every
 * constraint and the commit-time quantity-conservation check apply to the whole data set.
 * Never run against production: the CLI refuses NODE_ENV=production.
 */
import { count, eq } from 'drizzle-orm';
import {
  alerts,
  allocations,
  auditLines,
  audits,
  centralRequestLines,
  centralRequests,
  checklistItems,
  checklistVersions,
  dayEndRecords,
  historyLines,
  items,
  labs,
  photos,
  problems,
  shipmentLines,
  shipments,
  studentRequests,
  transferRequestLines,
  transferRequests,
  users,
} from '@/server/db/schema';
import type { DbExecutor } from '@/server/repositories/types';
import { createMockDb, MOCK_CM_EMAIL } from '@/mocks/fixtures';
import { samplePhotoAsset } from '@/server/db/seed/sample-photos';

const d = (iso: string | null | undefined) => (iso ? new Date(iso) : null);
const dd = (iso: string) => new Date(iso);
/** A record without its nested `lines` (they go into their own table). */
function withoutLines<T extends { lines: unknown }>(record: T): Omit<T, 'lines'> {
  const copy: Partial<T> = { ...record };
  delete copy.lines;
  return copy as Omit<T, 'lines'>;
}

export interface SeedResult {
  labs: number;
  users: number;
  items: number;
  allocations: number;
  historyLines: number;
  photos: number;
  centralManagerEmail: string;
  /** Lab Manager sign-ins, one per campus (development only). */
  labManagerEmails: { lab: string; email: string }[];
}

/** Inserts the fixtures. Refuses if the database already has people in it. */
export async function seedDevelopmentData(
  db: DbExecutor,
  options: { centralManagerPasswordHash: string; studentPasswordHash?: string },
): Promise<SeedResult> {
  const [existing] = await db.select({ n: count() }).from(users);
  if ((existing?.n ?? 0) > 0) {
    throw new Error(
      'The database already contains data. The development seed only runs on an empty database.',
    );
  }
  const f = createMockDb(Date.now());
  const chunk = <T>(rows: T[], size = 500): T[][] =>
    Array.from({ length: Math.ceil(rows.length / size) }, (_, i) =>
      rows.slice(i * size, i * size + size),
    );

  await db.transaction(async (tx) => {
    let seq = 1;
    const assignedUsers = f.users.map((u) => {
      const niatId =
        u.niatId ??
        (u.role === 'CENTRAL_MANAGER' ? '0' : `N24H01B${String(seq++).padStart(4, '0')}`);
      return { ...u, niatId };
    });
    for (const part of chunk(assignedUsers)) {
      await tx.insert(users).values(
        part.map((u) => ({
          id: u.id,
          role: u.role,
          name: u.name,
          niatId: u.niatId,
          email: u.email,
          status: u.status,
          // D-030: every fictional staff account (Central Manager, Lab Managers, Instructors) gets the one
          // development password so each role can sign in locally. Students get the initial password and are prompted at first sign-in.
          passwordHash:
            u.role === 'STUDENT'
              ? (options.studentPasswordHash ?? null)
              : options.centralManagerPasswordHash,
          mustChangePassword:
            u.role === 'STUDENT' ? !!options.studentPasswordHash : (u.mustChangePassword ?? false),
          ssoSubject: u.ssoSubject ?? null,
          studentId: u.role === 'STUDENT' ? u.niatId : (u.studentId ?? null),
          collegeId: u.collegeId ?? null,
          collegeName: u.collegeName ?? null,
          createdAt: dd(u.createdAt),
          deactivatedAt: d(u.deactivatedAt),
          version: u.version,
        })),
      );
    }
    await tx.insert(labs).values(
      f.labs.map((l) => ({
        ...l,
        createdAt: dd(l.createdAt),
        closingStartedAt: d(l.closingStartedAt),
        deactivatedAt: d(l.deactivatedAt),
      })),
    );
    for (const part of chunk(f.items)) {
      await tx.insert(items).values(part.map((i) => ({ ...i, createdAt: dd(i.createdAt) })));
    }
    // Photos before shipment lines (flag photos) and history lines.
    // Use real SHA-256 and byte length from the bundled sample evidence JPEGs so metadata matches storage.
    for (const part of chunk(f.photos)) {
      await tx.insert(photos).values(
        part.map((p) => {
          const asset = samplePhotoAsset(p.step);
          return {
            ...p,
            sha256: asset.sha256,
            sizeBytes: asset.sizeBytes,
            contentType: asset.contentType,
            createdAt: dd(p.createdAt),
          };
        }),
      );
    }
    if (f.studentRequests.length) {
      await tx.insert(studentRequests).values(
        f.studentRequests.map((r) => ({
          ...r,
          createdAt: dd(r.createdAt),
          decidedAt: d(r.decidedAt),
        })),
      );
    }
    // shipments.transfer_request_id and shipments.central_request_id are DEFERRABLE, so shipments can go in
    // before the requests that point back at them (D-030: a LAB_TO_CENTRAL shipment must name its request).
    const centralRequestOf = new Map(
      f.centralRequests
        .filter((r) => r.resultingShipmentId)
        .map((r) => [r.resultingShipmentId as string, r.id]),
    );
    await tx.insert(shipments).values(
      f.shipments.map(withoutLines).map((s) => ({
        ...s,
        centralRequestId: centralRequestOf.get(s.id) ?? null,
        createdAt: dd(s.createdAt),
        shippedAt: d(s.shippedAt),
        completedAt: d(s.completedAt),
      })),
    );
    if (f.centralRequests.length) {
      await tx.insert(centralRequests).values(
        f.centralRequests.map(withoutLines).map((r) => ({
          ...r,
          createdAt: dd(r.createdAt),
          actionedAt: d(r.actionedAt),
        })),
      );
      await tx.insert(centralRequestLines).values(
        f.centralRequests.flatMap((r) =>
          r.lines.map((l) => ({
            centralRequestId: r.id,
            itemId: l.itemId,
            quantity: l.quantity,
          })),
        ),
      );
    }
    await tx.insert(transferRequests).values(
      f.transferRequests.map(withoutLines).map((r) => ({
        ...r,
        createdAt: dd(r.createdAt),
        decidedAt: d(r.decidedAt),
      })),
    );
    await tx.insert(transferRequestLines).values(
      f.transferRequests.flatMap((r) =>
        r.lines.map((l, i) => ({
          transferRequestId: r.id,
          position: i + 1,
          description: l.description,
          itemId: l.itemId,
          quantity: l.quantity,
        })),
      ),
    );
    for (const part of chunk(f.allocations)) {
      await tx.insert(allocations).values(part.map((a) => ({ ...a, updatedAt: dd(a.updatedAt) })));
    }
    await tx
      .insert(shipmentLines)
      .values(
        f.shipments.flatMap((s) => s.lines.map((l) => ({ ...l, receivedAt: d(l.receivedAt) }))),
      );
    // Audit lines can only be added before submission (trigger), so audits go in open and are submitted after.
    await tx
      .insert(audits)
      .values(f.audits.map((a) => ({ ...a, submittedById: null, submittedAt: null, version: 1 })));
    for (const part of chunk(f.auditLines)) {
      await tx.insert(auditLines).values(part);
    }
    for (const a of f.audits) {
      if (!a.submittedAt) continue;
      await tx
        .update(audits)
        .set({ submittedById: a.submittedById, submittedAt: dd(a.submittedAt), version: 2 })
        .where(eq(audits.id, a.id));
    }
    for (const part of chunk(f.history)) {
      await tx
        .insert(historyLines)
        .values(part.map((h) => ({ ...h, occurredAt: dd(h.occurredAt) })));
    }
    await tx
      .insert(problems)
      .values(f.problems.map((p) => ({ ...p, reportedAt: dd(p.reportedAt) })));
    for (const v of f.checklists) {
      await tx.insert(checklistVersions).values({
        id: v.id,
        effectiveFrom: v.effectiveFrom,
        createdById: v.createdById,
        createdAt: dd(v.createdAt),
      });
      await tx
        .insert(checklistItems)
        .values(
          v.items.map((i) => ({ id: i.id, versionId: v.id, position: i.position, label: i.label })),
        );
    }
    for (const part of chunk(f.dayEnd)) {
      await tx.insert(dayEndRecords).values(part.map((r) => ({ ...r, closedAt: dd(r.closedAt) })));
    }
    await tx.insert(alerts).values(
      f.alerts.map((a) => ({
        id: a.id,
        recipientId: a.recipientId,
        type: a.type,
        subjectType: a.subjectType,
        subjectId: a.subjectId,
        createdAt: dd(a.createdAt),
      })),
    );
  });

  return {
    labs: f.labs.length,
    users: f.users.length,
    items: f.items.length,
    allocations: f.allocations.length,
    historyLines: f.history.length,
    photos: f.photos.length,
    centralManagerEmail: MOCK_CM_EMAIL,
    labManagerEmails: f.labs
      .map((l) => ({
        lab: l.name,
        email: f.users.find((u) => u.id === l.labAssociateId)?.email ?? '',
      }))
      .filter((x) => x.email),
  };
}
