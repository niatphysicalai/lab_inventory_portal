/**
 * MOCK DATA ONLY — deterministic fictional fixtures. Every name, college and email is invented.
 * Shapes follow src/contracts/domain/entities.ts exactly. See docs/frontend/MOCK_DATA_CONTRACT.md.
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

/** Mock sign-in for the fictional Central Manager. Shown on the sign-in page in mock mode only. */
export const MOCK_CM_EMAIL = 'anjali.menon@example.org';
export const MOCK_CM_PASSWORD = 'mock-password-123';

const LAB_SEED: [city: string, area: string, college: string, code: string][] = [
  ['Hyderabad', 'Gachibowli', 'Deccan Institute of Technology', 'DIT-HYD'],
  ['Bengaluru', 'Whitefield', 'Kaveri College of Engineering', 'KCE-BLR'],
  ['Chennai', 'Guindy', 'Coromandel Institute of Science', 'CIS-CHN'],
  ['Mumbai', 'Powai', 'Western Ghats Engineering College', 'WGE-MUM'],
  ['Delhi', 'Dwarka', 'Yamuna Institute of Technology', 'YIT-DEL'],
  ['Kolkata', 'Salt Lake', 'Hooghly College of Engineering', 'HCE-KOL'],
  ['Pune', 'Hinjewadi', 'Sahyadri Institute of Technology', 'SIT-PUN'],
  ['Ahmedabad', 'Navrangpura', 'Sabarmati Engineering College', 'SEC-AMD'],
  ['Jaipur', 'Malviya Nagar', 'Aravalli Institute of Technology', 'AIT-JAI'],
  ['Lucknow', 'Gomti Nagar', 'Awadh College of Engineering', 'ACE-LKO'],
  ['Kochi', 'Kakkanad', 'Malabar Institute of Technology', 'MIT-KOC'],
  ['Coimbatore', 'Peelamedu', 'Nilgiri College of Engineering', 'NCE-CBE'],
  ['Visakhapatnam', 'Rushikonda', 'Eastern Coast Institute of Technology', 'ECI-VSK'],
  ['Vijayawada', 'Benz Circle', 'Krishna Valley Engineering College', 'KVE-VJA'],
  ['Nagpur', 'Dharampeth', 'Vidarbha Institute of Technology', 'VIT-NAG'],
  ['Indore', 'Vijay Nagar', 'Malwa College of Engineering', 'MCE-IDR'],
  ['Bhopal', 'Arera Colony', 'Narmada Institute of Technology', 'NIT-BPL'],
  ['Chandigarh', 'Sector 17', 'Shivalik Engineering College', 'SEC-CHD'],
  ['Bhubaneswar', 'Patia', 'Kalinga Valley Institute of Technology', 'KVI-BBS'],
  ['Guwahati', 'Dispur', 'Brahmaputra College of Engineering', 'BCE-GAU'],
  ['Thiruvananthapuram', 'Technopark', 'Ananthapuri Institute of Technology', 'AIT-TVM'],
  ['Mysuru', 'Hebbal', 'Chamundi College of Engineering', 'CCE-MYS'],
  ['Mangaluru', 'Surathkal', 'Netravati Institute of Technology', 'NIT-MNG'],
  ['Warangal', 'Hanamkonda', 'Kakatiya Valley Engineering College', 'KVE-WGL'],
  ['Tirupati', 'Renigunta Road', 'Seshachalam Institute of Technology', 'SIT-TPT'],
  ['Madurai', 'Thiruparankundram', 'Vaigai College of Engineering', 'VCE-MDU'],
  ['Tiruchirappalli', 'Srirangam', 'Kaveri Delta Institute of Technology', 'KDI-TRY'],
  ['Nashik', 'Gangapur Road', 'Godavari College of Engineering', 'GCE-NSK'],
  ['Aurangabad', 'CIDCO', 'Ajanta Institute of Technology', 'AIT-AUR'],
  ['Surat', 'Athwa', 'Tapi Valley Engineering College', 'TVE-SUR'],
  ['Vadodara', 'Alkapuri', 'Vishwamitri Institute of Technology', 'VIT-VAD'],
  ['Raipur', 'Shankar Nagar', 'Mahanadi College of Engineering', 'MCE-RPR'],
  ['Ranchi', 'Kanke', 'Chotanagpur Institute of Technology', 'CIT-RAN'],
  ['Patna', 'Boring Road', 'Ganga Valley Engineering College', 'GVE-PAT'],
  ['Dehradun', 'Rajpur Road', 'Doon Valley Institute of Technology', 'DVI-DDN'],
  ['Jammu', 'Gandhi Nagar', 'Tawi College of Engineering', 'TCE-JMU'],
  ['Kozhikode', 'Kunnamangalam', 'Calicut Coast Institute of Technology', 'CCI-KZK'],
  ['Belagavi', 'Tilakwadi', 'Krishna Basin Engineering College', 'KBE-BGM'],
  ['Guntur', 'Brodipet', 'Andhra Plains Institute of Technology', 'API-GNT'],
  ['Hubballi', 'Vidyanagar', 'Shalmala Institute of Technology', 'SIT-HBL'],
];
export const MOCK_LAB_COUNT = LAB_SEED.length;

