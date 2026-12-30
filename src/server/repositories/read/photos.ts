/**
 * Which labs a photo belongs to, for authorized photo retrieval (API_CONTRACTS §9.11: a photo is readable when
 * it is referenced by a record the caller may read). Read-only. Added in the API/auth phase (see HANDOFF).
 */
import { sql } from 'drizzle-orm';
import type { DbExecutor } from '@/server/repositories/types';

export async function photoLabIds(db: DbExecutor, photoId: string): Promise<string[]> {
  const result = await db.execute<{ lab_id: string | null }>(sql`
    select h.from_lab_id as lab_id from history_lines h where h.photo_id = ${photoId}
    union select h.to_lab_id from history_lines h where h.photo_id = ${photoId}
    union select r.lab_id from return_photos p join student_requests r on r.id=p.student_request_id where p.photo_id=${photoId}
    union select s.from_lab_id from shipment_lines l join shipments s on s.id = l.shipment_id where l.flag_photo_id = ${photoId}
    union select s.to_lab_id from shipment_lines l join shipments s on s.id = l.shipment_id where l.flag_photo_id = ${photoId}
    union select a.lab_id from audit_lines l join audits a on a.id = l.audit_id where l.photo_id = ${photoId}
    union select p.lab_id from problems p where p.photo_id = ${photoId}
  `);
  const rows = (result as unknown as { rows: { lab_id: string | null }[] }).rows;
  return rows.map((r) => r.lab_id).filter((x): x is string => !!x);
}

/** How many records already reference a photo as evidence (a photo is attached once, security audit S9). */
export async function photoReferenceCount(db: DbExecutor, photoId: string): Promise<number> {
  const result = await db.execute<{ n: number }>(sql`
    select (
      (select count(*) from return_photos where photo_id=${photoId}) +
      (select count(*) from history_lines where photo_id = ${photoId}) +
      (select count(*) from shipment_lines where flag_photo_id = ${photoId}) +
      (select count(*) from audit_lines where photo_id = ${photoId}) +
      (select count(*) from problems where photo_id = ${photoId})
    )::int as n
  `);
  return (result as unknown as { rows: { n: number }[] }).rows[0]?.n ?? 0;
}
