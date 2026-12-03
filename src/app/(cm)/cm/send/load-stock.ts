import 'server-only';
import type { StockRow } from '@/contracts';
import type { CentralManagerReads } from '@/data-access/types';
import type { StockQueryView } from '@/data-access/views';

/** Upper bound on rows offered in one Send to lab list (100 per page, the contract's maximum). */
const MAX_PAGES = 30;

/**
 * Every stock row matching `query`, read through the existing stock read page by page. The Send to lab list
 * must offer everything eligible, not just the first page.
 */
export async function listAllStock(
  data: Pick<CentralManagerReads, 'listStock'>,
  query: Omit<StockQueryView, 'page' | 'pageSize'>,
): Promise<StockRow[]> {
  const rows: StockRow[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const res = await data.listStock({ ...query, page, pageSize: 100 });
    rows.push(...res.data);
    if (page >= res.page.totalPages) break;
  }
  return rows;
}
