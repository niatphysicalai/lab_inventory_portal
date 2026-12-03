/**
 * PostgreSQL enums generated from the shared contract enumerations (🔒 src/contracts/domain/enums.ts),
 * so the database can only ever hold approved values (e.g. exactly the nine PRD inventory statuses).
 */
import { pgEnum } from 'drizzle-orm/pg-core';
import {
  ACCOUNT_STATUSES,
  AUDIT_GROUPS,
  AUDIT_MARKS,
  FLAG_REASONS,
  HISTORY_EVENT_TYPES,
  INVENTORY_STATUSES,
  LAB_LIFECYCLES,
  PHOTO_CONTENT_TYPES,
  PHOTO_STEPS,
  PROBLEM_SOURCES,
  REQUEST_STATUSES,
  ROLES,
  SHIPMENT_KINDS,
  SHIPMENT_STATES,
  TRANSFER_REQUEST_STATES,
  CENTRAL_REQUEST_STATES,
  PHOTO_POSITIONS,
} from '@/contracts/domain/enums';

export const roleEnum = pgEnum('role', ROLES);
export const accountStatusEnum = pgEnum('account_status', ACCOUNT_STATUSES);
export const inventoryStatusEnum = pgEnum('inventory_status', INVENTORY_STATUSES);
export const labLifecycleEnum = pgEnum('lab_lifecycle', LAB_LIFECYCLES);
export const requestStatusEnum = pgEnum('request_status', REQUEST_STATUSES);
export const shipmentKindEnum = pgEnum('shipment_kind', SHIPMENT_KINDS);
export const shipmentStateEnum = pgEnum('shipment_state', SHIPMENT_STATES);
export const transferRequestStateEnum = pgEnum('transfer_request_state', TRANSFER_REQUEST_STATES);
export const centralRequestStateEnum = pgEnum('central_request_state', CENTRAL_REQUEST_STATES);
export const photoPositionEnum = pgEnum('photo_position', PHOTO_POSITIONS);
export const photoStepEnum = pgEnum('photo_step', PHOTO_STEPS);
export const photoContentTypeEnum = pgEnum('photo_content_type', PHOTO_CONTENT_TYPES);
export const historyEventTypeEnum = pgEnum('history_event_type', HISTORY_EVENT_TYPES);
export const auditGroupEnum = pgEnum('audit_group', AUDIT_GROUPS);
export const auditMarkEnum = pgEnum('audit_mark', AUDIT_MARKS);
export const problemSourceEnum = pgEnum('problem_source', PROBLEM_SOURCES);
export const flagReasonEnum = pgEnum('flag_reason', FLAG_REASONS);
