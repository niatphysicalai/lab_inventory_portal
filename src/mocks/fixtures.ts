/**
 * MOCK DATA ONLY — deterministic fictional fixtures. Every name, college and email is invented.
 * Shapes follow src/contracts/domain/entities.ts exactly. See docs/frontend/MOCK_DATA_CONTRACT.md.
 *
 * D-029 (7): five fictional demonstration campuses — Hyderabad, Bengaluru, Chennai, Pune and Jaipur — plus the
 * Central Store, which is not a lab. These are demo data, not real NxtWave locations. Used by the development
 * seed (src/server/db/seed/dev-seed.ts) and by the mock data source in tests; never by the running app's pages.
 *
 * Every allocation reaches its status only through approved transitions, and each change has exactly one history
 * line. Item totals equal the sum of their allocations (the seed's commit-time conservation check enforces it).
 * Timestamps are relative to `now` (IST calendar days), so "today" and "yesterday" always have activity.
 *
 * Not represented: a hand-back in transit. A hand-back can only be shipped by the Lab Associate of a Closing lab
 * (T-08), and all five demo campuses are Active, so a hand-back here would be an impossible state.
 */
import type {
  Allocation,
  HistoryEventType,
  HistoryLine,
  InventoryStatus,
  Item,
  Lab,
  Photo,
  PhotoStep,
  Shipment,
  ShipmentLine,
  UUID,
  User,
} from '@/contracts';
import { at, istDate, istDateTime, mockId, type MockAlert, type MockDb } from '@/mocks/db';
import type { ShipmentSummaryView } from '@/data-access/views';
import { withProgress, type CentralRequestProgressView } from '@/data-access/views-lm-movement';

/** Mock sign-in for the fictional Central Manager. Shown on the sign-in page in mock mode only. */
export const MOCK_CM_EMAIL = 'anjali.menon@example.org';
export const MOCK_CM_PASSWORD = 'mock-password-123';

/** The five fictional demonstration campuses (D-029). Index order is used by the scenarios below. */
const LAB_SEED: [city: string, area: string, college: string, code: string][] = [
  ['Hyderabad', 'Gachibowli', 'Deccan Institute of Technology', 'DIT-HYD'],
  ['Bengaluru', 'Whitefield', 'Kaveri College of Engineering', 'KCE-BLR'],
  ['Chennai', 'Guindy', 'Coromandel Institute of Science', 'CIS-CHN'],
  ['Pune', 'Hinjewadi', 'Sahyadri Institute of Technology', 'SIT-PUN'],
  ['Jaipur', 'Malviya Nagar', 'Aravalli Institute of Technology', 'AIT-JAI'],
];
export const MOCK_LAB_COUNT = LAB_SEED.length;
export const MOCK_LAB_NAMES = LAB_SEED.map(([city]) => `${city} Lab`);
const HYD = 0;
const BLR = 1;
const CHN = 2;
const PUN = 3;
const JAI = 4;

const FIRST = [
  'Aarav',
  'Meena',
  'Ravi',
  'Lakshmi',
  'Arjun',
  'Pooja',
  'Imran',
  'Kavya',
  'Rahul',
  'Divya',
  'Sanjay',
  'Neha',
  'Vikram',
  'Ananya',
  'Farhan',
  'Priya',
  'Karthik',
  'Sneha',
  'Rohit',
  'Aditi',
  'Manoj',
  'Ishita',
  'Deepak',
  'Swati',
  'Nikhil',
  'Fatima',
  'Harish',
  'Rekha',
];
const LAST = [
  'Iyer',
  'Kumar',
  'Narayanan',
  'Shetty',
  'Sharma',
  'Khan',
  'Reddy',
  'Verma',
  'Pillai',
  'Rao',
  'Gupta',
  'Das',
  'Joshi',
  'Nair',
  'Patel',
  'Bose',
  'Mishra',
  'Kulkarni',
  'Fernandes',
  'Bhat',
  'Sinha',
  'Desai',
  'Hegde',
];

/**
 * Quantity-tracked products: [name, ₹ unit cost, Central Store units, In lab units per campus (HYD..JAI)].
 * Further allocations (student loans, shipments, transfers, flags) are added by the scenarios.
 */
const BULK: [name: string, rupees: number, central: number, inLab: number[]][] = [
  ['Arduino Uno R4', 1950, 40, [20, 15, 12, 8, 5]],
  ['Servo motor SG90', 180, 60, [30, 25, 20, 15, 10]],
  ['Ultrasonic sensor HC-SR04', 120, 45, [12, 10, 8, 6, 8]],
  ['Motor driver L298N', 260, 30, [8, 6, 6, 10, 4]],
  ['Jumper wires (pack of 40)', 90, 80, [25, 20, 20, 15, 15]],
  ['Breadboard 830-point', 140, 50, [15, 12, 10, 10, 8]],
  ['Li-ion battery 18650', 320, 40, [10, 10, 8, 6, 6]],
  ['IR obstacle sensor', 60, 70, [20, 15, 15, 10, 10]],
  ['DC geared motor 300 RPM', 210, 35, [12, 10, 10, 8, 6]],
  ['ESP32 DevKit', 650, 25, [6, 6, 4, 4, 3]],
  ['Robot chassis kit 2WD', 980, 12, [4, 4, 3, 3, 2]],
  ['IMU sensor MPU-6050', 240, 20, [5, 5, 4, 3, 3]],
];
const B = {
  arduino: 0,
  servo: 1,
  ultrasonic: 2,
  motorDriver: 3,
  jumper: 4,
  esp32: 9,
  imu: 11,
} as const;

/** Serialized products (one item per physical unit, quantity 1, unique serial or tag). */
const SERIAL: [name: string, rupees: number, prefix: string][] = [
  ['Raspberry Pi 5 (8 GB)', 8450, 'RPI5'],
  ['Jetson Orin Nano', 24500, 'JON'],
  ['LiDAR sensor RPLidar A1', 9200, 'LDR'],
  ['Robotic arm kit 6-DOF', 18500, 'ARM6'],
  ['Depth camera', 15800, 'DCAM'],
  ['Soldering station', 4200, 'SOLD'],
];
const S = { rpi: 0, jetson: 1, lidar: 2, arm: 3, depthCam: 4, soldering: 5 } as const;

const CHECKLIST_V1 = [
  'Count high-value items on display',
  'Return borrowed tools to the cabinet',
  'Switch off soldering stations',
  'Lock the components cabinet',
  'Lights and fans off',
];
const CHECKLIST_V2 = [
  'Count high-value items on display',
  'Return borrowed tools to the cabinet',
  'Switch off soldering stations',
  'Charge batteries on the charging rack',
  'Lock the components cabinet',
  'Lights and fans off',
];

/** Small deterministic PRNG so fixtures are identical on every start. */
function prng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const noShipLine = {
  quantityAccepted: 0,
  quantityFlagged: 0,
  receivedById: null,
  receivedAt: null,
  flagReason: null,
  flagNote: null,
  flagPhotoId: null,
} as const;

/** D-030: a Central Manager request to a campus (fixture shape; the seed inserts header and lines). */
export interface MockCentralRequest {
  id: UUID;
  labId: UUID;
  requestedById: UUID;
  reason: string;
  instructions: string | null;
  state: 'WAITING' | 'ACTIONED';
  shortfallNote: string | null;
  actionedById: UUID | null;
  actionedAt: string | null;
  resultingShipmentId: UUID | null;
  createdAt: string;
  version: number;
  lines: { itemId: UUID; quantity: number }[];
}

/** The fixture database: the mock tables plus D-030 Central Manager requests. */
export type FixtureDb = MockDb & { centralRequests: MockCentralRequest[] };

