/**
 * Parser + planner for university-wise component inventory registers (D-031). RULES ONLY — no company data lives in
 * the codebase. The workbook and the decisions file are read at run time from private paths outside the repository.
 *
 * Source semantics (established from the register itself, D-031):
 * - One worksheet per campus; an optional "INDEX" sheet lists labs and their dispatch status.
 * - "Qty"/"QUANTITY" is the quantity dispatched/planned for that campus — NOT verified current stock (remarks and
 *   unticked acknowledgements contradict it). It is imported as "In transit to the campus", Central Manager
 *   responsible, so the campus Lab Manager confirms the real count through the normal receipt (accept / flag).
 * - Columns are mapped by header text; acknowledgement columns stay separate; nothing is summed across columns.
 */
import type { XlsxCell, XlsxSheet } from '@/server/import/workbook/xlsx-reader';

export type SourceField =
  | 'serial_no'
  | 'component'
  | 'category'
  | 'product_link'
  | 'qty'
  | 'sent_previous_time'
  | 'second_procurement_feb17'
  | 'qty_packed_feb17'
  | 'ack_procurement'
  | 'ack_campus'
  | 'remarks';

/** Header text → field (case/spacing-insensitive). Unknown headers are reported, never silently dropped. */
export function mapHeader(text: string): SourceField | null {
  const n = text.replace(/\s+/g, ' ').trim().toLowerCase();
  if (['sr. no', 'sr no', 's.no', 's. no', '**'].includes(n)) return 'serial_no';
  if (n.startsWith('component')) return 'component';
  if (n === 'category') return 'category';
  if (n === 'product link') return 'product_link';
  if (n === 'qty' || n === 'quantity') return 'qty';
  if (n === 'sent previous time') return 'sent_previous_time';
  if (n.startsWith('feb 17') && n.includes('procurement')) return 'second_procurement_feb17';
  if (/^[oq]ty packed on 17th feb/.test(n)) return 'qty_packed_feb17';
  if (n.includes('procurement team')) return 'ack_procurement';
  if (n.includes('campus poc') || n.includes('university poc') || n.includes('uni poc'))
    return 'ack_campus';
  if (n.startsWith('remarks')) return 'remarks';
  return null;
}

