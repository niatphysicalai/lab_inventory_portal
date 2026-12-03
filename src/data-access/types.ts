/**
 * The Central Manager data-access interface.
 *
 * Screens depend ONLY on these interfaces. Implemented by `src/data-access/service-source.ts` (application
 * services, integration phase); `src/mocks/**` implements them only for tests. (Reads: services; commands: the
 * `/api/v1` client) without touching visual components. Method names mirror docs/architecture/API_CONTRACTS.md §9.
 */
import type {
  ApiList,
  AssignLabStaffRequest,
  AuditDetail,
  AuditListQuery,
  AuditSummary,
  ChecklistQuery,
  ChecklistVersion,
  CreateItemRequest,
  CreateLabRequest,
  CreateShipmentRequest,
  CreateStaffRequest,
  CreateStaffResponse,
  DayEndQuery,
  DeactivateStaffRequest,
  DeclineTransferRequestRequest,
  HistoryLineView,
  ImportResult,
  Item,
  ItemDetail,
  Lab,
  LabDetail,
  LabLifecycleCommand,
  LabListQuery,
  LabSummary,
  ListQuery,
  PhotoUploadResponse,
  ProblemListQuery,
  ProblemView,
  ReceiveShipmentRequest,
  SessionUser,
  Shipment,
  ShipmentListQuery,
  SignInRequest,
  StaffListQuery,
  StaffSummary,
  StartTransferRequest,
  StockRow,
  TransferRequestListQuery,
  UpdateChecklistRequest,
  UpdateLabRequest,
  UpdateStaffRequest,
  UUID,
} from '@/contracts';
import type {
  CommandResult,
  CorrectItemRequest,
  DayEndRowView,
  HomeView,
  ImportPreview,
  LabOption,
  ReceiveResult,
  ShipmentSummaryView,
  ShipmentView,
  StaffDetailView,
  StockQueryView,
  StudentLogView,
  TransferRequestView,
} from '@/data-access/views';
import type { InLabHolderView, MovementQuery, MovementView } from '@/data-access/views-movement';

export interface CentralManagerReads {
  getSessionUser(sessionToken: string | undefined): Promise<SessionUser | null>;
  getHome(): Promise<HomeView>;
  listLabs(query: LabListQuery): Promise<ApiList<LabSummary>>;
  listLabOptions(): Promise<LabOption[]>;
  getLab(id: UUID): Promise<LabDetail | null>;
  listStaff(query: StaffListQuery): Promise<ApiList<StaffSummary>>;
  getStaff(id: UUID): Promise<StaffDetailView | null>;
  listStock(query: StockQueryView): Promise<ApiList<StockRow>>;
  getItem(id: UUID): Promise<ItemDetail | null>;
  listItemHistory(id: UUID, query: ListQuery): Promise<ApiList<HistoryLineView>>;
  /** CA-15: history lines involving a lab (design S-02b History tab). */
  listLabHistory(labId: UUID, query: ListQuery): Promise<ApiList<HistoryLineView>>;
  listShipments(query: ShipmentListQuery): Promise<ApiList<ShipmentSummaryView>>;
  getShipment(id: UUID): Promise<ShipmentView | null>;
  listTransferRequests(query: TransferRequestListQuery): Promise<ApiList<TransferRequestView>>;
  getTransferRequest(id: UUID): Promise<TransferRequestView | null>;
  listProblems(query: ProblemListQuery): Promise<ApiList<ProblemView>>;
  listAudits(query: AuditListQuery): Promise<ApiList<AuditSummary>>;
  getAudit(id: UUID): Promise<AuditDetail | null>;
  getChecklist(query: ChecklistQuery): Promise<ChecklistVersion | null>;
  listDayEnd(query: DayEndQuery): Promise<DayEndRowView[]>;
  getStudentLog(id: UUID): Promise<StudentLogView | null>;
  /** Calendar day in the app timezone (Asia/Kolkata, TD-09) as 'YYYY-MM-DD'. */
  today(): string;

  /* ===== reads: agent1-home (only this agent edits between these markers) ===== */
  getDashboard(): Promise<import('@/data-access/views-home').DashboardView>;
  getNavCounts(): Promise<import('@/data-access/views-home').NavCountsView>;
  /* ===== end agent1-home ===== */

  /* ===== reads: agent2-stock (only this agent edits between these markers) ===== */
  /** Stock page: one row per product with its allocation breakdown (src/data-access/views-stock.ts). */
  listStockGroups(
    query: import('@/data-access/views-stock').StockGroupsQueryInput,
  ): Promise<import('@/data-access/views-stock').StockGroupsView>;
  /* ===== end agent2-stock ===== */

