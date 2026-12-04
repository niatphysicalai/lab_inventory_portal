/**
 * Minimal, read-only .xlsx reader (no third-party dependency). Reads the workbook's zip container with Node's
 * built-in zlib and returns every sheet's non-empty cells as text. It never writes the workbook.
 *
 * Supported: shared strings, inline strings, numbers, booleans (checkboxes), formula results (cached values),
 * sheet visibility. Not needed for inventory registers and not supported: styles/number formats, charts, images.
 *
 * The importer reads the workbook at run time from a path outside the repository; no workbook data is stored in
 * the codebase.
 */
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';

export interface XlsxCell {
  /** Column letters, e.g. "B". */
  col: string;
  row: number;
  /** Cell text as stored: numbers as written by Excel ("10" or "5.5"), booleans as "TRUE"/"FALSE". */
  value: string;
  kind: 'string' | 'number' | 'boolean' | 'error';
}

export interface XlsxSheet {
  name: string;
  visible: boolean;
  cells: XlsxCell[];
}

/** Reads every file inside a zip archive (stored or deflated entries). */
function unzip(buf: Buffer): Map<string, Buffer> {
  const files = new Map<string, Buffer>();
  // End of central directory record: signature 0x06054b50, searched from the end (comment ≤ 64 KiB).
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65_557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0)
    throw new Error('This file is not a valid .xlsx workbook (zip directory not found).');
  const entries = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < entries; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50)
      throw new Error('This file is not a valid .xlsx workbook (bad zip entry).');
    const method = buf.readUInt16LE(p + 10);
    const compSize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const localOffset = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nameLen).toString('utf8');
    const lNameLen = buf.readUInt16LE(localOffset + 26);
    const lExtraLen = buf.readUInt16LE(localOffset + 28);
    const start = localOffset + 30 + lNameLen + lExtraLen;
    const data = buf.subarray(start, start + compSize);
    if (method === 0) files.set(name, Buffer.from(data));
    else if (method === 8) files.set(name, inflateRawSync(data));
    else throw new Error(`Unsupported compression in workbook entry ${name}.`);
    p += 46 + nameLen + extraLen + commentLen;
  }
  return files;
}

const decode = (s: string) =>
  s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&amp;/g, '&');

/** Concatenates every <t>…</t> run inside a fragment (rich text keeps its plain text only). */
const textRuns = (xml: string) =>
  [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>|<t(?:\s[^>]*)?\/>/g)]
    .map((m) => decode(m[1] ?? ''))
    .join('');

const attr = (tag: string, name: string) =>
  tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? null;

function resolveTarget(base: string, target: string) {
  if (target.startsWith('/')) return target.slice(1);
  const parts = base.split('/').slice(0, -1);
  for (const seg of target.split('/')) {
    if (seg === '..') parts.pop();
    else if (seg !== '.') parts.push(seg);
  }
  return parts.join('/');
}

export function readXlsx(path: string): XlsxSheet[] {
  const files = unzip(readFileSync(path));
  const get = (name: string) => files.get(name)?.toString('utf8');
  const wb = get('xl/workbook.xml');
  if (!wb) throw new Error('This file is not a valid .xlsx workbook (workbook.xml missing).');
  const rels = new Map<string, string>();
  for (const m of (get('xl/_rels/workbook.xml.rels') ?? '').matchAll(/<Relationship\b[^>]*>/g))
    rels.set(attr(m[0], 'Id') ?? '', resolveTarget('xl/workbook.xml', attr(m[0], 'Target') ?? ''));
  const shared: string[] = [];
  for (const m of (get('xl/sharedStrings.xml') ?? '').matchAll(/<si>([\s\S]*?)<\/si>/g))
    shared.push(textRuns(m[1]!));

  const sheets: XlsxSheet[] = [];
  for (const m of wb.matchAll(/<sheet\b[^>]*\/?>/g)) {
    const tag = m[0];
    const name = decode(attr(tag, 'name') ?? '');
    const part = rels.get(attr(tag, 'r:id') ?? '');
    const xml = part ? get(part) : undefined;
    if (!xml) throw new Error(`Worksheet "${name}" could not be read.`);
    const cells: XlsxCell[] = [];
    for (const c of xml.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const head = c[1] ?? '';
      const body = c[2] ?? '';
      const ref = attr(` ${head}`, 'r');
      if (!ref) continue;
      const t = attr(` ${head}`, 't');
      const v = body.match(/<v>([\s\S]*?)<\/v>/)?.[1];
      let value: string | null = null;
      let kind: XlsxCell['kind'] = 'number';
      if (t === 's' && v !== undefined) {
        value = shared[Number(v)] ?? '';
        kind = 'string';
      } else if (t === 'inlineStr') {
        value = textRuns(body);
        kind = 'string';
      } else if (t === 'b' && v !== undefined) {
        value = v === '1' ? 'TRUE' : 'FALSE';
        kind = 'boolean';
      } else if (t === 'e') {
        value = v ?? '';
        kind = 'error';
      } else if (t === 'str') {
        value = v !== undefined ? decode(v) : null;
        kind = 'string';
      } else if (v !== undefined) {
        value = v;
      }
      if (value === null) continue;
      const [, col, row] = ref.match(/^([A-Z]+)(\d+)$/) ?? [];
      if (!col || !row) continue;
      cells.push({ col, row: Number(row), value, kind });
    }
    sheets.push({ name, visible: (attr(tag, 'state') ?? 'visible') === 'visible', cells });
  }
  return sheets;
}
