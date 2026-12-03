import type { AuthContext } from '@/contracts/auth/context';
import { forbidden } from '@/server/services/shared/errors';

/**
 * The one lab a Lab Manager works in, taken ONLY from the authenticated context (D-014). Any other shape
 * (Central Manager, student, a staff account without a lab) is refused: these services are for a campus.
 */
export function labIdOf(ctx: AuthContext): string {
  const scope = ctx.labScope;
  if (ctx.role !== 'LAB_ASSOCIATE' || scope.kind !== 'LABS' || !scope.labIds[0]) throw forbidden();
  return scope.labIds[0];
}