  /* ===== reads: agent3-movement (only this agent edits between these markers) ===== */
  /** D-029: units With Central Manager in the Central Store per item id (items with none are omitted). */
  getCentralAvailability(itemIds: UUID[]): Promise<Record<UUID, number>>;
  /** D-029 request review: campuses holding each item In lab (read-only). */
  listInLabHolders(itemIds: UUID[]): Promise<InLabHolderView[]>;
  /** D-029: Central Store shipments and transfers with accepted / flagged counts (no hand-backs). */
  listMovements(query: MovementQuery): Promise<MovementView[]>;
  /** D-030: the Central Manager's requests to campuses with their progress (newest first). */
  listCentralRequests(query: {
    state?: 'WAITING' | 'ACTIONED';
    labId?: UUID;
  }): Promise<import('@/data-access/views-lm-movement').CentralRequestProgressView[]>;
  getCentralRequest(
    id: UUID,
  ): Promise<import('@/data-access/views-lm-movement').CentralRequestProgressView | null>;
  /** D-030: a campus's In lab stock grouped by product (read-only; reserves nothing). */
  listLabInLabStock(
    labId: UUID,
  ): Promise<import('@/data-access/views-lm-movement').InLabStockGroupView[]>;
  /** D-030: In transit shipments waiting in Incoming (closing hand-backs + campus shipments to the Central Store). */
  countIncomingForCentral(): Promise<number>;
  /** Permanent history lines of one shipment (newest first). */
  getShipmentHistory(id: UUID): Promise<HistoryLineView[]>;
  /* ===== end agent3-movement ===== */

  /* ===== reads: agent4-audits-day-end (only this agent edits between these markers) ===== */
  /** Audits page: lab, inclusive IST date range and "only audits with missing items". */
  listAuditsFiltered(
    query: import('@/data-access/views-audits').AuditsPageQuery,
  ): Promise<ApiList<AuditSummary>>;
  /** Day-End Checklist page: one row per non-deactivated campus with the historical checklist answers. */
  listDayEndChecklist(
    query: DayEndQuery,
  ): Promise<import('@/data-access/views-audits').DayEndChecklistRowView[]>;
  /* ===== end agent4-audits-day-end ===== */

  /* ===== reads: agent5-admin-shell (only this agent edits between these markers) ===== */
  /* ===== end agent5-admin-shell ===== */
}

/** Every mutating command takes an idempotency key (API_CONTRACTS §6). */
export interface CentralManagerCommands {
  signIn(input: SignInRequest): Promise<CommandResult<{ user: SessionUser; sessionToken: string }>>;
  createLab(input: CreateLabRequest, key: string): Promise<CommandResult<Lab>>;
  updateLab(id: UUID, input: UpdateLabRequest, key: string): Promise<CommandResult<Lab>>;
  assignLabStaff(id: UUID, input: AssignLabStaffRequest, key: string): Promise<CommandResult<Lab>>;
  deactivateLab(id: UUID, input: LabLifecycleCommand, key: string): Promise<CommandResult<Lab>>;
  reactivateLab(id: UUID, input: LabLifecycleCommand, key: string): Promise<CommandResult<Lab>>;
  createStaff(input: CreateStaffRequest, key: string): Promise<CommandResult<CreateStaffResponse>>;
  updateStaff(
    id: UUID,
    input: UpdateStaffRequest,
    key: string,
  ): Promise<CommandResult<StaffSummary>>;
  deactivateStaff(
    id: UUID,
    input: DeactivateStaffRequest,
    key: string,
  ): Promise<CommandResult<StaffSummary>>;
  previewStockImport(
    file: { name: string; text: string },
    key: string,
  ): Promise<CommandResult<ImportPreview>>;
  importStock(
    file: { name: string; text: string },
    destinationLabId: UUID | undefined,
    key: string,
  ): Promise<CommandResult<ImportResult>>;
  createItem(input: CreateItemRequest, key: string): Promise<CommandResult<Item>>;
  correctItem(id: UUID, input: CorrectItemRequest, key: string): Promise<CommandResult<Item>>;
  createShipment(input: CreateShipmentRequest, key: string): Promise<CommandResult<Shipment>>;
  receiveShipment(
    id: UUID,
    input: ReceiveShipmentRequest,
    key: string,
  ): Promise<CommandResult<ReceiveResult>>;
  declineTransferRequest(
    id: UUID,
    input: DeclineTransferRequestRequest,
    key: string,
  ): Promise<CommandResult<TransferRequestView>>;
  startTransfer(input: StartTransferRequest, key: string): Promise<CommandResult<Shipment>>;
  updateChecklist(
    input: UpdateChecklistRequest,
    key: string,
  ): Promise<CommandResult<ChecklistVersion>>;
  uploadPhoto(
    file: { name: string; type: string; size: number },
    step: 'FLAG',
    key: string,
  ): Promise<CommandResult<PhotoUploadResponse>>;
}

export type CentralManagerDataSource = CentralManagerReads &
  CentralManagerCommands & {
    /** Identifies the implementation: 'api' in the app; 'mock' only in tests. */
    readonly kind: 'mock' | 'api';
  };
