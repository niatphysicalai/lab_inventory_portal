/**
 * View shapes for student hand-over and returns (FR-14, FR-15, D-030). Isomorphic: no server imports.
 * Produced by src/server/services/borrowing and read by Lab Manager pages and Home (Agent 2).
 */
import type { HistoryLineView } from '@/contracts';
import type { InventoryStatus, PhotoPosition, RequestStatus } from '@/contracts/domain/enums';

/** Display labels for the four handover photo slots (D-030). */
export const PHOTO_POSITION_LABEL: Readonly<Record<PhotoPosition, string>> = {
  FRONT: 'Front view',
  BACK: 'Back view',
  LEFT: 'Left side',
  RIGHT: 'Right side',
};

export interface PersonRef {
  id: string;
  name: string;
}

export interface BorrowingPhoto {
  photoId: string;
  /** Authorised photo route (`/api/v1/photos/:id`). */
  url: string;
}

/** One student request (one item line) as the Lab Manager sees it. */
export interface BorrowingRequestSummary {
  id: string;
  version: number;
  status: RequestStatus;
  lab: PersonRef;
  student: PersonRef & { studentNumber: string | null };
  item: {
    id: string;
    name: string;
    serialOrTag: string | null;
    unitCostPaise: number;
    isConsumable: boolean;
  };
  quantity: number;
  reason: string;
  instructor: PersonRef | null;
  requestedAt: string;
  approvedAt: string | null;
  dueAt: string | null;
  isOverdue: boolean;
  /** Units of this request per current inventory status. */
  units: Partial<Record<InventoryStatus, number>>;
  handedOverAt: string | null;
  returnStartedAt: string | null;
  /** A missing or damaged return was recorded (shown in Problems). */
  problemRecorded: boolean;
}

export interface BorrowingRequestDetail extends BorrowingRequestSummary {
  /** The four handover photos by position (D-030); empty before hand-over. */
  returnPhotos: Partial<Record<PhotoPosition, BorrowingPhoto>>;
  handoverPhotos: Partial<Record<PhotoPosition, BorrowingPhoto>>;
  /**
   * Records handed over before D-030 (development seed) have one history photo and no four-photo set; it is
   * shown here so the original evidence is still visible.
   */
  legacyHandoverPhoto: BorrowingPhoto | null;
  history: HistoryLineView[];
  /** Responsible person now (the Lab Manager until the student accepts; then the student). */
  responsible: PersonRef | null;
}

export interface BorrowingList {
  count: number;
  items: BorrowingRequestSummary[];
}

export interface HandOverInput {
  version?: number;
  photos: Partial<Record<PhotoPosition, string>>;
}

export interface HandOverResult {
  requestId: string;
  quantity: number;
  status: 'HANDED_OVER';
}

export interface AcceptReturnInput {
  version?: number;
  photos: Partial<Record<PhotoPosition, string>>;
  note?: string;
}

export interface AcceptReturnResult {
  requestId: string;
  quantity: number;
}

export interface ReturnProblemInput {
  version?: number;
  reason: 'MISSING' | 'DAMAGED';
  note: string;
  photoId: string;
}

export interface ReturnProblemResult {
  requestId: string;
  problemIds: string[];
}
