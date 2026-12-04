/**
 * Writes an import plan into the portal database in ONE transaction (D-031). Uses the existing repositories and every
 * database rule (quantity conservation, holder rules, append-only history). If anything fails, nothing is written.
 *
 * What is written, per product: one item created With Central Manager in the Central Store (one STOCK_CREATED
 * history line), then each source line's quantity moved onto that campus's opening-balance shipment as In transit,
 * Central Manager responsible (one SHIPMENT_SENT history line each, carrying the source facts as its note).
 * The campus Lab Manager later confirms the real count with the normal receipt: accept, or flag missing/damaged.
 *
 * Refuses: no active Central Manager; demonstration accounts present (mock data must not mix with real data);
 * the same workbook already imported; a lab name that already exists.
 */
import { createHash, randomUUID } from 'node:crypto';
import { and, count, eq, like, sql } from 'drizzle-orm';
import { items, labs, users } from '@/server/db/schema';
import {
  allocationsRepository,
  historyRepository,
  itemsRepository,
  labsRepository,
  shipmentsRepository,
  type DbExecutor,
} from '@/server/repositories';
import type { ImportPlan } from '@/server/import/workbook/university-inventory';

export interface ApplyResult {
  batch: string;
  labsCreated: number;
  itemsCreated: number;
  shipmentsCreated: number;
  linesMoved: number;
  units: number;
}

export function batchIdOf(workbookBytes: Buffer): string {
  return createHash('sha256').update(workbookBytes).digest('hex').slice(0, 16);
}

/** Read-only checks; returns the problems that stop an import (empty = ok) and the Central Manager id. */
export async function preflight(
  db: DbExecutor,
  plan: ImportPlan,
  batch: string,
): Promise<{ problems: string[]; centralManagerId: string | null }> {
  const problems: string[] = [];
  const cms = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.role, 'CENTRAL_MANAGER'), eq(users.status, 'ACTIVE')));
  if (cms.length !== 1)
    problems.push(
      cms.length === 0
        ? 'No active Central Manager account. Create it first with `npm run bootstrap:cm`.'
        : 'More than one active Central Manager.',
    );
  const [demo] = await db
    .select({ n: count() })
    .from(users)
    .where(like(users.email, '%@example.org'));
  if ((demo?.n ?? 0) > 0)
    problems.push(
      'This database contains demonstration accounts (…@example.org). Import real data only into a fresh database: migrate, create the Central Manager, then import.',
    );
  const [done] = await db
    .select({ n: count() })
    .from(items)
    .where(sql`${items.extra}->>'importBatch' = ${batch}`);
  if ((done?.n ?? 0) > 0)
    problems.push(`This workbook (batch ${batch}) has already been imported.`);
  const existing = await db.select({ name: labs.name, collegeName: labs.collegeName }).from(labs);
  const taken = new Set(
    existing.flatMap((l) => [l.name.trim().toLowerCase(), l.collegeName.trim().toLowerCase()]),
  );
  for (const l of plan.labs)
    if (taken.has(l.name.toLowerCase()) || taken.has(l.collegeName.toLowerCase()))
      problems.push(`A lab named "${l.name}" (or its college) already exists.`);
  const names = new Set<string>();
  for (const l of plan.labs) {
    const k = l.collegeName.toLowerCase();
    if (names.has(k))
      problems.push(`Two campuses in the plan share the college name "${l.collegeName}".`);
    names.add(k);
  }
  return { problems, centralManagerId: cms.length === 1 ? cms[0]!.id : null };
}