export function createMockDb(now = Date.now()): FixtureDb {
  const rand = prng(20261201);
  const int = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1));
  /** hh:mm IST `daysAgo` days ago; never later than one minute before `now` (seed time). */
  const dt = (daysAgo: number, hh: number, mm = 0) => {
    const iso = istDateTime(daysAgo, hh, mm, now);
    return Date.parse(iso) < now ? iso : new Date(now - 60_000).toISOString();
  };
  const n = { user: 0, item: 0, alloc: 0, hist: 0, photo: 0, ship: 0, line: 0, sreq: 0 };
  const next = (k: keyof typeof n) => (n[k] += 1);

  const db: MockDb = {
    users: [],
    passwords: new Map(),
    sessions: new Map(),
    labs: [],
    items: [],
    allocations: [],
    history: [],
    photos: [],
    shipments: [],
    transferRequests: [],
    studentRequests: [],
    problems: [],
    audits: [],
    auditLines: [],
    checklists: [],
    dayEnd: [],
    alerts: [],
    idempotency: new Map(),
    seq: 0,
  };

  /* ---------- people ---------- */
  let nameIndex = 0;
  const personName = () => {
    const i = nameIndex++;
    return `${at(FIRST, i % FIRST.length)} ${at(LAST, (i * 7 + 3) % LAST.length)}`;
  };
  const emailOf = (name: string) =>
    `${name
      .toLowerCase()
      .replace(/[^a-z ]/g, '')
      .replace(/ /g, '.')}@example.org`;
  const addUser = (
    u: Omit<User, 'id' | 'createdAt' | 'deactivatedAt' | 'version'>,
    daysAgo = 120,
  ) => {
    const user: User = {
      id: mockId('user', next('user')),
      createdAt: dt(daysAgo, 10),
      deactivatedAt: u.status === 'DEACTIVATED' ? dt(40, 17) : null,
      version: u.status === 'DEACTIVATED' ? 2 : 1,
      ...u,
    };
    db.users.push(user);
    return user;
  };

  const cm = addUser({
    role: 'CENTRAL_MANAGER',
    name: 'Anjali Menon',
    email: MOCK_CM_EMAIL,
    status: 'ACTIVE',
    mustChangePassword: false,
  });
  db.passwords.set(cm.id, MOCK_CM_PASSWORD);

  // Two Instructors: the first covers Hyderabad, Bengaluru and Chennai; the second Pune and Jaipur.
  const instructors: User[] = [0, 1].map(() => {
    const name = `Dr. ${personName()}`;
    return addUser({
      role: 'INSTRUCTOR',
      name,
      email: emailOf(name.replace('Dr. ', '')),
      status: 'ACTIVE',
    });
  });

  /* ---------- labs (all Active, each with a Lab Associate) ---------- */
  const labAssociates: User[] = [];
  LAB_SEED.forEach(([city, area, college, code], i) => {
    const name = personName();
    const la = addUser({
      role: 'LAB_ASSOCIATE',
      name,
      email: emailOf(name),
      status: 'ACTIVE',
      mustChangePassword: false,
    });
    labAssociates.push(la);
    db.labs.push({
      id: mockId('lab', i + 1),
      name: `${city} Lab`,
      location: `${area}, ${city}`,
      collegeKey: code,
      collegeName: college,
      lifecycle: 'ACTIVE',
      labAssociateId: la.id,
      instructorId: at(instructors, i < 3 ? 0 : 1).id,
      createdAt: dt(150 - i * 5, 11),
      closingStartedAt: null,
      deactivatedAt: null,
      version: 2,
    });
  });
  {
    // An unassigned Lab Associate available for replacements, and a former one whose account is deactivated.
    const spare = personName();
    addUser(
      {
        role: 'LAB_ASSOCIATE',
        name: spare,
        email: emailOf(spare),
        status: 'ACTIVE',
        mustChangePassword: true,
      },
      5,
    );
    const former = personName();
    addUser({
      role: 'LAB_ASSOCIATE',
      name: former,
      email: emailOf(former),
      status: 'DEACTIVATED',
      mustChangePassword: false,
    });
  }

  const labAt = (i: number) => at(db.labs, i);
  const laAt = (i: number) => at(labAssociates, i);
  const instructorOf = (lab: Lab) => db.users.find((u) => u.id === lab.instructorId) ?? null;

  /* ---------- students (three per campus; read-only SSO profiles) ---------- */
  const students: User[][] = db.labs.map((lab, i) =>
    [0, 1, 2].map((s) => {
      const name = personName();
      return addUser(
        {
          role: 'STUDENT',
          name,
          email: `student.${i + 1}.${s + 1}@example.org`,
          status: 'ACTIVE',
          ssoSubject: `mock-sso-${i + 1}-${s + 1}`,
          studentId: `${(lab.collegeKey ?? 'LAB').slice(0, 3)}${2400 + i * 10 + s}`,
          collegeId: lab.collegeKey,
          collegeName: lab.collegeName,
        },
        60,
      );
    }),
  );
  const studentAt = (lab: number, s: number) => at(at(students, lab), s);

  /* ---------- items & allocations ---------- */
  const bulkItems = BULK.map(([name, rupees], i) => {
    const item: Item = {
      id: mockId('item', next('item')),
      name,
      unitCostPaise: rupees * 100,
      serialOrTag: null,
      extra: {
        Category: i < 4 ? 'Controllers and drivers' : 'Components',
        Shelf: `A${(i % 6) + 1}`,
      },
      totalQuantity: 0,
      createdById: cm.id,
      createdAt: dt(140 - i, 11),
      version: 1,
    };
    db.items.push(item);
    return item;
  });
  const bulk = (k: number) => at(bulkItems, k);
  let serialCounter = 0;
  const newSerialItem = (typeIndex: number, createdDaysAgo: number) => {
    const [name, rupees, prefix] = at(SERIAL, typeIndex);
    serialCounter += 1;
    const item: Item = {
      id: mockId('item', next('item')),
      name,
      unitCostPaise: rupees * 100,
      serialOrTag: `${prefix}-${String(serialCounter).padStart(5, '0')}`,
      extra: { Batch: `B-2026-${String((serialCounter % 9) + 2).padStart(2, '0')}` },
      totalQuantity: 0,
      createdById: cm.id,
      createdAt: dt(createdDaysAgo, 11),
      version: 1,
    };
    db.items.push(item);
    return item;
  };

  /** Day (days ago) each allocation reached its current place, so audits only count what was there. */
  const arrived = new Map<UUID, number>();
  type AllocShape = Omit<Allocation, 'id' | 'itemId' | 'updatedAt' | 'version'>;
  const base: Omit<AllocShape, 'quantity' | 'status' | 'responsibleUserId'> = {
    labId: null,
    destinationLabId: null,
    shipmentId: null,
    studentRequestId: null,
    studentId: null,
  };
  const addAlloc = (item: Item, a: AllocShape, updatedDaysAgo: number) => {
    const alloc: Allocation = {
      id: mockId('alloc', next('alloc')),
      itemId: item.id,
      updatedAt: dt(updatedDaysAgo, 15, int(0, 59)),
      version: 1 + int(0, 3),
      ...a,
    };
    item.totalQuantity += a.quantity;
    db.allocations.push(alloc);
    arrived.set(alloc.id, updatedDaysAgo);
    return alloc;
  };

  /* ---------- history helpers ---------- */
  const itemCreated = new Set<UUID>();
  /** STOCK_CREATED lines record the whole quantity created; fixed up once every allocation exists. */
  const creationLines: HistoryLine[] = [];
  const addPhoto = (step: PhotoStep, by: UUID, at_: string): Photo => {
    const p: Photo = {
      id: mockId('photo', next('photo')),
      storageKey: `mock/photos/${n.photo}.jpg`,
      sha256: n.photo.toString(16).padStart(64, '0'),
      contentType: 'image/jpeg',
      sizeBytes: 180_000 + n.photo,
      step,
      uploadedById: by,
      createdAt: at_,
    };
    db.photos.push(p);
    return p;
  };
  type Ev = {
    type: HistoryEventType;
    by: UUID;
    from: InventoryStatus | null;
    to: InventoryStatus | null;
    fromResp: UUID | null;
    toResp: UUID | null;
    fromLab?: UUID | null;
    toLab?: UUID | null;
    note?: string | null;
    photo?: PhotoStep;
    daysAgo: number;
    hh: number;
    mm?: number;
    shipmentId?: UUID | null;
    requestId?: UUID | null;
  };
  const record = (alloc: Allocation, events: Ev[]) => {
    for (const e of events) {
      const occurredAt = dt(e.daysAgo, e.hh, e.mm ?? int(0, 59));
      const photo = e.photo ? addPhoto(e.photo, e.by, occurredAt) : null;
      const line: HistoryLine = {
        id: mockId('hist', next('hist')),
        occurredAt,
        eventType: e.type,
        actorId: e.by,
        itemId: alloc.itemId,
        allocationId: alloc.id,
        quantity: alloc.quantity,
        fromStatus: e.from,
        toStatus: e.to,
        fromResponsibleId: e.fromResp,
        toResponsibleId: e.toResp,
        fromLabId: e.fromLab ?? null,
        toLabId: e.toLab ?? null,
        note: e.note ?? null,
        photoId: photo?.id ?? null,
        shipmentId: e.shipmentId ?? null,
        studentRequestId: e.requestId ?? null,
        auditId: null,
        correlationId: mockId('corr', n.hist),
      };
      db.history.push(line);
      if (e.type === 'STOCK_CREATED') creationLines.push(line);
    }
  };
  const lastHistory = () => at(db.history, db.history.length - 1);
  const createdEvent = (alloc: Allocation, daysAgo: number): Ev[] => {
    if (itemCreated.has(alloc.itemId)) return [];
    itemCreated.add(alloc.itemId);
    return [
      {
        type: 'STOCK_CREATED',
        by: cm.id,
        from: null,
        to: 'WITH_CENTRAL_MANAGER',
        fromResp: null,
        toResp: cm.id,
        daysAgo,
        hh: 11,
      },
    ];
  };
  /** An earlier, completed Central Store shipment that brought this allocation into the lab. */
  const toLabEvents = (alloc: Allocation, labIndex: number, start: number): Ev[] => {
    const lab = labAt(labIndex);
    const la = laAt(labIndex);
    return [
      ...createdEvent(alloc, start + 2),
      {
        type: 'SHIPMENT_SENT',
        by: cm.id,
        from: 'WITH_CENTRAL_MANAGER',
        to: 'IN_TRANSIT',
        fromResp: cm.id,
        toResp: cm.id,
        toLab: lab.id,
        daysAgo: start + 1,
        hh: 15,
      },
      {
        type: 'ACCEPTED',
        by: la.id,
        from: 'IN_TRANSIT',
        to: 'IN_LAB',
        fromResp: cm.id,
        toResp: la.id,
        toLab: lab.id,
        daysAgo: start,
        hh: 11,
      },
    ];
  };

  /* ---------- Central Store ---------- */
  bulkItems.forEach((item, i) => {
    const a = addAlloc(
      item,
      {
        ...base,
        quantity: at(BULK, i)[2],
        status: 'WITH_CENTRAL_MANAGER',
        responsibleUserId: cm.id,
      },
      int(3, 20),
    );
    record(a, createdEvent(a, 140 - i));
  });
  const centralSerial = (type: number, createdDaysAgo: number) => {
    const item = newSerialItem(type, createdDaysAgo);
    const a = addAlloc(
      item,
      { ...base, quantity: 1, status: 'WITH_CENTRAL_MANAGER', responsibleUserId: cm.id },
      createdDaysAgo,
    );
    record(a, createdEvent(a, createdDaysAgo));
    return a;
  };
  centralSerial(S.rpi, 20);
  centralSerial(S.rpi, 20);
  centralSerial(S.jetson, 35);
  centralSerial(S.lidar, 28);
  centralSerial(S.arm, 45);
  // Added to the Central Store yesterday by the Central Manager (Home "yesterday's activity").
  centralSerial(S.depthCam, 1);
  centralSerial(S.soldering, 1);
  centralSerial(S.soldering, 1);

  /* ---------- campus shelves (In lab) ---------- */
  const inLab = (item: Item, labIndex: number, quantity: number, start: number) => {
    const a = addAlloc(
      item,
      {
        ...base,
        quantity,
        status: 'IN_LAB',
        responsibleUserId: laAt(labIndex).id,
        labId: labAt(labIndex).id,
      },
      start,
    );
    record(a, toLabEvents(a, labIndex, start));
    return a;
  };
  db.labs.forEach((_, i) => {
    const start = 30 + i * 3;
    BULK.forEach(([, , , perLab], b) => inLab(bulk(b), i, at(perLab, i), start));
  });

  /* ---------- student borrowing (FR-12/13; Instructor approves, LA hands over, student accepts) ---------- */
  type LoanStatus = 'RESERVED_FOR_STUDENT' | 'HANDED_OVER' | 'WITH_STUDENT' | 'RETURNED' | 'IN_LAB';
  const addStudentRequest = (
    labIndex: number,
    student: User,
    item: Item,
    quantity: number,
    status: 'APPROVED' | 'HANDED_OVER' | 'CLOSED',
    approvedDaysAgo: number,
  ) => {
    const lab = labAt(labIndex);
    const id = mockId('sreq', next('sreq'));
    db.studentRequests.push({
      id,
      studentId: student.id,
      labId: lab.id,
      itemId: item.id,
      quantity,
      reason: 'Needed for the semester robotics project.',
      status,
      instructorId: lab.instructorId,
      decisionNote: null,
      createdAt: dt(approvedDaysAgo + 1, 10),
      decidedAt: dt(approvedDaysAgo, 16),
      version: 2,
    });
    return id;
  };
  const loanEvents = (
    labIndex: number,
    student: User,
    reqId: UUID,
    upTo: LoanStatus,
    approvedDaysAgo: number,
  ): Ev[] => {
    const lab = labAt(labIndex);
    const la = laAt(labIndex);
    const ins = instructorOf(lab);
    const start = approvedDaysAgo;
    const evs: Ev[] = [
      {
        type: 'REQUEST_APPROVED_RESERVED',
        by: ins?.id ?? cm.id,
        from: 'IN_LAB',
        to: 'RESERVED_FOR_STUDENT',
        fromResp: la.id,
        toResp: la.id,
        fromLab: lab.id,
        toLab: lab.id,
        note: `Approved for ${student.name}: semester project.`,
        daysAgo: start,
        hh: 16,
        requestId: reqId,
      },
    ];
    if (upTo === 'RESERVED_FOR_STUDENT') return evs;
    evs.push({
      type: 'HANDED_OVER',
      by: la.id,
      from: 'RESERVED_FOR_STUDENT',
      to: 'HANDED_OVER',
      fromResp: la.id,
      toResp: la.id,
      fromLab: lab.id,
      toLab: lab.id,
      photo: 'HAND_OVER',
      daysAgo: start - 1,
      hh: 10,
      requestId: reqId,
    });
    if (upTo === 'HANDED_OVER') return evs;
    evs.push({
      type: 'STUDENT_ACCEPTED',
      by: student.id,
      from: 'HANDED_OVER',
      to: 'WITH_STUDENT',
      fromResp: la.id,
      toResp: student.id,
      fromLab: lab.id,
      toLab: lab.id,
      daysAgo: start - 1,
      hh: 12,
      requestId: reqId,
    });
    if (upTo === 'WITH_STUDENT') return evs;
    evs.push({
      type: 'RETURN_STARTED',
      by: student.id,
      from: 'WITH_STUDENT',
      to: 'RETURNED',
      fromResp: student.id,
      toResp: student.id,
      fromLab: lab.id,
      toLab: lab.id,
      daysAgo: start - 6,
      hh: 14,
      requestId: reqId,
    });
    if (upTo === 'RETURNED') return evs;
    evs.push({
      type: 'RETURN_ACCEPTED',
      by: la.id,
      from: 'RETURNED',
      to: 'IN_LAB',
      fromResp: student.id,
      toResp: la.id,
      fromLab: lab.id,
      toLab: lab.id,
      photo: 'RETURN',
      daysAgo: start - 6,
      hh: 16,
      requestId: reqId,
    });
    return evs;
  };
  /**
   * A separate allocation borrowed by one student, in its final status `upTo`. It first arrived in the lab from
   * the Central Store (`arrivedDaysAgo`), then went through the approved borrowing steps.
   */
  const loan = (
    labIndex: number,
    studentIndex: number,
    item: Item,
    quantity: number,
    upTo: Exclude<LoanStatus, 'IN_LAB'>,
    approvedDaysAgo: number,
    arrivedDaysAgo = 30 + labIndex * 3,
  ) => {
    const student = studentAt(labIndex, studentIndex);
    const la = laAt(labIndex);
    const reqId = addStudentRequest(
      labIndex,
      student,
      item,
      quantity,
      upTo === 'RESERVED_FOR_STUDENT' ? 'APPROVED' : 'HANDED_OVER',
      approvedDaysAgo,
    );
    const studentHeld = upTo === 'WITH_STUDENT' || upTo === 'RETURNED';
    const lastStep =
      upTo === 'RESERVED_FOR_STUDENT'
        ? approvedDaysAgo
        : upTo === 'RETURNED'
          ? approvedDaysAgo - 6
          : approvedDaysAgo - 1;
    const a = addAlloc(
      item,
      {
        ...base,
        quantity,
        status: upTo,
        responsibleUserId: studentHeld ? student.id : la.id,
        labId: labAt(labIndex).id,
        studentRequestId: reqId,
        studentId: student.id,
      },
      lastStep,
    );
    record(a, [
      ...toLabEvents(a, labIndex, arrivedDaysAgo),
      ...loanEvents(labIndex, student, reqId, upTo, approvedDaysAgo),
    ]);
    return a;
  };

  // Arduino Uno R4: separate allocations per student.
  loan(HYD, 0, bulk(B.arduino), 1, 'WITH_STUDENT', 2); // accepted by the student yesterday
  loan(HYD, 1, bulk(B.arduino), 2, 'WITH_STUDENT', 9);
  loan(BLR, 0, bulk(B.arduino), 1, 'WITH_STUDENT', 6);
  loan(PUN, 2, bulk(B.servo), 2, 'WITH_STUDENT', 10);

  // Serialized units on each campus shelf, some with a completed borrowing cycle (hand-over and return photos).
  db.labs.forEach((_, i) => {
    const start = 30 + i * 3;
    for (const [k, type] of [S.rpi, S.rpi, S.soldering].entries()) {
      const item = newSerialItem(type, start + 2);
      const a = inLab(item, i, 1, start);
      if (k === 0 && i % 2 === 0) {
        const student = studentAt(i, 0);
        const reqId = addStudentRequest(i, student, item, 1, 'CLOSED', 24);
        record(a, loanEvents(i, student, reqId, 'IN_LAB', 24));
        arrived.set(a.id, 18);
      }
    }
  });
  inLab(newSerialItem(S.jetson, 34), HYD, 1, 32);
  inLab(newSerialItem(S.jetson, 35), BLR, 1, 33);
  inLab(newSerialItem(S.lidar, 38), CHN, 1, 36);
  inLab(newSerialItem(S.lidar, 41), PUN, 1, 39);
  inLab(newSerialItem(S.depthCam, 44), JAI, 1, 42);

  // Every borrowing status, on serialized units.
  loan(HYD, 2, newSerialItem(S.jetson, 26), 1, 'WITH_STUDENT', 2, 24); // student accepted yesterday
  loan(BLR, 1, newSerialItem(S.rpi, 27), 1, 'RESERVED_FOR_STUDENT', 1, 25); // approved yesterday
  loan(CHN, 1, newSerialItem(S.rpi, 28), 1, 'WITH_STUDENT', 5, 26);
  const chennaiReturned = loan(CHN, 2, newSerialItem(S.arm, 30), 1, 'RETURNED', 8, 28);
  loan(PUN, 0, newSerialItem(S.lidar, 29), 1, 'RETURNED', 7, 27); // return started yesterday
  loan(JAI, 0, newSerialItem(S.arm, 31), 1, 'HANDED_OVER', 2, 29); // handed over yesterday

  /* ---------- shipments and transfers ---------- */
  const addShipment = (
    s: Omit<Shipment, 'id' | 'lines'>,
    lines: Omit<ShipmentLine, 'id' | 'shipmentId'>[],
  ) => {
    const id = mockId('ship', next('ship'));
    const shipment: Shipment = {
      id,
      ...s,
      lines: lines.map((l) => ({ id: mockId('line', next('line')), shipmentId: id, ...l })),
    };
    db.shipments.push(shipment);
    return shipment;
  };
  const sentLine = (a: Allocation): Omit<ShipmentLine, 'id' | 'shipmentId'> => ({
    itemId: a.itemId,
    allocationId: a.id,
    quantitySent: a.quantity,
    ...noShipLine,
  });

  // Lab Associate requests (FR-10). D-029: may be fulfilled from the Central Store or by a lab-to-lab transfer.
  const treq = (
    k: number,
    labIndex: number,
    lines: { description: string; itemId: UUID | null; quantity: number }[],
    reason: string,
    createdDaysAgo: number,
    state: 'WAITING' | 'DECLINED' | 'ACTIONED',
    decided: { daysAgo: number; hh: number; note?: string; shipmentId?: UUID } | null,
  ) => {
    const lab = labAt(labIndex);
    db.transferRequests.push({
      id: mockId('treq', k),
      labId: lab.id,
      requestedById: laAt(labIndex).id,
      lines,
      reason,
      state,
      decisionNote: decided?.note ?? null,
      decidedById: decided ? cm.id : null,
      decidedAt: decided ? dt(decided.daysAgo, decided.hh) : null,
      resultingShipmentId: decided?.shipmentId ?? null,
      createdAt: dt(createdDaysAgo, 9, 30),
      version: state === 'WAITING' ? 1 : 2,
    });
    return mockId('treq', k);
  };
  const line = (item: Item, quantity: number) => ({
    description: item.name,
    itemId: item.id,
    quantity,
  });

  // S1: Central Store → Pune, sent yesterday, waiting for Pune to accept. Fulfils Pune's request (D-029).
  const s1Note = 'Two cartons, handed to the campus courier. Please check the seal.';
  const s1Request = mockId('treq', 6);
  const s1Allocs = [
    addAlloc(
      bulk(B.arduino),
      {
        ...base,
        quantity: 10,
        status: 'IN_TRANSIT',
        responsibleUserId: cm.id,
        destinationLabId: labAt(PUN).id,
      },
      1,
    ),
    addAlloc(
      bulk(B.servo),
      {
        ...base,
        quantity: 20,
        status: 'IN_TRANSIT',
        responsibleUserId: cm.id,
        destinationLabId: labAt(PUN).id,
      },
      1,
    ),
  ];
  const s1 = addShipment(
    {
      kind: 'CENTRAL_TO_LAB',
      state: 'IN_TRANSIT',
      fromLabId: null,
      toLabId: labAt(PUN).id,
      createdById: cm.id,
      senderId: cm.id,
      transferRequestId: s1Request,
      note: s1Note,
      createdAt: dt(1, 15, 5),
      shippedAt: dt(1, 15, 5),
      completedAt: null,
      version: 1,
    },
    s1Allocs.map(sentLine),
  );
  for (const a of s1Allocs) {
    a.shipmentId = s1.id;
    record(a, [
      {
        type: 'SHIPMENT_SENT',
        by: cm.id,
        from: 'WITH_CENTRAL_MANAGER',
        to: 'IN_TRANSIT',
        fromResp: cm.id,
        toResp: cm.id,
        toLab: labAt(PUN).id,
        note: s1Note,
        daysAgo: 1,
        hh: 15,
        mm: 5,
        shipmentId: s1.id,
      },
    ]);
  }
  treq(
    6,
    PUN,
    [line(bulk(B.arduino), 10), line(bulk(B.servo), 20)],
    'A new robotics batch starts on Monday and needs its own boards.',
    3,
    'ACTIONED',
    { daysAgo: 1, hh: 15, shipmentId: s1.id },
  );

  // S2: Central Store → Chennai, partly received yesterday (18 accepted, 2 flagged; the IMU line still on the way).
  {
    const chennai = labAt(CHN);
    const cla = laAt(CHN);
    const note = 'Sensors packed in anti-static bags.';
    const ultra = bulk(B.ultrasonic);
    const imu = bulk(B.imu);
    const accepted = addAlloc(
      ultra,
      { ...base, quantity: 18, status: 'IN_LAB', responsibleUserId: cla.id, labId: chennai.id },
      1,
    );
    const flagged = addAlloc(
      ultra,
      { ...base, quantity: 2, status: 'FLAGGED', responsibleUserId: cm.id, labId: chennai.id },
      1,
    );
    const pending = addAlloc(
      imu,
      {
        ...base,
        quantity: 15,
        status: 'IN_TRANSIT',
        responsibleUserId: cm.id,
        destinationLabId: chennai.id,
      },
      4,
    );
    const flagNote = 'Two sensors arrived with bent pins.';
    const s = addShipment(
      {
        kind: 'CENTRAL_TO_LAB',
        state: 'IN_TRANSIT',
        fromLabId: null,
        toLabId: chennai.id,
        createdById: cm.id,
        senderId: cm.id,
        transferRequestId: null,
        note,
        createdAt: dt(4, 14),
        shippedAt: dt(4, 14),
        completedAt: null,
        version: 2,
      },
      [
        {
          itemId: ultra.id,
          allocationId: accepted.id,
          quantitySent: 20,
          quantityAccepted: 18,
          quantityFlagged: 2,
          receivedById: cla.id,
          receivedAt: dt(1, 11, 20),
          flagReason: 'DAMAGED',
          flagNote,
          flagPhotoId: null,
        },
        sentLine(pending),
      ],
    );
    pending.shipmentId = s.id;
    const sent: Ev = {
      type: 'SHIPMENT_SENT',
      by: cm.id,
      from: 'WITH_CENTRAL_MANAGER',
      to: 'IN_TRANSIT',
      fromResp: cm.id,
      toResp: cm.id,
      toLab: chennai.id,
      note,
      daysAgo: 4,
      hh: 14,
      mm: 0,
      shipmentId: s.id,
    };
    record(accepted, [
      sent,
      {
        type: 'ACCEPTED',
        by: cla.id,
        from: 'IN_TRANSIT',
        to: 'IN_LAB',
        fromResp: cm.id,
        toResp: cla.id,
        toLab: chennai.id,
        note,
        daysAgo: 1,
        hh: 11,
        mm: 20,
        shipmentId: s.id,
      },
    ]);
    record(flagged, [
      sent,
      {
        type: 'FLAGGED',
        by: cla.id,
        from: 'IN_TRANSIT',
        to: 'FLAGGED',
        fromResp: cm.id,
        toResp: cm.id,
        toLab: chennai.id,
        note: flagNote,
        photo: 'FLAG',
        daysAgo: 1,
        hh: 11,
        mm: 20,
        shipmentId: s.id,
      },
    ]);
    const flagHist = lastHistory();
    record(pending, [sent]);
    (s.lines[0] as ShipmentLine).flagPhotoId = flagHist.photoId;
    db.problems.push({
      id: mockId('prob', 1),
      source: 'FLAGGED_ON_RECEIPT',
      labId: chennai.id,
      itemId: ultra.id,
      allocationId: flagged.id,
      quantity: 2,
      reportedById: cla.id,
      reportedAt: flagHist.occurredAt,
      note: flagNote,
      photoId: flagHist.photoId,
      historyLineId: flagHist.id,
    });
  }

  /** Lab-to-lab transfer events for an allocation that started on the source shelf. */
  const transferEvents = (
    fromIndex: number,
    toIndex: number,
    shipmentId: UUID,
    note: string | null,
    startedDaysAgo: number,
    shippedDaysAgo: number | null,
  ): Ev[] => {
    const from = labAt(fromIndex);
    const to = labAt(toIndex);
    const la = laAt(fromIndex);
    const evs: Ev[] = [
      {
        type: 'TRANSFER_STARTED',
        by: cm.id,
        from: 'IN_LAB',
        to: 'RESERVED_FOR_TRANSFER',
        fromResp: la.id,
        toResp: la.id,
        fromLab: from.id,
        toLab: to.id,
        note,
        daysAgo: startedDaysAgo,
        hh: 12,
        shipmentId,
      },
    ];
    if (shippedDaysAgo !== null)
      evs.push({
        type: 'TRANSFER_SHIPPED',
        by: la.id,
        from: 'RESERVED_FOR_TRANSFER',
        to: 'IN_TRANSIT',
        fromResp: la.id,
        toResp: la.id,
        fromLab: from.id,
        toLab: to.id,
        note,
        daysAgo: shippedDaysAgo,
        hh: 10,
        shipmentId,
      });
    return evs;
  };

  // T1: Jaipur → Hyderabad, started yesterday; Reserved for transfer until Jaipur's Lab Associate ships it.
  {
    const note = 'Please pack each board with its USB cable.';
    const a = addAlloc(
      bulk(B.arduino),
      {
        ...base,
        quantity: 6,
        status: 'RESERVED_FOR_TRANSFER',
        responsibleUserId: laAt(JAI).id,
        labId: labAt(JAI).id,
        destinationLabId: labAt(HYD).id,
      },
      1,
    );
    const s = addShipment(
      {
        kind: 'LAB_TO_LAB',
        state: 'RESERVED',
        fromLabId: labAt(JAI).id,
        toLabId: labAt(HYD).id,
        createdById: cm.id,
        senderId: laAt(JAI).id,
        transferRequestId: mockId('treq', 5),
        note,
        createdAt: dt(1, 12),
        shippedAt: null,
        completedAt: null,
        version: 1,
      },
      [sentLine(a)],
    );
    a.shipmentId = s.id;
    record(a, [...toLabEvents(a, JAI, 42), ...transferEvents(JAI, HYD, s.id, note, 1, null)]);
    treq(
      5,
      HYD,
      [line(bulk(B.arduino), 6)],
      'Obstacle-avoidance workshop on Friday needs six more boards.',
      2,
      'ACTIONED',
      { daysAgo: 1, hh: 12, shipmentId: s.id },
    );
  }

  // T2: Bengaluru → Chennai, started 3 days ago, shipped 2 days ago, waiting for Chennai to accept.
  {
    const a = addAlloc(
      bulk(B.motorDriver),
      {
        ...base,
        quantity: 4,
        status: 'IN_TRANSIT',
        responsibleUserId: laAt(BLR).id,
        labId: labAt(BLR).id,
        destinationLabId: labAt(CHN).id,
      },
      2,
    );
    const s = addShipment(
      {
        kind: 'LAB_TO_LAB',
        state: 'IN_TRANSIT',
        fromLabId: labAt(BLR).id,
        toLabId: labAt(CHN).id,
        createdById: cm.id,
        senderId: laAt(BLR).id,
        transferRequestId: null,
        note: null,
        createdAt: dt(3, 12),
        shippedAt: dt(2, 10),
        completedAt: null,
        version: 2,
      },
      [sentLine(a)],
    );
    a.shipmentId = s.id;
    record(a, [...toLabEvents(a, BLR, 33), ...transferEvents(BLR, CHN, s.id, null, 3, 2)]);
  }

  // T3: completed Pune → Bengaluru transfer; one unit flagged on receipt (the sender stays responsible).
  {
    const from = labAt(PUN);
    const to = labAt(BLR);
    const fromLa = laAt(PUN);
    const toLa = laAt(BLR);
    const item = bulk(B.motorDriver);
    const note = 'Spare drivers for the line-follower module.';
    const flagNote = 'Heat sink cracked on one board.';
    const accepted = addAlloc(
      item,
      { ...base, quantity: 4, status: 'IN_LAB', responsibleUserId: toLa.id, labId: to.id },
      3,
    );
    const flagged = addAlloc(
      item,
      { ...base, quantity: 1, status: 'FLAGGED', responsibleUserId: fromLa.id, labId: to.id },
      3,
    );
    const s = addShipment(
      {
        kind: 'LAB_TO_LAB',
        state: 'COMPLETED',
        fromLabId: from.id,
        toLabId: to.id,
        createdById: cm.id,
        senderId: fromLa.id,
        transferRequestId: null,
        note,
        createdAt: dt(6, 12),
        shippedAt: dt(5, 10),
        completedAt: dt(3, 11),
        version: 3,
      },
      [
        {
          itemId: item.id,
          allocationId: accepted.id,
          quantitySent: 5,
          quantityAccepted: 4,
          quantityFlagged: 1,
          receivedById: toLa.id,
          receivedAt: dt(3, 11),
          flagReason: 'DAMAGED',
          flagNote,
          flagPhotoId: null,
        },
      ],
    );
    const journey = (a: Allocation) => [
      ...toLabEvents(a, PUN, 39),
      ...transferEvents(PUN, BLR, s.id, note, 6, 5),
    ];
    record(accepted, [
      ...journey(accepted),
      {
        type: 'ACCEPTED',
        by: toLa.id,
        from: 'IN_TRANSIT',
        to: 'IN_LAB',
        fromResp: fromLa.id,
        toResp: toLa.id,
        fromLab: from.id,
        toLab: to.id,
        note,
        daysAgo: 3,
        hh: 11,
        mm: 0,
        shipmentId: s.id,
      },
    ]);
    record(flagged, [
      ...journey(flagged),
      {
        type: 'FLAGGED',
        by: toLa.id,
        from: 'IN_TRANSIT',
        to: 'FLAGGED',
        fromResp: fromLa.id,
        toResp: fromLa.id,
        fromLab: from.id,
        toLab: to.id,
        note: flagNote,
        photo: 'FLAG',
        daysAgo: 3,
        hh: 11,
        mm: 0,
        shipmentId: s.id,
      },
    ]);
    const h = lastHistory();
    (s.lines[0] as ShipmentLine).flagPhotoId = h.photoId;
    db.problems.push({
      id: mockId('prob', 2),
      source: 'FLAGGED_ON_RECEIPT',
      labId: to.id,
      itemId: item.id,
      allocationId: flagged.id,
      quantity: 1,
      reportedById: toLa.id,
      reportedAt: h.occurredAt,
      note: flagNote,
      photoId: h.photoId,
      historyLineId: h.id,
    });
  }

  // Waiting and declined requests. Central Store stock: Ultrasonic 45, Jumper wires 80, Motor driver 30, ESP32 25.
  treq(
    1,
    BLR,
    [line(bulk(B.ultrasonic), 10), line(bulk(B.jumper), 20)],
    'Two new robotics batches start next week. Current stock covers one batch.',
    2,
    'WAITING',
    null,
  ); // Central Store can cover every line.
  treq(
    2,
    JAI,
    [line(bulk(B.motorDriver), 2)],
    'Replacement for two boards that stopped working in the line-follower practical.',
    0,
    'WAITING',
    null,
  ); // Central Store can cover it.
  treq(
    3,
    CHN,
    [line(bulk(B.esp32), 60)],
    'The IoT elective needs one board per student for the whole semester.',
    1,
    'WAITING',
    null,
  ); // More than the Central Store holds: needs another source.
  treq(
    4,
    PUN,
    [{ description: 'Raspberry Pi 5 (8 GB)', itemId: null, quantity: 4 }],
    'The computer-vision module needs four more boards.',
    0,
    'WAITING',
    null,
  ); // Free-text line: needs a source.
  treq(
    7,
    CHN,
    [{ description: 'Depth camera', itemId: null, quantity: 2 }],
    'Students want to try SLAM projects.',
    6,
    'DECLINED',
    { daysAgo: 5, hh: 12, note: 'No spare depth cameras this term. Please ask again in January.' },
  );

  // A return recorded as damaged (status outcome pending Q-03: the item stays Returned).
  {
    const chennai = labAt(CHN);
    const la = laAt(CHN);
    const note = 'Gripper servo missing on return.';
    const photo = addPhoto('RETURN', la.id, dt(0, 12, 10));
    const h: HistoryLine = {
      id: mockId('hist', next('hist')),
      occurredAt: photo.createdAt,
      eventType: 'RETURN_PROBLEM_RECORDED',
      actorId: la.id,
      itemId: chennaiReturned.itemId,
      allocationId: chennaiReturned.id,
      quantity: 1,
      fromStatus: 'RETURNED',
      toStatus: 'RETURNED',
      fromResponsibleId: chennaiReturned.responsibleUserId,
      toResponsibleId: chennaiReturned.responsibleUserId,
      fromLabId: chennai.id,
      toLabId: chennai.id,
      note,
      photoId: photo.id,
      shipmentId: null,
      studentRequestId: chennaiReturned.studentRequestId,
      auditId: null,
      correlationId: mockId('corr', 0xf10000),
    };
    db.history.push(h);
    db.problems.push({
      id: mockId('prob', 3),
      source: 'RETURN_MISSING_OR_DAMAGED',
      labId: chennai.id,
      itemId: chennaiReturned.itemId,
      allocationId: chennaiReturned.id,
      quantity: 1,
      reportedById: la.id,
      reportedAt: h.occurredAt,
      note,
      photoId: photo.id,
      historyLineId: h.id,
    });
  }

  // STOCK_CREATED records everything created for the item (later split into allocations by movements).
  for (const h of creationLines) {
    const item = db.items.find((i) => i.id === h.itemId) as Item;
    h.quantity = item.totalQuantity;
  }

  /* ---------- audits (FR-16) ---------- */
  let auditSeq = 0;
  let lineSeq = 0;
  let missingSeq = 3;
  const auditPlan: [labIndex: number, daysAgo: number, missingIndex: number | null][] = [
    [HYD, 11, null],
    [HYD, 2, null],
    [BLR, 4, 2],
    [CHN, 2, null],
    [PUN, 11, null],
    [PUN, 4, null],
    [JAI, 2, 1],
  ];
  for (const [i, daysAgo, missingIndex] of auditPlan) {
    const lab = labAt(i);
    const la = laAt(i);
    auditSeq += 1;
    const auditId = mockId('audit', auditSeq);
    db.audits.push({
      id: auditId,
      labId: lab.id,
      auditDate: istDate(daysAgo, now),
      startedById: la.id,
      submittedById: la.id,
      submittedAt: dt(daysAgo, 17, 30 + i * 4),
      version: 2,
    });
    const held = db.allocations.filter(
      (a) =>
        a.labId === lab.id &&
        (a.status === 'IN_LAB' || a.status === 'WITH_STUDENT') &&
        (arrived.get(a.id) ?? 0) > daysAgo,
    );
    held.forEach((a, k) => {
      lineSeq += 1;
      const item = db.items.find((it) => it.id === a.itemId) as Item;
      const missing = k === missingIndex;
      const needsPhoto = !missing && item.unitCostPaise > 500_000;
      const photo = needsPhoto ? addPhoto('AUDIT', la.id, dt(daysAgo, 17)) : null;
      db.auditLines.push({
        id: mockId('aline', lineSeq),
        auditId,
        allocationId: a.id,
        itemId: a.itemId,
        quantity: a.quantity,
        group: a.status === 'WITH_STUDENT' ? 'WITH_STUDENT' : 'IN_LAB',
        studentId: a.studentId,
        mark: missing ? 'MISSING' : 'PRESENT',
        photoId: photo?.id ?? null,
      });
      if (!missing) return;
      const note = 'Marked Missing in the audit. Not found on the shelf.';
      const h: HistoryLine = {
        id: mockId('hist', next('hist')),
        occurredAt: dt(daysAgo, 17, 45),
        eventType: 'AUDIT_RESULT',
        actorId: la.id,
        itemId: a.itemId,
        allocationId: a.id,
        quantity: a.quantity,
        fromStatus: a.status,
        toStatus: a.status,
        fromResponsibleId: a.responsibleUserId,
        toResponsibleId: a.responsibleUserId,
        fromLabId: lab.id,
        toLabId: lab.id,
        note,
        photoId: null,
        shipmentId: null,
        studentRequestId: null,
        auditId,
        correlationId: mockId('corr', 0xf20000 + missingSeq),
      };
      db.history.push(h);
      missingSeq += 1;
      db.problems.push({
        id: mockId('prob', missingSeq),
        source: 'AUDIT_MISSING',
        labId: lab.id,
        itemId: a.itemId,
        allocationId: a.id,
        quantity: a.quantity,
        reportedById: la.id,
        reportedAt: h.occurredAt,
        note: 'Not found on the shelf.',
        photoId: null,
        historyLineId: h.id,
      });
    });
  }

  /* ---------- checklist & day-end (FR-17) ---------- */
  const version = (k: number, effectiveDaysAgo: number, labels: string[]) => {
    db.checklists.push({
      id: mockId('check', k),
      effectiveFrom: istDate(effectiveDaysAgo, now),
      items: labels.map((label, p) => ({
        id: mockId('citem', k * 100 + p),
        label,
        position: p + 1,
      })),
      createdById: cm.id,
      createdAt: dt(effectiveDaysAgo + 1, 18),
    });
  };
  version(1, 30, CHECKLIST_V1);
  version(2, 10, CHECKLIST_V2);
  // Today: Hyderabad, Chennai and Jaipur closed; Bengaluru and Pune not yet. Yesterday: all but Pune closed.
  const closedOn = (labIndex: number, d: number) =>
    d === 0
      ? [HYD, CHN, JAI].includes(labIndex)
      : d === 1
        ? labIndex !== PUN
        : (labIndex + d) % 4 !== 0;
  let dayEndSeq = 0;
  db.labs.forEach((lab, i) => {
    for (let d = 0; d < 14; d++) {
      if (!closedOn(i, d)) continue;
      const v = d >= 10 ? at(db.checklists, 0) : at(db.checklists, 1);
      dayEndSeq += 1;
      db.dayEnd.push({
        id: mockId('dayend', dayEndSeq),
        labId: lab.id,
        day: istDate(d, now),
        checklistVersionId: v.id,
        tickedItemIds: v.items.map((x) => x.id),
        closedById: laAt(i).id,
        closedAt: dt(d, 17, 20 + i * 5),
      });
    }
  });

  /* ---------- Central Manager requests to campuses (D-030) ----------
   * Added after audits and day-end so every earlier fixture id stays the same. No photos are needed here.
   */
  const centralRequests: MockCentralRequest[] = [];
  const crId = (k: number): UUID => `b3000000-0000-4000-8000-${k.toString(16).padStart(12, '0')}`;
  const centralEvents = (
    a: Allocation,
    labIndex: number,
    shipmentId: UUID,
    preparedDaysAgo: number,
    shippedDaysAgo: number | null,
  ): Ev[] => {
    const lab = labAt(labIndex);
    const la = laAt(labIndex);
    const evs: Ev[] = [
      {
        type: 'PREPARED_FOR_CENTRAL',
        by: la.id,
        from: 'IN_LAB',
        to: 'RESERVED_FOR_TRANSFER',
        fromResp: la.id,
        toResp: la.id,
        fromLab: lab.id,
        toLab: null,
        daysAgo: preparedDaysAgo,
        hh: 15,
        shipmentId,
      },
    ];
    if (shippedDaysAgo !== null)
      evs.push({
        type: 'SHIPPED_TO_CENTRAL',
        by: la.id,
        from: 'RESERVED_FOR_TRANSFER',
        to: 'IN_TRANSIT',
        fromResp: la.id,
        toResp: la.id,
        fromLab: lab.id,
        toLab: null,
        daysAgo: shippedDaysAgo,
        hh: 11,
        shipmentId,
      });
    return evs;
  };

  // CR1: waiting — the Central Manager asks Hyderabad for 10 Ultrasonic sensors (Hyderabad holds 12 In lab).
  centralRequests.push({
    id: crId(1),
    labId: labAt(HYD).id,
    requestedById: cm.id,
    reason: 'Restocking the Central Store for the new campus starter kits.',
    instructions: 'Please test each sensor before packing.',
    state: 'WAITING',
    shortfallNote: null,
    actionedById: null,
    actionedAt: null,
    resultingShipmentId: null,
    createdAt: dt(0, 9, 15),
    version: 1,
    lines: [{ itemId: bulk(B.ultrasonic).id, quantity: 10 }],
  });

  // CR2: Bengaluru prepared 4 ESP32 boards yesterday (Reserved for transfer); waiting for its Lab Manager to ship.
  {
    const lab = labAt(BLR);
    const la = laAt(BLR);
    const a = addAlloc(
      bulk(B.esp32),
      {
        ...base,
        quantity: 4,
        status: 'RESERVED_FOR_TRANSFER',
        responsibleUserId: la.id,
        labId: lab.id,
      },
      1,
    );
    const s = addShipment(
      {
        kind: 'LAB_TO_CENTRAL',
        state: 'RESERVED',
        fromLabId: lab.id,
        toLabId: null,
        createdById: la.id,
        senderId: la.id,
        transferRequestId: null,
        note: null,
        createdAt: dt(1, 15),
        shippedAt: null,
        completedAt: null,
        version: 1,
      },
      [sentLine(a)],
    );
    a.shipmentId = s.id;
    record(a, [...toLabEvents(a, BLR, 33), ...centralEvents(a, BLR, s.id, 1, null)]);
    centralRequests.push({
      id: crId(2),
      labId: lab.id,
      requestedById: cm.id,
      reason: 'ESP32 boards for the Wi-Fi robotics pilot run from the Central Store.',
      instructions: null,
      state: 'ACTIONED',
      shortfallNote: null,
      actionedById: la.id,
      actionedAt: dt(1, 15),
      resultingShipmentId: s.id,
      createdAt: dt(2, 10),
      version: 2,
      lines: [{ itemId: bulk(B.esp32).id, quantity: 4 }],
    });
  }

  // CR3: Chennai was asked for 6 breadboards and 2 IMU sensors, prepared 4 + 2 ("Partly sent", with a note) and
  // shipped them yesterday. In transit to the Central Store; the Chennai Lab Manager stays responsible.
  {
    const lab = labAt(CHN);
    const la = laAt(CHN);
    const breadboard = bulk(5);
    const imu = bulk(B.imu);
    const moving = (item: Item, quantity: number) =>
      addAlloc(
        item,
        { ...base, quantity, status: 'IN_TRANSIT', responsibleUserId: la.id, labId: lab.id },
        1,
      );
    const a1 = moving(breadboard, 4);
    const a2 = moving(imu, 2);
    const s = addShipment(
      {
        kind: 'LAB_TO_CENTRAL',
        state: 'IN_TRANSIT',
        fromLabId: lab.id,
        toLabId: null,
        createdById: la.id,
        senderId: la.id,
        transferRequestId: null,
        note: null,
        createdAt: dt(2, 15),
        shippedAt: dt(1, 11),
        completedAt: null,
        version: 2,
      },
      [sentLine(a1), sentLine(a2)],
    );
    for (const a of [a1, a2]) {
      a.shipmentId = s.id;
      record(a, [...toLabEvents(a, CHN, 36), ...centralEvents(a, CHN, s.id, 2, 1)]);
    }
    centralRequests.push({
      id: crId(3),
      labId: lab.id,
      requestedById: cm.id,
      reason: 'Spare breadboards and IMU sensors for the Jaipur workshop kits.',
      instructions: 'Send them in one box if you can.',
      state: 'ACTIONED',
      shortfallNote: "Two breadboards are in use for this week's line-follower workshop.",
      actionedById: la.id,
      actionedAt: dt(2, 15),
      resultingShipmentId: s.id,
      createdAt: dt(3, 11),
      version: 2,
      lines: [
        { itemId: breadboard.id, quantity: 6 },
        { itemId: imu.id, quantity: 2 },
      ],
    });
  }
  // The new allocations add to their items' totals; keep STOCK_CREATED equal to each item's total.
  for (const h of creationLines) {
    const item = db.items.find((i) => i.id === h.itemId) as Item;
    h.quantity = item.totalQuantity;
  }

  /* ---------- alerts for the Central Manager (§9) ---------- */
  const alert = (
    k: number,
    type: string,
    labId: UUID | null,
    message: string,
    href: string,
    daysAgo: number,
    hh: number,
    subjectType: string,
    subjectId: UUID,
  ): MockAlert => ({
    id: mockId('alert', k),
    recipientId: cm.id,
    type,
    subjectType,
    subjectId,
    createdAt: dt(daysAgo, hh),
    message,
    labId,
    href,
  });
  const missingProblem = db.problems.find((p) => p.source === 'AUDIT_MISSING');
  db.alerts.push(
    alert(
      1,
      'TRANSFER_REQUESTED',
      labAt(JAI).id,
      `${laAt(JAI).name} asked for items.`,
      '/cm/requests',
      0,
      9,
      'transferRequest',
      mockId('treq', 2),
    ),
    alert(
      2,
      'TRANSFER_REQUESTED',
      labAt(PUN).id,
      `${laAt(PUN).name} asked for items.`,
      '/cm/requests',
      0,
      9,
      'transferRequest',
      mockId('treq', 4),
    ),
    alert(
      3,
      'FLAGGED_ON_RECEIPT',
      labAt(CHN).id,
      `${laAt(CHN).name} flagged 2 Ultrasonic sensor HC-SR04 as damaged on receipt.`,
      '/cm/problems',
      1,
      11,
      'problem',
      mockId('prob', 1),
    ),
    alert(
      4,
      'TRANSFER_REQUESTED',
      labAt(CHN).id,
      `${laAt(CHN).name} asked for items.`,
      '/cm/requests',
      1,
      9,
      'transferRequest',
      mockId('treq', 3),
    ),
    alert(
      5,
      'TRANSFER_REQUESTED',
      labAt(BLR).id,
      `${laAt(BLR).name} asked for items.`,
      '/cm/requests',
      2,
      9,
      'transferRequest',
      mockId('treq', 1),
    ),
    alert(
      6,
      'FLAGGED_ON_RECEIPT',
      labAt(BLR).id,
      `${laAt(BLR).name} flagged 1 Motor driver L298N as damaged on receipt.`,
      '/cm/problems',
      3,
      11,
      'problem',
      mockId('prob', 2),
    ),
    ...(missingProblem
      ? [
          alert(
            7,
            'AUDIT_MISSING',
            missingProblem.labId,
            'An audit was submitted with missing items.',
            '/cm/audits',
            4,
            17,
            'audit',
            (db.audits.find((a) => a.labId === missingProblem.labId) ?? at(db.audits, 0)).id,
          ),
        ]
      : []),
  );

  return Object.assign(db, { centralRequests });
}