/** Index → lifecycle / staffing scenarios. */
const CLOSING_LAB = 6; // Pune
const DEACTIVATED_LABS = new Set([21, 31]); // Mysuru, Raipur
const NO_LA_LABS = new Set([38, 39]); // Guntur, Hubballi (Hubballi also has no Instructor)
const NO_INSTRUCTOR_LABS = new Set([39]);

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
  'Suresh',
  'Tanvi',
  'Gopal',
  'Nandini',
  'Ajay',
  'Bhavna',
  'Varun',
  'Sahana',
  'Kiran',
  'Uma',
  'Tarun',
  'Zoya',
  'Prakash',
  'Asha',
  'Naveen',
  'Ritu',
  'Sunil',
  'Lata',
  'Vivek',
  'Geeta',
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
  'Menon',
  'Das',
  'Joshi',
  'Nair',
  'Patel',
  'Bose',
  'Mishra',
  'Kulkarni',
  'Fernandes',
  'Chatterjee',
  'Bhat',
  'Sinha',
  'Desai',
  'Ali',
  'Hegde',
  'Naidu',
  'Mehta',
  'Saxena',
  'Thomas',
  'Pandey',
  'Ghosh',
  'Kapoor',
  'Varghese',
  'Chauhan',
  'Agarwal',
  'Jain',
  'Dutta',
  'Prasad',
];

const BULK: [name: string, rupees: number][] = [
  ['Arduino Uno R4', 1950],
  ['Servo motor SG90', 180],
  ['Ultrasonic sensor HC-SR04', 120],
  ['Motor driver L298N', 260],
  ['Jumper wires (pack of 40)', 90],
  ['Breadboard 830-point', 140],
  ['Li-ion battery 18650', 320],
  ['IR obstacle sensor', 60],
  ['DC geared motor 300 RPM', 210],
  ['ESP32 DevKit', 650],
  ['Robot chassis kit 2WD', 980],
  ['IMU sensor MPU-6050', 240],
];
const SERIAL: [name: string, rupees: number, prefix: string][] = [
  ['Raspberry Pi 5 (8 GB)', 8450, 'RPI5'],
  ['Jetson Orin Nano', 24500, 'JON'],
  ['LiDAR sensor RPLidar A1', 9200, 'LDR'],
  ['Robotic arm kit 6-DOF', 18500, 'ARM6'],
  ['Depth camera', 15800, 'DCAM'],
  ['Soldering station', 4200, 'SOLD'],
];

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