const clip = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1)}…`);

export async function applyPlan(
  db: DbExecutor,
  plan: ImportPlan,
  opts: { batch: string; sourceLabel: string; now?: Date },
): Promise<ApplyResult> {
  const { problems, centralManagerId } = await preflight(db, plan, opts.batch);
  if (problems.length) throw new Error(`Import refused:\n- ${problems.join('\n- ')}`);
  const cm = centralManagerId!;
  const now = opts.now ?? new Date();
  const correlationId = randomUUID();

  return db.transaction(async (tx) => {
    // 1. Labs (SSO college mapping stays pending unless a confirmed key was given).
    const labIdBySheet = new Map<string, string>();
    for (const l of plan.labs) {
      const row = await labsRepository.insert(tx, {
        name: l.name,
        collegeName: l.collegeName,
        location: l.location,
        collegeKey: l.collegeKey,
      });
      labIdBySheet.set(l.sheet, row.id);
    }
    // 2. One opening-balance shipment per campus, In transit, Central Manager responsible until accepted.
    const shipmentBySheet = new Map<string, string>();
    for (const l of plan.labs) {
      const { shipment } = await shipmentsRepository.insert(
        tx,
        {
          kind: 'CENTRAL_TO_LAB',
          state: 'IN_TRANSIT',
          fromLabId: null,
          toLabId: labIdBySheet.get(l.sheet)!,
          createdById: cm,
          senderId: cm,
          createdAt: now,
          shippedAt: now,
          note: clip(
            `Opening balance imported from ${opts.sourceLabel} (batch ${opts.batch}). Quantities are as dispatched in the register, not verified counts: accept what is present and flag anything missing or damaged.`,
            500,
          ),
        },
        [],
      );
      shipmentBySheet.set(l.sheet, shipment.id);
    }
    // 3. Items and their moves.
    let linesMoved = 0;
    for (const p of plan.products) {
      const productLines = plan.lines.filter((x) => x.productKey === p.key);
      const total = productLines.reduce((s, x) => s + x.quantity, 0);
      if (total !== p.totalQuantity) throw new Error(`Internal check failed for "${p.name}".`);
      const extra: Record<string, string> = {
        importBatch: opts.batch,
        importSource: opts.sourceLabel,
        costUnknown: p.costKnown ? 'false' : 'true',
      };
      if (p.categories.length) extra.categories = clip(p.categories.join(' | '), 500);
      if (p.productLinks.length) extra.productLinks = clip(p.productLinks.join(' | '), 2000);
      if (p.sourceNames.length > 1) extra.sourceNames = clip(p.sourceNames.join(' | '), 1000);
      const { item, allocation } = await itemsRepository.insertWithAllocation(
        tx,
        {
          name: clip(p.name, 200),
          unitCostPaise: p.unitCostPaise,
          serialOrTag: null,
          createdById: cm,
          totalQuantity: total,
          extra,
        },
        {
          status: 'WITH_CENTRAL_MANAGER',
          responsibleUserId: cm,
          labId: null,
          destinationLabId: null,
          shipmentId: null,
          studentRequestId: null,
          studentId: null,
        },
      );
      await historyRepository.append(tx, [
        {
          occurredAt: now,
          eventType: 'STOCK_CREATED',
          actorId: cm,
          itemId: item.id,
          allocationId: allocation.id,
          quantity: total,
          fromStatus: null,
          toStatus: 'WITH_CENTRAL_MANAGER',
          fromResponsibleId: null,
          toResponsibleId: cm,
          note: `Opening balance imported from ${opts.sourceLabel} (batch ${opts.batch}).`,
          correlationId,
        },
      ]);
      let current = allocation;
      for (const line of productLines) {
        const labId = labIdBySheet.get(line.sheet)!;
        const shipmentId = shipmentBySheet.get(line.sheet)!;
        const { moved, remainder } = await allocationsRepository.moveQuantity(tx, {
          allocationId: current.id,
          expectedVersion: current.version,
          quantity: line.quantity,
          to: {
            status: 'IN_TRANSIT',
            responsibleUserId: cm,
            labId: null,
            destinationLabId: labId,
            shipmentId,
            studentRequestId: null,
            studentId: null,
          },
        });
        await shipmentsRepository.addLines(tx, shipmentId, [
          { itemId: item.id, allocationId: moved.id, quantitySent: line.quantity },
        ]);
        await historyRepository.append(tx, [
          {
            occurredAt: now,
            eventType: 'SHIPMENT_SENT',
            actorId: cm,
            itemId: item.id,
            allocationId: moved.id,
            quantity: line.quantity,
            fromStatus: 'WITH_CENTRAL_MANAGER',
            toStatus: 'IN_TRANSIT',
            fromResponsibleId: cm,
            toResponsibleId: cm,
            fromLabId: null,
            toLabId: labId,
            shipmentId,
            note: clip(line.note, 2000),
            correlationId,
          },
        ]);
        linesMoved++;
        if (remainder) current = remainder;
      }
    }
    return {
      batch: opts.batch,
      labsCreated: plan.labs.length,
      itemsCreated: plan.products.length,
      shipmentsCreated: plan.labs.length,
      linesMoved,
      units: plan.totals.units,
    };
  });
}