/** D-030 (tests only): a fixture Central Manager request with its progress, in the data-access view shape. */
export function mockCentralRequestProgress(
  db: MockDb,
  r: MockCentralRequest,
  summary: (s: Shipment) => ShipmentSummaryView,
): CentralRequestProgressView {
  const lab = db.labs.find((l) => l.id === r.labId) as Lab;
  const ref = (id: UUID | null) => {
    const u = id ? db.users.find((x) => x.id === id) : undefined;
    return u ? { id: u.id, name: u.name } : null;
  };
  const s = db.shipments.find((x) => x.id === r.resultingShipmentId);
  const lines = r.lines.map((x) => {
    const it = db.items.find((i) => i.id === x.itemId) as Item;
    return {
      itemId: x.itemId,
      itemName: it.name,
      serialOrTag: it.serialOrTag,
      quantity: x.quantity,
    };
  });
  return withProgress(
    {
      id: r.id,
      lab: { id: lab.id, name: lab.name, lifecycle: lab.lifecycle },
      labManager: ref(lab.labAssociateId),
      requestedBy: ref(r.requestedById) as { id: UUID; name: string },
      actionedBy: ref(r.actionedById),
      reason: r.reason,
      instructions: r.instructions,
      state: r.state,
      shortfallNote: r.shortfallNote,
      actionedAt: r.actionedAt,
      resultingShipmentId: r.resultingShipmentId,
      createdAt: r.createdAt,
      version: r.version,
      lines,
      requestedUnits: lines.reduce((n, x) => n + x.quantity, 0),
    },
    s
      ? {
          ...summary(s),
          unitsAccepted: s.lines.reduce((t, x) => t + x.quantityAccepted, 0),
          unitsFlagged: s.lines.reduce((t, x) => t + x.quantityFlagged, 0),
        }
      : undefined,
  );
}
