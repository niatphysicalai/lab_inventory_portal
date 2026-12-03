import type { Role } from '@/contracts/domain/enums';

/**
 * Where each role lands after signing in (D-030). Roles without screens yet (Instructor, Student) have none:
 * they are told their screens are not available. Role always comes from the authenticated account.
 */
export function homePathFor(role: Role): '/cm' | '/lm' | null {
  if (role === 'CENTRAL_MANAGER') return '/cm';
  if (role === 'LAB_ASSOCIATE') return '/lm';
  return null;
}