export function createMockDb(now = Date.now()): MockDb {
  const rand = prng(20261201);
  const int = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1));
  const dt = (daysAgo: number, hh: number, mm = 0) => istDateTime(daysAgo, hh, mm, now);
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
      version: 1,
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

  const instructors: User[] = [];
  for (let i = 0; i < 9; i++) {
    const name = `Dr. ${personName()}`;
    instructors.push(
      addUser({
        role: 'INSTRUCTOR',
        name,
        email: emailOf(name.replace('Dr. ', '')),
        status: 'ACTIVE',
      }),
    );
  }

  /* ---------- labs ---------- */
  const labAssociates: (User | null)[] = [];
  LAB_SEED.forEach(([city, area, college, code], i) => {
    const lifecycle =
      i === CLOSING_LAB ? 'CLOSING' : DEACTIVATED_LABS.has(i) ? 'DEACTIVATED' : 'ACTIVE';
    let la: User | null = null;
    if (!NO_LA_LABS.has(i)) {
      const name = personName();
      // Mysuru's former Lab Associate has left: account deactivated and unassigned (W10 scenario).
      const deactivatedPerson = i === 21;
      la = addUser({
        role: 'LAB_ASSOCIATE',
        name,
        email: emailOf(name),
        status: deactivatedPerson ? 'DEACTIVATED' : 'ACTIVE',
        mustChangePassword: false,
      });
      if (deactivatedPerson) la = null;
    }
    labAssociates.push(la);
    const created = i === 39 ? 1 : 150 - i;
    const lab: Lab = {
      id: mockId('lab', i + 1),
      name: `${city} Lab`,
      location: `${area}, ${city}`,
      collegeKey: code,
      collegeName: college,
      lifecycle,
      labAssociateId: la?.id ?? null,
      instructorId: NO_INSTRUCTOR_LABS.has(i) ? null : at(instructors, Math.floor(i / 4.5)).id,
      createdAt: dt(created, 11),
      closingStartedAt:
        lifecycle === 'CLOSING' ? dt(3, 10) : lifecycle === 'DEACTIVATED' ? dt(60, 10) : null,
      deactivatedAt: lifecycle === 'DEACTIVATED' ? dt(45, 16) : null,
      version: lifecycle === 'ACTIVE' ? 2 : 4,
    };
    db.labs.push(lab);
  });
  // Two unassigned Lab Associates available for replacements.
  for (let i = 0; i < 2; i++) {
    const name = personName();
    addUser(
      {
        role: 'LAB_ASSOCIATE',
        name,
        email: emailOf(name),
        status: 'ACTIVE',
        mustChangePassword: true,
      },
      5,
    );
  }

  const labAt = (i: number) => at(db.labs, i);
  const laOf = (lab: Lab) => db.users.find((u) => u.id === lab.labAssociateId) ?? null;
  const instructorOf = (lab: Lab) => db.users.find((u) => u.id === lab.instructorId) ?? null;

  /* ---------- students ---------- */
  const students = new Map<UUID, User[]>();
  db.labs.forEach((lab, i) => {
    if (lab.lifecycle === 'DEACTIVATED' || NO_LA_LABS.has(i)) return;
    const list: User[] = [];
    for (let s = 0; s < 3; s++) {
      const name = personName();
      list.push(
        addUser(
          {
            role: 'STUDENT',
            name,
            email: null,
            status: 'ACTIVE',
            ssoSubject: `mock-sso-${i + 1}-${s + 1}`,
            studentId: `${(lab.collegeKey ?? 'LAB').slice(0, 3)}${2400 + i * 10 + s}`,
            collegeId: lab.collegeKey,
            collegeName: lab.collegeName,
          },
          60,
        ),
      );
    }
    students.set(lab.id, list);
  });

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
  let serialCounter = 0;
  const newSerialItem = (typeIndex: number) => {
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
      createdAt: dt(130 - (serialCounter % 30), 12),
      version: 1,
    };
    db.items.push(item);
    return item;
  };

  const addAlloc = (
    item: Item,
    a: Omit<Allocation, 'id' | 'itemId' | 'updatedAt' | 'version'>,
    updatedDaysAgo: number,
  ) => {
    const alloc: Allocation = {
      id: mockId('alloc', next('alloc')),
      itemId: item.id,
      updatedAt: dt(updatedDaysAgo, 15, int(0, 59)),
      version: 1 + int(0, 3),
      ...a,
    };
    item.totalQuantity += a.quantity;
    db.allocations.push(alloc);
    return alloc;
  };

  /* ---------- history helpers ---------- */
  const itemCreated = new Set<UUID>();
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
    note?: string;
    photo?: PhotoStep;
    daysAgo: number;
    hh: number;
    shipmentId?: UUID | null;
    requestId?: UUID | null;
  };
  const record = (alloc: Allocation, events: Ev[]) => {
    for (const e of events) {
      const occurredAt = dt(e.daysAgo, e.hh, int(0, 59));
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
        correlationId: mockId('hist', 0xf00000 + n.hist),
      };
      db.history.push(line);
    }
  };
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
  const toLabEvents = (alloc: Allocation, lab: Lab, la: User, start: number): Ev[] => [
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
  const addStudentRequest = (
    lab: Lab,
    student: User,
    item: Item,
    quantity: number,
    status: 'APPROVED' | 'HANDED_OVER' | 'CLOSED',
    daysAgo: number,
  ) => {
    const req = {
      id: mockId('sreq', next('sreq')),
      studentId: student.id,
      labId: lab.id,
      itemId: item.id,
      quantity,
      reason: 'Needed for the semester robotics project.',
      status,
      instructorId: lab.instructorId,
      decisionNote: null,
      createdAt: dt(daysAgo + 1, 10),
      decidedAt: dt(daysAgo, 16),
      version: 2,
    } as const;
    db.studentRequests.push({ ...req });
    return req.id;
  };
  const loanEvents = (
    lab: Lab,
    la: User,
    student: User,
    item: Item,
    quantity: number,
    upTo: InventoryStatus,
    start: number,
    closeLoop: boolean,
  ) => {
    const ins = instructorOf(lab);
    const reqId = addStudentRequest(
      lab,
      student,
      item,
      quantity,
      closeLoop ? 'CLOSED' : upTo === 'RESERVED_FOR_STUDENT' ? 'APPROVED' : 'HANDED_OVER',
      start,
    );
    const evs: Ev[] = [
      {
        type: 'REQUEST_APPROVED_RESERVED',
        by: ins?.id ?? cm.id,
        from: 'IN_LAB',
        to: 'RESERVED_FOR_STUDENT',
        fromResp: la.id,
        toResp: la.id,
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
      daysAgo: start - 1,
      hh: 11,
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
      photo: 'RETURN',
      daysAgo: start - 6,
      hh: 16,
      requestId: reqId,
    });
    return evs;
  };

  /* ---------- central store ---------- */
  bulkItems.forEach((item, i) => {
    const a = addAlloc(
      item,
      {
        quantity: int(40, 200),
        status: 'WITH_CENTRAL_MANAGER',
        responsibleUserId: cm.id,
        labId: null,
        destinationLabId: null,
        shipmentId: null,
        studentRequestId: null,
        studentId: null,
      },
      int(1, 20),
    );
    record(a, createdEvent(a, 140 - i));
  });
  SERIAL.forEach((_, t) => {
    for (let k = 0; k < 2; k++) {
      const item = newSerialItem(t);
      const a = addAlloc(
        item,
        {
          quantity: 1,
          status: 'WITH_CENTRAL_MANAGER',
          responsibleUserId: cm.id,
          labId: null,
          destinationLabId: null,
          shipmentId: null,
          studentRequestId: null,
          studentId: null,
        },
        int(1, 12),
      );
      record(a, createdEvent(a, int(5, 40)));
    }
  });

  /* ---------- campus labs ---------- */
  const inLab = (item: Item, lab: Lab, la: User, quantity: number, start: number) => {
    const a = addAlloc(
      item,
      {
        quantity,
        status: 'IN_LAB',
        responsibleUserId: la.id,
        labId: lab.id,
        destinationLabId: null,
        shipmentId: null,
        studentRequestId: null,
        studentId: null,
      },
      start,
    );
    record(a, toLabEvents(a, lab, la, start));
    return a;
  };
  db.labs.forEach((lab, i) => {
    const la = laOf(lab);
    if (!la || lab.lifecycle === 'DEACTIVATED') return;
    const studs = students.get(lab.id) ?? [];
    const start = 30 + (i % 20);
    const bulkCount = i === CLOSING_LAB ? 3 : 6;
    for (let b = 0; b < bulkCount; b++) {
      const item = at(bulkItems, (i + b * 2) % bulkItems.length);
      inLab(item, lab, la, i === CLOSING_LAB ? 4 : int(5, 40), start);
    }
    if (i === CLOSING_LAB) return;
    for (let s = 0; s < 3; s++) {
      const item = newSerialItem((i + s) % 5);
      const a = inLab(item, lab, la, 1, start);
      if (s === 0 && i % 2 === 0 && studs[0]) {
        // A completed borrowing cycle, so the item history shows hand-over and return photos.
        record(a, loanEvents(lab, la, at(studs, 0), item, 1, 'IN_LAB', start - 4, true));
      }
    }
    // Student holdings.
    if (i % 3 === 0 && studs.length >= 2) {
      const item = newSerialItem((i + 3) % 5);
      const student = at(studs, 1);
      const a = addAlloc(
        item,
        {
          quantity: 1,
          status: 'WITH_STUDENT',
          responsibleUserId: student.id,
          labId: lab.id,
          destinationLabId: null,
          shipmentId: null,
          studentRequestId: null,
          studentId: student.id,
        },
        2,
      );
      record(a, [
        ...toLabEvents(a, lab, la, start),
        ...loanEvents(lab, la, student, item, 1, 'WITH_STUDENT', 6, false),
      ]);
      const bulk = at(bulkItems, (i + 1) % bulkItems.length);
      const s2 = at(studs, 2);
      const b2 = addAlloc(
        bulk,
        {
          quantity: 2,
          status: 'WITH_STUDENT',
          responsibleUserId: s2.id,
          labId: lab.id,
          destinationLabId: null,
          shipmentId: null,
          studentRequestId: null,
          studentId: s2.id,
        },
        3,
      );
      record(b2, [
        ...toLabEvents(b2, lab, la, start),
        ...loanEvents(lab, la, s2, bulk, 2, 'WITH_STUDENT', 7, false),
      ]);
    }
  });

  // Specific borrowing statuses so every approved inventory status is represented.
  const scenario = (labIndex: number, serialType: number, status: InventoryStatus) => {
    const lab = labAt(labIndex);
    const la = laOf(lab);
    const student = students.get(lab.id)?.[0];
    if (!la || !student) return;
    const item = newSerialItem(serialType);
    const holder = status === 'RETURNED' ? student.id : la.id;
    const a = addAlloc(
      item,
      {
        quantity: 1,
        status,
        responsibleUserId: holder,
        labId: lab.id,
        destinationLabId: null,
        shipmentId: null,
        studentRequestId: null,
        studentId: status === 'RESERVED_FOR_STUDENT' ? null : student.id,
      },
      0,
    );
    record(a, [
      ...toLabEvents(a, lab, la, 25),
      ...loanEvents(lab, la, student, item, 1, status, 2, false),
    ]);
  };
  scenario(1, 0, 'RESERVED_FOR_STUDENT'); // Bengaluru
  scenario(8, 3, 'HANDED_OVER'); // Jaipur
  scenario(9, 1, 'RETURNED'); // Lucknow
  scenario(11, 3, 'RETURNED'); // Coimbatore

  /* ---------- closing lab (Pune) ---------- */
  const pune = labAt(CLOSING_LAB);
  const puneLa = laOf(pune) as User;
  const puneStudents = students.get(pune.id) ?? [];
  if (puneStudents[0]) {
    const item = at(bulkItems, 6);
    const a = addAlloc(
      item,
      {
        quantity: 2,
        status: 'WITH_STUDENT',
        responsibleUserId: puneStudents[0].id,
        labId: pune.id,
        destinationLabId: null,
        shipmentId: null,
        studentRequestId: null,
        studentId: puneStudents[0].id,
      },
      9,
    );
    record(a, [
      ...toLabEvents(a, pune, puneLa, 40),
      ...loanEvents(pune, puneLa, puneStudents[0], item, 2, 'WITH_STUDENT', 10, false),
    ]);
  }

  /* ---------- shipments ---------- */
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
  const transitAlloc = (
    item: Item,
    quantity: number,
    resp: UUID,
    fromLab: UUID | null,
    toLab: UUID | null,
    status: InventoryStatus = 'IN_TRANSIT',
  ) =>
    addAlloc(
      item,
      {
        quantity,
        status,
        responsibleUserId: resp,
        labId: fromLab,
        destinationLabId: toLab,
        shipmentId: null,
        studentRequestId: null,
        studentId: null,
      },
      1,
    );

  // S1: Central store → Delhi, waiting for acceptance.
  {
    const delhi = labAt(4);
    const a1 = transitAlloc(at(bulkItems, 1), 30, cm.id, null, delhi.id);
    const a2 = transitAlloc(at(bulkItems, 0), 10, cm.id, null, delhi.id);
    const s = addShipment(
      {
        kind: 'CENTRAL_TO_LAB',
        state: 'IN_TRANSIT',
        fromLabId: null,
        toLabId: delhi.id,
        createdById: cm.id,
        senderId: cm.id,
        transferRequestId: null,
        createdAt: dt(2, 15),
        shippedAt: dt(2, 15),
        completedAt: null,
        version: 1,
      },
      [
        {
          itemId: a1.itemId,
          allocationId: a1.id,
          quantitySent: 30,
          quantityAccepted: 0,
          quantityFlagged: 0,
          receivedById: null,
          receivedAt: null,
          flagReason: null,
          flagNote: null,
          flagPhotoId: null,
        },
        {
          itemId: a2.itemId,
          allocationId: a2.id,
          quantitySent: 10,
          quantityAccepted: 0,
          quantityFlagged: 0,
          receivedById: null,
          receivedAt: null,
          flagReason: null,
          flagNote: null,
          flagPhotoId: null,
        },
      ],
    );
    a1.shipmentId = s.id;
    a2.shipmentId = s.id;
    for (const a of [a1, a2])
      record(a, [
        {
          type: 'SHIPMENT_SENT',
          by: cm.id,
          from: 'WITH_CENTRAL_MANAGER',
          to: 'IN_TRANSIT',
          fromResp: cm.id,
          toResp: cm.id,
          toLab: delhi.id,
          daysAgo: 2,
          hh: 15,
          shipmentId: s.id,
        },
      ]);
  }

  // S2: Central store → Chennai, partially received (18 accepted, 2 flagged; one line still on the way).
  {
    const chennai = labAt(2);
    const cla = laOf(chennai) as User;
    const ultra = at(bulkItems, 2);
    const imu = at(bulkItems, 11);
    const accepted = addAlloc(
      ultra,
      {
        quantity: 18,
        status: 'IN_LAB',
        responsibleUserId: cla.id,
        labId: chennai.id,
        destinationLabId: null,
        shipmentId: null,
        studentRequestId: null,
        studentId: null,
      },
      1,
    );
    const flagged = addAlloc(
      ultra,
      {
        quantity: 2,
        status: 'FLAGGED',
        responsibleUserId: cm.id,
        labId: chennai.id,
        destinationLabId: null,
        shipmentId: null,
        studentRequestId: null,
        studentId: null,
      },
      1,
    );
    const pending = transitAlloc(imu, 15, cm.id, null, chennai.id);
    const s = addShipment(
      {
        kind: 'CENTRAL_TO_LAB',
        state: 'IN_TRANSIT',
        fromLabId: null,
        toLabId: chennai.id,
        createdById: cm.id,
        senderId: cm.id,
        transferRequestId: null,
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
          receivedAt: dt(1, 11),
          flagReason: 'DAMAGED',
          flagNote: 'Two sensors arrived with bent pins.',
          flagPhotoId: null,
        },
        {
          itemId: imu.id,
          allocationId: pending.id,
          quantitySent: 15,
          quantityAccepted: 0,
          quantityFlagged: 0,
          receivedById: null,
          receivedAt: null,
          flagReason: null,
          flagNote: null,
          flagPhotoId: null,
        },
      ],
    );
    pending.shipmentId = s.id;
    record(accepted, [
      {
        type: 'SHIPMENT_SENT',
        by: cm.id,
        from: 'WITH_CENTRAL_MANAGER',
        to: 'IN_TRANSIT',
        fromResp: cm.id,
        toResp: cm.id,
        toLab: chennai.id,
        daysAgo: 4,
        hh: 14,
        shipmentId: s.id,
      },
      {
        type: 'ACCEPTED',
        by: cla.id,
        from: 'IN_TRANSIT',
        to: 'IN_LAB',
        fromResp: cm.id,
        toResp: cla.id,
        toLab: chennai.id,
        daysAgo: 1,
        hh: 11,
        shipmentId: s.id,
      },
    ]);
    record(flagged, [
      {
        type: 'FLAGGED',
        by: cla.id,
        from: 'IN_TRANSIT',
        to: 'FLAGGED',
        fromResp: cm.id,
        toResp: cm.id,
        toLab: chennai.id,
        note: 'Two sensors arrived with bent pins.',
        photo: 'FLAG',
        daysAgo: 1,
        hh: 11,
        shipmentId: s.id,
      },
    ]);
    record(pending, [
      {
        type: 'SHIPMENT_SENT',
        by: cm.id,
        from: 'WITH_CENTRAL_MANAGER',
        to: 'IN_TRANSIT',
        fromResp: cm.id,
        toResp: cm.id,
        toLab: chennai.id,
        daysAgo: 4,
        hh: 14,
        shipmentId: s.id,
      },
    ]);
    const flagHist = db.history[db.history.length - 2] as HistoryLine;
    db.problems.push({
      id: mockId('prob', 1),
      source: 'FLAGGED_ON_RECEIPT',
      labId: chennai.id,
      itemId: ultra.id,
      allocationId: flagged.id,
      quantity: 2,
      reportedById: cla.id,
      reportedAt: flagHist.occurredAt,
      note: 'Two sensors arrived with bent pins.',
      photoId: flagHist.photoId,
      historyLineId: flagHist.id,
    });
  }

  // S3: Pune (Closing) hands items back to the Central Manager — waiting for the CM.
  {
    const lines: Omit<ShipmentLine, 'id' | 'shipmentId'>[] = [];
    const allocs: Allocation[] = [];
    const sources: [Item, number][] = [
      [at(bulkItems, 0), 3],
      [at(bulkItems, 2), 2],
      [newSerialItem(0), 1],
    ];
    for (const [item, qty] of sources) {
      const a = transitAlloc(item, qty, puneLa.id, pune.id, null);
      allocs.push(a);
      lines.push({
        itemId: item.id,
        allocationId: a.id,
        quantitySent: qty,
        quantityAccepted: 0,
        quantityFlagged: 0,
        receivedById: null,
        receivedAt: null,
        flagReason: null,
        flagNote: null,
        flagPhotoId: null,
      });
    }
    const s = addShipment(
      {
        kind: 'LAB_HANDBACK',
        state: 'IN_TRANSIT',
        fromLabId: pune.id,
        toLabId: null,
        createdById: puneLa.id,
        senderId: puneLa.id,
        transferRequestId: null,
        createdAt: dt(0, 9, 15),
        shippedAt: dt(0, 9, 15),
        completedAt: null,
        version: 1,
      },
      lines,
    );
    for (const a of allocs) {
      a.shipmentId = s.id;
      record(a, [
        ...toLabEvents(a, pune, puneLa, 50),
        {
          type: 'HANDBACK_SHIPPED',
          by: puneLa.id,
          from: 'IN_LAB',
          to: 'IN_TRANSIT',
          fromResp: puneLa.id,
          toResp: puneLa.id,
          fromLab: pune.id,
          daysAgo: 0,
          hh: 9,
          shipmentId: s.id,
        },
      ]);
    }
  }

  // S4/S5: transfers between labs.
  const transfer = (
    fromIndex: number,
    toIndex: number,
    item: Item,
    qty: number,
    state: 'RESERVED' | 'IN_TRANSIT',
    daysAgo: number,
    requestId: UUID | null,
  ) => {
    const from = labAt(fromIndex);
    const to = labAt(toIndex);
    const la = laOf(from) as User;
    const status: InventoryStatus = state === 'RESERVED' ? 'RESERVED_FOR_TRANSFER' : 'IN_TRANSIT';
    const a = transitAlloc(item, qty, la.id, from.id, to.id, status);
    const s = addShipment(
      {
        kind: 'LAB_TO_LAB',
        state,
        fromLabId: from.id,
        toLabId: to.id,
        createdById: cm.id,
        senderId: la.id,
        transferRequestId: requestId,
        createdAt: dt(daysAgo, 12),
        shippedAt: state === 'IN_TRANSIT' ? dt(daysAgo - 1, 10) : null,
        completedAt: null,
        version: state === 'RESERVED' ? 1 : 2,
      },
      [
        {
          itemId: item.id,
          allocationId: a.id,
          quantitySent: qty,
          quantityAccepted: 0,
          quantityFlagged: 0,
          receivedById: null,
          receivedAt: null,
          flagReason: null,
          flagNote: null,
          flagPhotoId: null,
        },
      ],
    );
    a.shipmentId = s.id;
    const evs: Ev[] = [
      ...toLabEvents(a, from, la, 40),
      {
        type: 'TRANSFER_STARTED',
        by: cm.id,
        from: 'IN_LAB',
        to: 'RESERVED_FOR_TRANSFER',
        fromResp: la.id,
        toResp: la.id,
        fromLab: from.id,
        toLab: to.id,
        daysAgo,
        hh: 12,
        shipmentId: s.id,
      },
    ];
    if (state === 'IN_TRANSIT')
      evs.push({
        type: 'TRANSFER_SHIPPED',
        by: la.id,
        from: 'RESERVED_FOR_TRANSFER',
        to: 'IN_TRANSIT',
        fromResp: la.id,
        toResp: la.id,
        fromLab: from.id,
        toLab: to.id,
        daysAgo: daysAgo - 1,
        hh: 10,
        shipmentId: s.id,
      });
    record(a, evs);
    return s;
  };

  /* ---------- transfer requests ---------- */
  const treq = (
    k: number,
    labIndex: number,
    lines: { description: string; quantity: number }[],
    reason: string,
    daysAgo: number,
    state: 'WAITING' | 'DECLINED' | 'ACTIONED',
    note: string | null,
    shipmentId: UUID | null,
  ) => {
    const lab = labAt(labIndex);
    db.transferRequests.push({
      id: mockId('treq', k),
      labId: lab.id,
      requestedById: lab.labAssociateId as UUID,
      lines: lines.map((l) => ({ ...l, itemId: null })),
      reason,
      state,
      decisionNote: note,
      decidedById: state === 'WAITING' ? null : cm.id,
      decidedAt: state === 'WAITING' ? null : dt(daysAgo - 1, 12),
      resultingShipmentId: shipmentId,
      createdAt: dt(daysAgo, 9, 30),
      version: state === 'WAITING' ? 1 : 2,
    });
  };
  const reserved = transfer(2, 0, at(bulkItems, 2), 8, 'RESERVED', 2, mockId('treq', 5));
  transfer(8, 9, at(bulkItems, 3), 3, 'IN_TRANSIT', 7, null);
  treq(
    1,
    1,
    [
      { description: 'Ultrasonic sensor HC-SR04', quantity: 10 },
      { description: 'Jumper wires (pack of 40)', quantity: 20 },
    ],
    'Two new robotics batches start next week. Current stock covers one batch.',
    2,
    'WAITING',
    null,
    null,
  );
  treq(
    2,
    9,
    [{ description: 'Raspberry Pi 5 (8 GB)', quantity: 4 }],
    'The computer-vision module needs four more boards.',
    1,
    'WAITING',
    null,
    null,
  );
  treq(
    3,
    8,
    [{ description: 'Motor driver L298N', quantity: 2 }],
    'Replacement for the two boards flagged as damaged on receipt.',
    0,
    'WAITING',
    null,
    null,
  );
  treq(
    4,
    5,
    [{ description: 'Depth camera', quantity: 2 }],
    'Students want to try SLAM projects.',
    6,
    'DECLINED',
    'No spare depth cameras this term. Please ask again in January.',
    null,
  );
  treq(
    5,
    0,
    [{ description: 'Ultrasonic sensor HC-SR04', quantity: 8 }],
    'Obstacle-avoidance workshop on Friday.',
    3,
    'ACTIONED',
    null,
    reserved.id,
  );

  // A completed transfer where one unit was flagged on receipt (sender stays responsible).
  {
    const from = labAt(3);
    const to = labAt(1);
    const fromLa = laOf(from) as User;
    const toLa = laOf(to) as User;
    const item = at(bulkItems, 3);
    const flagged = addAlloc(
      item,
      {
        quantity: 1,
        status: 'FLAGGED',
        responsibleUserId: fromLa.id,
        labId: to.id,
        destinationLabId: null,
        shipmentId: null,
        studentRequestId: null,
        studentId: null,
      },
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
        createdAt: dt(6, 12),
        shippedAt: dt(5, 10),
        completedAt: dt(3, 11),
        version: 3,
      },
      [
        {
          itemId: item.id,
          allocationId: flagged.id,
          quantitySent: 5,
          quantityAccepted: 4,
          quantityFlagged: 1,
          receivedById: toLa.id,
          receivedAt: dt(3, 11),
          flagReason: 'DAMAGED',
          flagNote: 'Heat sink cracked on one board.',
          flagPhotoId: null,
        },
      ],
    );
    record(flagged, [
      ...toLabEvents(flagged, from, fromLa, 40),
      {
        type: 'TRANSFER_STARTED',
        by: cm.id,
        from: 'IN_LAB',
        to: 'RESERVED_FOR_TRANSFER',
        fromResp: fromLa.id,
        toResp: fromLa.id,
        fromLab: from.id,
        toLab: to.id,
        daysAgo: 6,
        hh: 12,
        shipmentId: s.id,
      },
      {
        type: 'TRANSFER_SHIPPED',
        by: fromLa.id,
        from: 'RESERVED_FOR_TRANSFER',
        to: 'IN_TRANSIT',
        fromResp: fromLa.id,
        toResp: fromLa.id,
        fromLab: from.id,
        toLab: to.id,
        daysAgo: 5,
        hh: 10,
        shipmentId: s.id,
      },
      {
        type: 'FLAGGED',
        by: toLa.id,
        from: 'IN_TRANSIT',
        to: 'FLAGGED',
        fromResp: fromLa.id,
        toResp: fromLa.id,
        toLab: to.id,
        note: 'Heat sink cracked on one board.',
        daysAgo: 3,
        hh: 11,
        shipmentId: s.id,
      },
    ]);
    const h = db.history[db.history.length - 1] as HistoryLine;
    db.problems.push({
      id: mockId('prob', 2),
      source: 'FLAGGED_ON_RECEIPT',
      labId: to.id,
      itemId: item.id,
      allocationId: flagged.id,
      quantity: 1,
      reportedById: toLa.id,
      reportedAt: h.occurredAt,
      note: 'Heat sink cracked on one board.',
      photoId: null,
      historyLineId: h.id,
    });
  }

  // A return recorded as damaged (status outcome pending Q-03: the mock leaves the item Returned).
  {
    const coimbatore = labAt(11);
    const la = laOf(coimbatore) as User;
    const returned = db.allocations.find(
      (a) => a.labId === coimbatore.id && a.status === 'RETURNED',
    );
    if (returned) {
      const photo = addPhoto('RETURN', la.id, dt(0, 12));
      const h: HistoryLine = {
        id: mockId('hist', next('hist')),
        occurredAt: dt(0, 12, 10),
        eventType: 'RETURN_PROBLEM_RECORDED',
        actorId: la.id,
        itemId: returned.itemId,
        allocationId: returned.id,
        quantity: 1,
        fromStatus: 'RETURNED',
        toStatus: 'RETURNED',
        fromResponsibleId: returned.responsibleUserId,
        toResponsibleId: returned.responsibleUserId,
        fromLabId: coimbatore.id,
        toLabId: coimbatore.id,
        note: 'Gripper servo missing on return.',
        photoId: photo.id,
        shipmentId: null,
        studentRequestId: null,
        auditId: null,
        correlationId: mockId('hist', 0xf10000),
      };
      db.history.push(h);
      db.problems.push({
        id: mockId('prob', 3),
        source: 'RETURN_MISSING_OR_DAMAGED',
        labId: coimbatore.id,
        itemId: returned.itemId,
        allocationId: returned.id,
        quantity: 1,
        reportedById: la.id,
        reportedAt: h.occurredAt,
        note: 'Gripper servo missing on return.',
        photoId: photo.id,
        historyLineId: h.id,
      });
    }
  }

  /* ---------- audits ---------- */
  let auditSeq = 0;
  let lineSeq = 0;
  let missingSeq = 3;
  db.labs.forEach((lab, i) => {
    const la = laOf(lab);
    if (!la || lab.lifecycle !== 'ACTIVE') return;
    const dates = [i % 2 === 0 ? 2 : 4, ...(i % 3 === 0 ? [11] : [])];
    for (const daysAgo of dates) {
      auditSeq += 1;
      const auditId = mockId('audit', auditSeq);
      db.audits.push({
        id: auditId,
        labId: lab.id,
        auditDate: istDate(daysAgo, now),
        startedById: la.id,
        submittedById: la.id,
        submittedAt: dt(daysAgo, 17, 30 + (i % 25)),
        version: 2,
      });
      const held = db.allocations.filter(
        (a) => a.labId === lab.id && (a.status === 'IN_LAB' || a.status === 'WITH_STUDENT'),
      );
      held.forEach((a, k) => {
        lineSeq += 1;
        const item = db.items.find((it) => it.id === a.itemId) as Item;
        const missing = daysAgo <= 4 && ((i === 9 && k === 2) || (i === 5 && k === 1));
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
        if (missing) {
          const h: HistoryLine = {
            id: mockId('hist', next('hist')),
            occurredAt: dt(daysAgo, 17, 40),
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
            note: 'Marked Missing in the audit. Not found on the shelf.',
            photoId: null,
            shipmentId: null,
            studentRequestId: null,
            auditId,
            correlationId: mockId('hist', 0xf20000 + missingSeq),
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
        }
      });
    }
  });

  /* ---------- checklist & day-end ---------- */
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
  let dayEndSeq = 0;
  db.labs.forEach((lab, i) => {
    const la = laOf(lab);
    if (!la || lab.lifecycle === 'DEACTIVATED') return;
    for (let d = 0; d < 8; d++) {
      const closed = d === 0 ? i % 4 !== 0 && lab.lifecycle === 'ACTIVE' : (i + d) % 9 !== 0;
      if (!closed) continue;
      const v = d >= 10 ? at(db.checklists, 0) : at(db.checklists, 1);
      dayEndSeq += 1;
      db.dayEnd.push({
        id: mockId('dayend', dayEndSeq),
        labId: lab.id,
        day: istDate(d, now),
        checklistVersionId: v.id,
        tickedItemIds: v.items.map((x) => x.id),
        closedById: la.id,
        closedAt: dt(d, 17, 20 + (i % 35)),
      });
    }
  });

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
  const chennai = labAt(2);
  const bengaluru = labAt(1);
  const firstProblem = at(db.problems, 0);
  db.alerts.push(
    alert(
      1,
      'HANDBACK_SHIPPED',
      pune.id,
      `${puneLa.name} shipped 6 items back to you.`,
      `/cm/incoming`,
      0,
      9,
      'shipment',
      at(
        db.shipments.filter((s) => s.kind === 'LAB_HANDBACK'),
        0,
      ).id,
    ),
    alert(
      2,
      'TRANSFER_REQUESTED',
      labAt(8).id,
      `${laOf(labAt(8))?.name} asked for a transfer.`,
      '/cm/transfers',
      0,
      8,
      'transferRequest',
      mockId('treq', 3),
    ),
    alert(
      3,
      'FLAGGED_ON_RECEIPT',
      chennai.id,
      `${laOf(chennai)?.name} flagged 2 Ultrasonic sensor HC-SR04 as damaged on receipt.`,
      '/cm/problems',
      1,
      11,
      'problem',
      firstProblem.id,
    ),
    alert(
      4,
      'TRANSFER_REQUESTED',
      labAt(9).id,
      `${laOf(labAt(9))?.name} asked for a transfer.`,
      '/cm/transfers',
      1,
      10,
      'transferRequest',
      mockId('treq', 2),
    ),
    alert(
      5,
      'AUDIT_MISSING',
      labAt(9).id,
      'An audit was submitted with missing items.',
      '/cm/audits',
      4,
      17,
      'audit',
      (db.audits.find((a) => a.labId === labAt(9).id) ?? at(db.audits, 0)).id,
    ),
    alert(
      6,
      'FLAGGED_ON_RECEIPT',
      bengaluru.id,
      `${laOf(bengaluru)?.name} flagged 1 Motor driver L298N as damaged on receipt.`,
      '/cm/problems',
      3,
      11,
      'problem',
      at(db.problems, 1).id,
    ),
  );

  return db;
}
