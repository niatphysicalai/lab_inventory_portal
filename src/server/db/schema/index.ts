/**
 * Drizzle schema barrel — owned by database-engineer (🔒 contract). See docs/database/SCHEMA.md.
 * Table-level integrity is declared here; cross-row rules (triggers) live in db/migrations/0001_integrity.sql.
 */
export * from '@/server/db/schema/enums';
export * from '@/server/db/schema/access';
export * from '@/server/db/schema/inventory';
export * from '@/server/db/schema/movement';
export * from '@/server/db/schema/borrowing';
export * from '@/server/db/schema/audit';
export * from '@/server/db/schema/overview';
