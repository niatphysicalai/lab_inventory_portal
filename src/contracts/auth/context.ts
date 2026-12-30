/**
 * Authentication context — 🔒 contract (docs/architecture/API_CONTRACTS.md §2, AUTHENTICATION.md §3–4).
 * Built ONLY by src/server/auth/context.ts from the session and database. Never from request input.
 */
import type { Role } from '@/contracts/domain/enums';
import type { UUID } from '@/contracts/domain/entities';
import type { Permission } from '@/contracts/auth/permissions';

export type LabScope =
  /** Central Manager */
  | { kind: 'ALL' }
  /** Lab Associate (0..1 lab) or Instructor (0..n labs) */
  | { kind: 'LABS'; labIds: readonly UUID[] }
  /** Student: own college's lab, if any */
  | { kind: 'STUDENT_LAB'; labId: UUID | null; labActive: boolean };

export interface AuthContext {
  userId: UUID;
  role: Role;
  name: string;
  sessionId: string;
  labScope: LabScope;
  permissions: ReadonlySet<Permission>;
  requestId: string;
}

/** Minimal user shape returned to the browser. */
export interface SessionUser {
  id: UUID;
  name: string;
  role: Role;
  niatId: string | null;
  email: string | null;
  phone: string | null;
}
