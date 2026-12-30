/**
 * Isomorphic view models for Student pages (Home, Stock, Request, My items, My profile).
 * No server imports. Plain-language presentation helpers keep request lifecycle distinct from inventory statuses.
 */
import type {
  HistoryLineView,
  InventoryStatus,
  PhotoPosition,
  RequestStatus,
  UUID,
} from '@/contracts';
import type { BorrowingPhoto } from '@/data-access/views-lm-borrowing';

export interface StudentLabContext {
  id: UUID;
  name: string;
  collegeName: string;
  location: string;
  lifecycle: 'ACTIVE' | 'CLOSING' | 'DEACTIVATED';
}

export interface StudentNavCounts {
  awaitingAcceptance: number;
}

/** Student-facing available catalog entry (In lab only; no internal cost or other-campus info). */
export interface StudentCatalogItem {
  /** Item id used when submitting a borrowing request. */
  itemId: UUID;
  name: string;
  serialized: boolean;
  serialOrTag: string | null;
  imageUrl?: string | null;
  availableQuantity: number;
  /** Descriptive extra columns already present on the item (e.g. Category). */
  extra: Record<string, string>;
}

/** One borrowing request belonging to the authenticated student. */
export interface StudentBorrowingRecord {
  id: UUID;
  version: number;
  status: RequestStatus;
  item: { id: UUID; name: string; serialOrTag: string | null; imageUrl?: string | null };
  lab: { id: UUID; name: string };
  quantity: number;
  reason: string;
  decisionNote: string | null;
  requestedAt: string;
  decidedAt: string | null;
  dueAt: string | null;
  isOverdue: boolean;
  handedOverAt: string | null;
  acceptedAt: string | null;
  returnStartedAt: string | null;
  returnedAcceptedAt: string | null;
  /** Units of this request per current inventory status. */
  units: Partial<Record<InventoryStatus, number>>;
  /** Four-sided handover evidence photos (Front, Back, Left side, Right side). */
  handoverPhotos: Partial<Record<PhotoPosition, BorrowingPhoto>>;
  /** Single handover photo from earlier seed records before the 4-photo update. */
  legacyHandoverPhoto: BorrowingPhoto | null;
  /** Return inspection photo recorded by the Lab Manager on accept or problem. */
  returnPhoto: BorrowingPhoto | null;
  /** Discrepancy note if the Lab Manager recorded a missing/damaged return. */
  problemNote: string | null;
  problemRecorded: boolean;
}

export interface StudentRequestDetailData extends StudentBorrowingRecord {
  history: HistoryLineView[];
  labNames: Record<string, string>;
}

export interface StudentHomeData {
  student: { id: UUID; name: string };
  lab: StudentLabContext | null;
  labActive: boolean;
  /** Every request except cancelled ones, newest first. */
  requests: StudentBorrowingRecord[];
}

export interface StudentStockPageData {
  lab: StudentLabContext | null;
  labActive: boolean;
  items: StudentCatalogItem[];
  totalAvailableItems: number;
  query: string;
}

export interface StudentRequestPageData {
  lab: StudentLabContext | null;
  labActive: boolean;
  availableItems: StudentCatalogItem[];
  preselectedItemId: UUID | null;
  requests: StudentBorrowingRecord[];
  userPhone: string | null;
  userEmail: string | null;
}

export interface StudentMyItemsPageData {
  lab: StudentLabContext | null;
  awaitingAcceptance: StudentBorrowingRecord[];
  currentlyHeld: StudentBorrowingRecord[];
  returnsInProgress: StudentBorrowingRecord[];
  borrowingHistory: StudentBorrowingRecord[];
}

export interface StudentProfileData {
  name: string;
  email: string | null;
  phone: string | null;
  studentId: string | null;
  collegeId: string | null;
  collegeName: string | null;
  lab: StudentLabContext | null;
}

/**
 * Plain-language summary of a student's request + inventory progress (presentation copy only;
 * does not invent new backend statuses).
 */
export function describeStudentRequestProgress(r: StudentBorrowingRecord): {
  label: string;
  tone: 'neutral' | 'success' | 'info' | 'warning' | 'reserved' | 'danger';
  nextStep: string;
} {
  if (r.status === 'WAITING') {
    return {
      label: 'Waiting for Instructor approval',
      tone: 'warning',
      nextStep:
        'Your Instructor will review this request. Equipment is not reserved until approved.',
    };
  }
  if (r.status === 'REJECTED') {
    return {
      label: 'Rejected',
      tone: 'danger',
      nextStep: r.decisionNote
        ? `Instructor note: ${r.decisionNote}`
        : 'This request was not approved.',
    };
  }
  if (r.status === 'CANCELLED') {
    return {
      label: 'Cancelled',
      tone: 'neutral',
      nextStep: 'You cancelled this request before approval.',
    };
  }
  if ((r.units.HANDED_OVER ?? 0) > 0) {
    return {
      label: 'Ready for you to accept',
      tone: 'warning',
      nextStep: 'Review the handover photos and confirm that you received the equipment.',
    };
  }
  if ((r.units.WITH_STUDENT ?? 0) > 0) {
    return {
      label: 'With student',
      tone: 'info',
      nextStep: 'You are responsible for this equipment until the Lab Manager accepts its return.',
    };
  }
  if ((r.units.RETURNED ?? 0) > 0) {
    return {
      label: r.problemRecorded ? 'Returned — discrepancy recorded' : 'Return in progress',
      tone: r.problemRecorded ? 'danger' : 'warning',
      nextStep: r.problemRecorded
        ? 'The Lab Manager recorded a discrepancy on this return. Responsibility stays with you.'
        : 'Bring the equipment to your Lab Manager. You remain responsible until they accept it.',
    };
  }
  if (r.status === 'APPROVED') {
    return {
      label: 'Approved — waiting for Lab Manager handover',
      tone: 'reserved',
      nextStep: 'Reserved for you. Visit your campus lab so the Lab Manager can hand it over.',
    };
  }
  return {
    label: 'Returned and completed',
    tone: 'success',
    nextStep: 'The Lab Manager inspected and accepted the returned equipment.',
  };
}
