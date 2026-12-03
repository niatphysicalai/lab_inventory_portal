import 'server-only';
import { requireLabManager } from '@/data-access/lm-server';
import type { LabItemView, LabStockView } from '@/data-access/lm/stock-views';
import type { ApiList } from '@/contracts/api/common';
import type { HistoryLineView } from '@/contracts/api/stock';
import { labStockService } from '@/server/services/stock/lab-stock-service';

/** Stock at the signed-in Lab Manager's lab. The lab is never read from the URL. */
export async function listLabStock(query: unknown): Promise<LabStockView> {
  const { deps, ctx } = await requireLabManager();
  return labStockService.list(deps, ctx, query);
}

/** An item as seen from this lab, or null when this lab has none of it. */
export async function getLabItem(itemId: string): Promise<LabItemView | null> {
  const { deps, ctx } = await requireLabManager();
  return labStockService.item(deps, ctx, itemId);
}

/** History lines of the item that involve this lab. */
export async function listLabItemHistory(
  itemId: string,
  query: unknown,
): Promise<ApiList<HistoryLineView> & { labNames: Record<string, string> }> {
  const { deps, ctx } = await requireLabManager();
  return labStockService.itemHistory(deps, ctx, itemId, query);
}