/** Harmless normalisation only: case, spacing, punctuation. Variants (R3 vs R4, colours, gear ratios) stay distinct. */
export function productKey(name: string): string {
  return name
    .replace(/�/g, '-')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export type IssueType =
  | 'NO_QUANTITY'
  | 'QTY_NOT_A_WHOLE_NUMBER'
  | 'QTY_NOT_POSITIVE'
  | 'CAMPUS_NOT_ACKNOWLEDGED'
  | 'CAMPUS_ACK_BLANK'
  | 'PROCUREMENT_NOT_ACKNOWLEDGED'
  | 'REMARK'
  | 'STRAY_CELL'
  | 'UNKNOWN_HEADER'
  | 'DUPLICATE_PRODUCT_IN_SHEET'
  | 'COST_UNKNOWN'
  | 'CAMPUS_UNCONFIRMED'
  | 'LINE_SKIPPED_BY_DECISION';

export interface Issue {
  type: IssueType;
  sheet: string;
  /** Row number or cell reference in the source. */
  at: string;
  component?: string;
  detail: string;
  /** true = the line is NOT imported. */
  blocksLine: boolean;
}

export interface SourceLine {
  sheet: string;
  row: number;
  component: string;
  key: string;
  category: string | null;
  productLink: string | null;
  qtyRaw: string | null;
  qty: number | null;
  ackCampus: string | null;
  ackProcurement: string | null;
  sentPreviousTime: string | null;
  secondProcurementFeb17: string | null;
  qtyPackedFeb17: string | null;
  remarks: string[];
}

export interface IndexEntry {
  labNumber: string;
  name: string;
  status: string | null;
}

export interface ParsedRegister {
  indexEntries: IndexEntry[];
  sheets: { name: string; headers: Record<string, string>; lines: SourceLine[] }[];
  issues: Issue[];
}

const QTY_INT = /^\d+(\.0+)?$/;

function rowsOf(cells: XlsxCell[]) {
  const rows = new Map<number, Map<string, XlsxCell>>();
  for (const c of cells) {
    if (!rows.has(c.row)) rows.set(c.row, new Map());
    rows.get(c.row)!.set(c.col, c);
  }
  return [...rows.entries()].sort((a, b) => a[0] - b[0]);
}

function parseIndex(sheet: XlsxSheet): IndexEntry[] {
  const out: IndexEntry[] = [];
  for (const [, cols] of rowsOf(sheet.cells)) {
    const name = cols.get('B')?.value?.trim();
    if (!name || !/^lab\s*\d+/i.test(name)) continue;
    out.push({
      labNumber: name.match(/^lab\s*(\d+)/i)![1]!,
      name,
      status: cols.get('C')?.value?.trim() || null,
    });
  }
  return out;
}

export function parseRegister(
  sheets: XlsxSheet[],
  opts: { indexSheetName?: string } = {},
): ParsedRegister {
  const indexName = (opts.indexSheetName ?? 'INDEX').toLowerCase();
  const issues: Issue[] = [];
  const result: ParsedRegister['sheets'] = [];
  let indexEntries: IndexEntry[] = [];
  for (const sheet of sheets) {
    if (sheet.name.trim().toLowerCase() === indexName) {
      indexEntries = parseIndex(sheet);
      continue;
    }
    const rows = rowsOf(sheet.cells);
    const headerRow = rows.find(([, cols]) =>
      [...cols.values()].some((c) => mapHeader(c.value) === 'component'),
    );
    if (!headerRow) {
      issues.push({
        type: 'UNKNOWN_HEADER',
        sheet: sheet.name,
        at: '1',
        detail: 'No "Component" header found; sheet not imported.',
        blocksLine: true,
      });
      continue;
    }
    const [headerNo, headerCols] = headerRow;
    const colField = new Map<string, SourceField>();
    const headers: Record<string, string> = {};
    for (const [col, cell] of headerCols) {
      const f = mapHeader(cell.value);
      headers[col] = cell.value.replace(/\s+/g, ' ').trim();
      if (f) colField.set(col, f);
      else
        issues.push({
          type: 'UNKNOWN_HEADER',
          sheet: sheet.name,
          at: `${col}${headerNo}`,
          detail: `Column "${headers[col]}" is not recognised; its cells are reported, not imported.`,
          blocksLine: false,
        });
    }
    // A column holding only row numbers with no header (seen in practice) is treated as a serial-number column.
    const lines: SourceLine[] = [];
    const seenKeys = new Map<string, number>();
    // A header-less column holding a run of row numbers (seen in practice) is a serial-number column, not stray data.
    const numericCount = new Map<string, number>();
    for (const [rowNo, cols] of rows)
      if (rowNo > headerNo)
        for (const [col, cell] of cols)
          if (!colField.has(col) && /^\d+(\.0+)?$/.test(cell.value.trim()))
            numericCount.set(col, (numericCount.get(col) ?? 0) + 1);
    const serialLikeCols = new Set([...numericCount].filter(([, n]) => n >= 10).map(([c]) => c));
    for (const [rowNo, cols] of rows) {
      if (rowNo <= headerNo) continue;
      const get = (f: SourceField) => {
        const vals = [...colField.entries()]
          .filter(([, ff]) => ff === f)
          .map(([col]) => cols.get(col)?.value?.trim() ?? '')
          .filter((v) => v !== '');
        return vals;
      };
      for (const [col, cell] of cols) {
        if (
          !colField.has(col) &&
          cell.value.trim() !== '' &&
          !/^\d+(\.0+)?$/.test(cell.value.trim())
        )
          issues.push({
            type: 'STRAY_CELL',
            sheet: sheet.name,
            at: `${col}${rowNo}`,
            detail: `Value outside the table: "${cell.value.trim()}"`,
            blocksLine: false,
          });
        else if (
          !colField.has(col) &&
          /^\d+(\.0+)?$/.test(cell.value.trim()) &&
          !serialLikeCols.has(col)
        )
          issues.push({
            type: 'STRAY_CELL',
            sheet: sheet.name,
            at: `${col}${rowNo}`,
            detail: `Number outside the table: "${cell.value.trim()}"`,
            blocksLine: false,
          });
      }
      const component = (get('component')[0] ?? '').replace(/\s+/g, ' ').trim();
      const qtyRaw = get('qty')[0] ?? null;
      if (!component) continue;
      const line: SourceLine = {
        sheet: sheet.name,
        row: rowNo,
        component,
        key: productKey(component),
        category: get('category')[0] ?? null,
        productLink: get('product_link')[0] ?? null,
        qtyRaw,
        qty: qtyRaw !== null && QTY_INT.test(qtyRaw) ? Number.parseInt(qtyRaw, 10) : null,
        ackCampus: get('ack_campus')[0] ?? null,
        ackProcurement: get('ack_procurement')[0] ?? null,
        sentPreviousTime: get('sent_previous_time')[0] ?? null,
        secondProcurementFeb17: get('second_procurement_feb17')[0] ?? null,
        qtyPackedFeb17: get('qty_packed_feb17')[0] ?? null,
        remarks: get('remarks'),
      };
      const at = String(rowNo);
      if (qtyRaw === null)
        issues.push({
          type: 'NO_QUANTITY',
          sheet: sheet.name,
          at,
          component,
          detail: 'No quantity in the source (blank is not zero).',
          blocksLine: true,
        });
      else if (line.qty === null)
        issues.push({
          type: 'QTY_NOT_A_WHOLE_NUMBER',
          sheet: sheet.name,
          at,
          component,
          detail: `Quantity "${qtyRaw}" is not a whole number.`,
          blocksLine: true,
        });
      else if (line.qty <= 0)
        issues.push({
          type: 'QTY_NOT_POSITIVE',
          sheet: sheet.name,
          at,
          component,
          detail: `Quantity ${line.qty}.`,
          blocksLine: true,
        });
      if ([...colField.values()].includes('ack_campus')) {
        if (line.ackCampus === 'FALSE')
          issues.push({
            type: 'CAMPUS_NOT_ACKNOWLEDGED',
            sheet: sheet.name,
            at,
            component,
            detail: 'Campus acknowledgement unticked.',
            blocksLine: false,
          });
        else if (line.ackCampus === null)
          issues.push({
            type: 'CAMPUS_ACK_BLANK',
            sheet: sheet.name,
            at,
            component,
            detail: 'Campus acknowledgement blank.',
            blocksLine: false,
          });
      }
      if (line.ackProcurement === 'FALSE')
        issues.push({
          type: 'PROCUREMENT_NOT_ACKNOWLEDGED',
          sheet: sheet.name,
          at,
          component,
          detail: 'Procurement acknowledgement unticked.',
          blocksLine: false,
        });
      for (const r of line.remarks)
        if (!/^rec(ei|ie)ved\s*$/i.test(r))
          issues.push({
            type: 'REMARK',
            sheet: sheet.name,
            at,
            component,
            detail: r,
            blocksLine: false,
          });
      const prev = seenKeys.get(line.key);
      if (prev !== undefined)
        issues.push({
          type: 'DUPLICATE_PRODUCT_IN_SHEET',
          sheet: sheet.name,
          at,
          component,
          detail: `Same product name as row ${prev}; both rows are kept as separate lines.`,
          blocksLine: false,
        });
      else seenKeys.set(line.key, rowNo);
      lines.push(line);
    }
    result.push({ name: sheet.name, headers, lines });
  }
  return { indexEntries, sheets: result, issues };
}

/* ------------------------------------------------------------------------------------------------------------ */
/* Decisions file (private JSON, outside the repository) and the import plan                                     */
/* ------------------------------------------------------------------------------------------------------------ */

export interface CampusDecision {
  /** Lab name to create in the portal. Default: the sheet name. */
  labName?: string;
  collegeName?: string;
  location?: string;
  /** Official NxtWave/SSO college identifier, only if known. Default: null (SSO mapping pending). */
  collegeKey?: string | null;
  /** Set true after a person has confirmed the campus identity. Unconfirmed campuses are imported and flagged. */
  confirmed?: boolean;
  /** Do not import this sheet at all. */
  skip?: boolean;
  /** Suggestions written by the template generator (informational). */
  indexCandidates?: string[];
}

export interface Decisions {
  campuses?: Record<string, CampusDecision>;
  /** Groups of product keys confirmed to be the SAME product; the first key's display name is used. */
  equivalentProducts?: string[][];
  /** Unit cost in rupees per product key (after equivalence). Unknown costs import as 0 and are flagged. */
  unitCostRupees?: Record<string, number>;
  /** Per-line overrides, keyed "SHEET!ROW": a corrected whole quantity, or skip. */
  lines?: Record<string, { qty?: number; skip?: boolean; note?: string }>;
}

export interface PlannedLab {
  sheet: string;
  name: string;
  collegeName: string;
  location: string;
  collegeKey: string | null;
  confirmed: boolean;
}

export interface PlannedProduct {
  key: string;
  name: string;
  unitCostPaise: number;
  costKnown: boolean;
  categories: string[];
  productLinks: string[];
  sourceNames: string[];
  totalQuantity: number;
}

export interface PlannedLine {
  sheet: string;
  row: number;
  productKey: string;
  quantity: number;
  /** Plain-language note stored on the history line (source, acknowledgement, remarks). */
  note: string;
}

export interface ImportPlan {
  labs: PlannedLab[];
  products: PlannedProduct[];
  lines: PlannedLine[];
  issues: Issue[];
  totals: {
    sheets: number;
    sourceLines: number;
    importedLines: number;
    skippedLines: number;
    units: number;
  };
}

const DEFAULT_LOCATION = 'Not recorded in the source register';

export function buildPlan(parsed: ParsedRegister, decisions: Decisions = {}): ImportPlan {
  const issues = [...parsed.issues];
  const canon = new Map<string, string>();
  for (const group of decisions.equivalentProducts ?? [])
    for (const k of group) if (group[0]) canon.set(productKey(k), productKey(group[0]));
  const keyOf = (k: string) => canon.get(k) ?? k;
  const blocked = new Set(issues.filter((i) => i.blocksLine).map((i) => `${i.sheet}!${i.at}`));

  const labs: PlannedLab[] = [];
  const products = new Map<string, PlannedProduct>();
  const lines: PlannedLine[] = [];
  let sourceLines = 0;
  let skipped = 0;
  for (const sheet of parsed.sheets) {
    const d = decisions.campuses?.[sheet.name] ?? {};
    if (d.skip) {
      skipped += sheet.lines.length;
      sourceLines += sheet.lines.length;
      issues.push({
        type: 'LINE_SKIPPED_BY_DECISION',
        sheet: sheet.name,
        at: '*',
        detail: 'Whole sheet skipped by decision.',
        blocksLine: true,
      });
      continue;
    }
    const lab: PlannedLab = {
      sheet: sheet.name,
      name: (d.labName ?? sheet.name).trim(),
      collegeName: (d.collegeName ?? d.labName ?? sheet.name).trim(),
      location: (d.location ?? '').trim() || DEFAULT_LOCATION,
      collegeKey: d.collegeKey?.trim() || null,
      confirmed: d.confirmed === true,
    };
    if (!lab.confirmed)
      issues.push({
        type: 'CAMPUS_UNCONFIRMED',
        sheet: sheet.name,
        at: '*',
        detail: `Campus identity not confirmed; created as "${lab.name}" with the SSO college mapping pending.`,
        blocksLine: false,
      });
    let labLines = 0;
    for (const l of sheet.lines) {
      sourceLines++;
      const ref = `${sheet.name}!${l.row}`;
      const o = decisions.lines?.[ref];
      if (o?.skip) {
        skipped++;
        issues.push({
          type: 'LINE_SKIPPED_BY_DECISION',
          sheet: sheet.name,
          at: String(l.row),
          component: l.component,
          detail: o.note ?? 'Skipped by decision.',
          blocksLine: true,
        });
        continue;
      }
      const qty = o?.qty ?? (blocked.has(ref) ? null : l.qty);
      if (qty === null || qty === undefined || !Number.isInteger(qty) || qty <= 0) {
        skipped++;
        continue;
      }
      const key = keyOf(l.key);
      if (!products.has(key))
        products.set(key, {
          key,
          name: l.component,
          unitCostPaise: 0,
          costKnown: false,
          categories: [],
          productLinks: [],
          sourceNames: [],
          totalQuantity: 0,
        });
      const p = products.get(key)!;
      p.totalQuantity += qty;
      if (l.category && !p.categories.includes(l.category)) p.categories.push(l.category);
      if (l.productLink && !p.productLinks.includes(l.productLink))
        p.productLinks.push(l.productLink);
      if (!p.sourceNames.includes(l.component)) p.sourceNames.push(l.component);
      const facts = [
        `Opening balance from the inventory register, sheet "${sheet.name}" row ${l.row}`,
        `quantity as dispatched: ${l.qtyRaw}${o?.qty !== undefined ? ` (corrected to ${o.qty} by decision)` : ''}`,
        l.ackCampus !== null
          ? `campus acknowledgement: ${l.ackCampus === 'TRUE' ? 'ticked' : 'not ticked'}`
          : null,
        l.ackProcurement !== null
          ? `procurement acknowledgement: ${l.ackProcurement === 'TRUE' ? 'ticked' : 'not ticked'}`
          : null,
        l.sentPreviousTime ? `sent previous time: ${l.sentPreviousTime}` : null,
        l.secondProcurementFeb17 ? `17 Feb 2026 procurement: ${l.secondProcurementFeb17}` : null,
        l.qtyPackedFeb17 ? `quantity packed 17 Feb 2026: ${l.qtyPackedFeb17}` : null,
        ...l.remarks.map((r) => `remark: ${r}`),
      ].filter(Boolean);
      lines.push({
        sheet: sheet.name,
        row: l.row,
        productKey: key,
        quantity: qty,
        note: facts.join('; '),
      });
      labLines++;
    }
    if (labLines > 0) labs.push(lab);
  }
  for (const p of products.values()) {
    // Display name: the first key in an equivalence group if given; otherwise the first spelling seen.
    const cost = decisions.unitCostRupees?.[p.key];
    if (typeof cost === 'number' && Number.isFinite(cost) && cost >= 0) {
      p.unitCostPaise = Math.round(cost * 100);
      p.costKnown = true;
    } else
      issues.push({
        type: 'COST_UNKNOWN',
        sheet: '*',
        at: '*',
        component: p.name,
        detail:
          'No unit cost in the source; imported as ₹0 and marked "cost unknown" for correction.',
        blocksLine: false,
      });
  }
  return {
    labs,
    products: [...products.values()],
    lines,
    issues,
    totals: {
      sheets: parsed.sheets.length,
      sourceLines,
      importedLines: lines.length,
      skippedLines: skipped,
      units: lines.reduce((s, l) => s + l.quantity, 0),
    },
  };
}

/** Suggests INDEX entries for a sheet name by whole-word overlap (a suggestion for a person to confirm, never applied). */
export function indexCandidates(sheetName: string, entries: IndexEntry[]): string[] {
  const words = (s: string) =>
    new Set(
      s
        .toLowerCase()
        .replace(/[^a-z0-9 ]+/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length > 2 && !['lab', 'university', 'the', 'and', 'campus'].includes(w)),
    );
  const sw = words(sheetName);
  const initials = sheetName.replace(/[^A-Za-z]/g, '').toUpperCase();
  return entries
    .filter((e) => {
      const inner = e.name.replace(/^lab\s*\d+\s*\(/i, '').replace(/\)\s*$/, '');
      const ew = words(inner);
      const overlap = [...sw].some(
        (w) => ew.has(w) || [...ew].some((x) => x.startsWith(w) || w.startsWith(x)),
      );
      const ini = inner
        .split(/[\s(]+/)
        .filter((w) => /^[A-Za-z]/.test(w))
        .map((w) => w[0]!.toUpperCase())
        .join('');
      return overlap || (initials.length >= 3 && ini.includes(initials));
    })
    .map((e) => `${e.name}${e.status ? ` — ${e.status}` : ''}`);
}
