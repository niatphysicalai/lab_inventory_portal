import type { Role } from '@/contracts/domain/enums';

/**
 * Where each role lands after signing in (D-030). Role always comes from the authenticated account.
 */
export function homePathFor(role: Role): '/cm' | '/lm' | '/instructor' | '/student' {
  if (role === 'CENTRAL_MANAGER') return '/cm';
  if (role === 'LAB_ASSOCIATE') return '/lm';
  if (role === 'INSTRUCTOR') return '/instructor';
  return '/student';
}
