/**
 * Application services (backend-engineer). The only way pages and API handlers read or change data.
 * Every function takes `ServiceDeps` (db, clock, log) and an `AuthContext` built by src/server/auth.
 * Commands return `CommandResult<T>` and run in one transaction with an idempotency key.
 */
export { runCommand, type CommandResult } from '@/server/services/shared/command';
export type { ServiceDeps } from '@/server/services/shared/context';
export { ServiceError, toApiError } from '@/server/services/shared/errors';
export { labsService } from '@/server/services/labs/labs-service';
export { peopleService } from '@/server/services/people/people-service';
export { stockService } from '@/server/services/stock/stock-service';
export { shipmentsService } from '@/server/services/movement/shipments-service';
export { transfersService } from '@/server/services/movement/transfers-service';
export { handbacksService } from '@/server/services/movement/handbacks-service';
export { checklistService } from '@/server/services/audit/checklist-service';
export { monitoringService } from '@/server/services/overview/monitoring-service';
