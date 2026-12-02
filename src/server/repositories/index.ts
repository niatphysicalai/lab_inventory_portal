/**
 * Data repositories — owned by database-engineer. Data access only: no business rules (those live in
 * src/domain and src/server/services). Every write that changes a versioned row checks `expectedVersion`.
 * Append-only tables (history, photos, problems, day-end, checklist versions) have no update/delete methods.
 */
export * from '@/server/repositories/types';
export * from '@/server/repositories/access/people-and-labs';
export * from '@/server/repositories/inventory/allocations';
export * from '@/server/repositories/inventory/items';
export * from '@/server/repositories/inventory/history';
export * from '@/server/repositories/movement/shipments';
export * from '@/server/repositories/audit/records';
export * from '@/server/repositories/overview/records';
