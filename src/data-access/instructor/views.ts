/**
 * Isomorphic view models for Instructor pages (Home, Requests to approve, Stock, Student records).
 * No server imports; shared between Server Components, Client Components, and data-access queries.
 */
import type {
  HistoryLineView,
  InventoryStatus,
  PhotoPosition,
  RequestStatus,
  Role,
  UUID,
} from '@/contracts';
import type { BorrowingPhoto, PersonRef } from '@/data-access/views-lm-borrowing';

export interface AssignedLabRef {
  id: UUID;
  name: string;
  collegeName: string;
  location: string;
  lifecycle: 'ACTIVE' | 'CLOSING' | 'DEACTIVATED';
}

export interface InstructorNavCounts {
  pendingRequests: number;
}

export interface InstructorRequestSummary {
  id: UUID;
  version: number;
  status: RequestStatus;
  lab: { id: UUID; name: string };
  student: { id: UUID; name: string; studentNumber: string | null };
  item: { id: UUID; name: string; serialOrTag: string | null; imageUrl?: string | null };
  quantity: number;
  /** Current units In lab at this campus right now (advisory; backend revalidates under lock on approve). */
  availableInLab: number;
  reason: string;
  decisionNote: string | null;
  instructor: PersonRef | null;
  requestedAt: string;
  decidedAt: string | null;
  /** Units of this request per current inventory status. */
  units: Partial<Record<InventoryStatus, number>>;
}

export interface InstructorRequestDetail extends InstructorRequestSummary {
  handoverPhotos: Partial<Record<PhotoPosition, BorrowingPhoto>>;
  legacyHandoverPhoto: BorrowingPhoto | null;
  history: HistoryLineView[];
  responsible: PersonRef | null;
}

export interface InstructorHomeData {
  instructor: { id: UUID; name: string; email: string | null };
  assignedLabs: AssignedLabRef[];
  selectedLabId: UUID | null;
  pendingCount: number;
  totalPendingAcrossLabs: number;
  pendingRequests: InstructorRequestSummary[];
}

export interface InstructorRequestsPageData {
  assignedLabs: AssignedLabRef[];
  requests: InstructorRequestSummary[];
  countsByStatus: {
    WAITING: number;
    APPROVED: number;
    REJECTED: number;
    OTHER: number;
  };
}

export interface InstructorStockAllocationView {
  allocationId: UUID;
  itemId: UUID;
  serialOrTag: string | null;
  quantity: number;
  status: InventoryStatus;
  lab: { id: UUID; name: string };
  movement: { direction: 'FROM' | 'TO'; place: string } | null;
  responsible: { id: UUID; name: string; role: Role };
  student: { id: UUID; name: string } | null;
}

export interface InstructorStockGroupView {
  key: string;
  name: string;
  serialized: boolean;
  imageUrl?: string | null;
  itemId: UUID | null;
  totalQuantity: number;
  availableQuantity: number;
  matchingQuantity: number;
  allocationCount: number;
  labNames: string[];
  allocations: InstructorStockAllocationView[];
}

export interface InstructorStockPageData {
  assignedLabs: AssignedLabRef[];
  data: InstructorStockGroupView[];
  page: { page: number; pageSize: number; total: number; totalPages: number };
  filtered: boolean;
}

export interface InstructorItemDetailView {
  item: {
    id: UUID;
    name: string;
    serialOrTag: string | null;
    imageUrl?: string | null;
    unitCostPaise: number;
    createdAt: string;
    extra: Record<string, string>;
  };
  allocations: InstructorStockAllocationView[];
  totalQuantityInScope: number;
  availableQuantityInScope: number;
  history: HistoryLineView[];
  labNames: Record<string, string>;
}

export interface InstructorStudentSummary {
  id: UUID;
  name: string;
  studentNumber: string | null;
  collegeName: string | null;
  lab: { id: UUID; name: string };
  currentlyHeldUnits: number;
  awaitingAcceptanceUnits: number;
  returningUnits: number;
  pendingRequestCount: number;
}

export interface InstructorStudentRecordsPageData {
  assignedLabs: AssignedLabRef[];
  students: InstructorStudentSummary[];
}

export interface InstructorStudentRequestRecord {
  id: UUID;
  item: { id: UUID; name: string; serialOrTag: string | null };
  quantity: number;
  status: RequestStatus;
  reason: string;
  decisionNote: string | null;
  requestedAt: string;
  decidedAt: string | null;
  handedOverAt: string | null;
  acceptedAt: string | null;
  returnStartedAt: string | null;
  returnedAcceptedAt: string | null;
  handoverPhotos: Partial<Record<PhotoPosition, BorrowingPhoto>>;
  legacyHandoverPhoto: BorrowingPhoto | null;
  returnPhoto: BorrowingPhoto | null;
  problemNote: string | null;
}

export interface InstructorStudentDetailData {
  student: {
    id: UUID;
    name: string;
    studentId: string | null;
    phone?: string | null;
    collegeName: string | null;
    lab: { id: UUID; name: string } | null;
  };
  holding: {
    allocationId: UUID;
    itemId: UUID;
    name: string;
    serialOrTag: string | null;
    quantity: number;
    status: InventoryStatus;
    lab: { id: UUID; name: string } | null;
    responsible: { id: UUID; name: string; role: Role };
  }[];
  requests: InstructorStudentRequestRecord[];
  history: HistoryLineView[];
  labNames: Record<string, string>;
}
