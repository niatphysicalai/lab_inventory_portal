/**
 * MOCK DATA ONLY — in-memory tables shaped like the approved entities (src/contracts/domain/entities.ts).
 * Nothing here is persisted. It resets whenever the server process restarts.
 * Never imported by UI components (ESLint-enforced); used only by src/data-access/server.ts.
 */
import type {
  Alert,
  Allocation,
  Audit,
  AuditLine,
  ChecklistVersion,
  DayEndRecord,
  HistoryLine,
  Item,
  Lab,
  Photo,
  Problem,
  Shipment,
  StudentRequest,
  TransferRequest,
  UUID,
  User,
} from '@/contracts';

export interface MockAlert extends Alert {
  message: string;
  labId: UUID | null;
  href: string;
}

export interface MockDb {
  users: User[];
  /** Mock-only sign-in secrets (plain text, fictional). */
  passwords: Map<UUID, string>;
  sessions: Map<string, UUID>;
  labs: Lab[];
  items: Item[];
  allocations: Allocation[];
  history: HistoryLine[];
  photos: Photo[];
  shipments: Shipment[];
  transferRequests: TransferRequest[];
  studentRequests: StudentRequest[];
  problems: Problem[];
  audits: Audit[];
  auditLines: AuditLine[];
  checklists: ChecklistVersion[];
  dayEnd: DayEndRecord[];
  alerts: MockAlert[];
  idempotency: Map<string, { hash: string; result: unknown }>;
  /** Monotonic counter for new mock ids. */
  seq: number;
}

/* ---------- ids & time ---------- */

const KIND_PREFIX = {
  user: 'a1000000',
  lab: 'a2000000',
  item: 'a3000000',
  alloc: 'a4000000',
  hist: 'a5000000',
  photo: 'a6000000',
  ship: 'a7000000',
  line: 'a8000000',
  treq: 'a9000000',
  sreq: 'aa000000',
  prob: 'ab000000',
  audit: 'ac000000',
  aline: 'ad000000',
  check: 'ae000000',
  citem: 'af000000',
  dayend: 'b0000000',
  alert: 'b1000000',
  corr: 'b2000000',
} as const;
export type IdKind = keyof typeof KIND_PREFIX;

/** Deterministic, RFC-4122-shaped (version 4, variant 8) ids so contract UUID validation accepts them. */
export function mockId(kind: IdKind, n: number): UUID {
  return `${KIND_PREFIX[kind]}-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;
}

export function nextId(db: MockDb, kind: IdKind): UUID {
  db.seq += 1;
  return mockId(kind, 0x100000 + db.seq);
}

const IST_OFFSET_MS = 330 * 60 * 1000;

/** Today's calendar date in Asia/Kolkata (TD-09). */
export function todayIst(now = Date.now()): string {
  return new Date(now + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** ISO UTC timestamp for `daysAgo` days before today at hh:mm IST. */
export function istDateTime(daysAgo: number, hh: number, mm = 0, now = Date.now()): string {
  const [y, m, d] = todayIst(now).split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d - daysAgo, hh, mm) - IST_OFFSET_MS).toISOString();
}

export function istDate(daysAgo: number, now = Date.now()): string {
  return istDateTime(daysAgo, 12, 0, now).slice(0, 10);
}

/** Throwing index access for fixture tables (noUncheckedIndexedAccess). */
export function at<T>(list: readonly T[], index: number): T {
  const value = list[index];
  if (value === undefined) throw new Error(`Mock fixture index ${index} out of range`);
  return value;
}

/* ---------- singleton ---------- */

const globalKey = Symbol.for('lab-portal.mock-db');
type GlobalWithDb = typeof globalThis & { [globalKey]?: MockDb };

export function getMockDb(create: () => MockDb): MockDb {
  const g = globalThis as GlobalWithDb;
  g[globalKey] ??= create();
  return g[globalKey];
}

export function resetMockDb(create: () => MockDb): MockDb {
  const g = globalThis as GlobalWithDb;
  g[globalKey] = create();
  return g[globalKey];
}
