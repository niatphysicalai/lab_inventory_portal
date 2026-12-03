import 'server-only';
import { requireLabManager } from '@/data-access/lm-server';
import type { LmHomeSummary, LmNavCounts } from '@/data-access/lm/home-views';
import { lmHomeService } from '@/server/services/lm/lm-home-service';

/** Home summary for the signed-in Lab Manager's own lab (lab comes from the session only). */
export async function getLmHomeSummary(): Promise<LmHomeSummary> {
  const { deps, ctx } = await requireLabManager();
  return lmHomeService.summary(deps, ctx);
}

/** Sidebar badge counts (same definitions as Home). */
export async function getLmNavCounts(): Promise<LmNavCounts> {
  const { deps, ctx } = await requireLabManager();
  return lmHomeService.navCounts(deps, ctx);
}
