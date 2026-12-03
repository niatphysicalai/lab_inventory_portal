'use client';

import {
  CheckCircle2,
  CircleCheck,
  Download,
  FileSpreadsheet,
  FolderOpen,
  Info,
  ShieldCheck,
  TriangleAlert,
  Upload,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useMemo, useRef, useState } from 'react';
import { importStock, previewStockImport } from '@/data-access/client';
import type { ImportPreview } from '@/data-access/views';
import { formatCount, formatMoney } from '@/client/format';
import { useCommand } from '@/client/use-command';
import { displayRole } from '@/components/copy/labels';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { Banner } from '@/components/ui/Banner';
import { Button, LinkButton } from '@/components/ui/Button';
import { Change, ChangeSummary } from '@/components/ui/ChangeSummary';
import { Combobox, type ComboboxOption } from '@/components/ui/Combobox';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Field } from '@/components/ui/Field';
import { Sub, Table, Td, Th, Tr } from '@/components/ui/Table';
import { cn } from '@/components/ui/cn';

const MAX_BYTES = 5 * 1024 * 1024;
const LAB_MANAGER_LABEL = displayRole('LAB_ASSOCIATE');

type Phase = 'choose' | 'invalid' | 'valid' | 'done';

export interface UploadLabOption {
  id: string;
  name: string;
  collegeName?: string;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${formatCount(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${formatCount(Math.ceil(kb))} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function formatColumnLabel(column?: string): string {
  if (!column) return 'Row';
  if (column === 'unitCost' || column === 'unitCostPaise') return 'Unit cost';
  if (column === 'serialOrTag') return 'Serial or tag';
  return column.charAt(0).toUpperCase() + column.slice(1);
}

/**
 * Upload a stock CSV file (FR-06; design S-05). Nothing appears imported unless every row is valid:
 * when the check fails only the row errors are shown — never a preview of "good" rows.
 */
export function UploadFileFlow({ labs }: { labs: UploadLabOption[] }) {
  const input = useRef<HTMLInputElement>(null);
  const [phase, setPhase] = useState<Phase>('choose');
  const [file, setFile] = useState<{ name: string; size: number; text: string } | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [destination, setDestination] = useState('');
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [result, setResult] = useState<{ created: number; shipmentId?: string } | null>(null);
  const check = useCommand(previewStockImport);
  const save = useCommand(importStock);
  const destName = labs.find((l) => l.id === destination)?.name;

  const destinationOptions = useMemo<ComboboxOption[]>(
    () => [
      {
        value: '',
        label: 'Keep at the central store',
        hint: 'Items stay With Central Manager until sent to a lab',
      },
      ...labs.map((l) => ({
        value: l.id,
        label: l.name,
        ...(l.collegeName ? { hint: l.collegeName } : {}),
      })),
    ],
    [labs],
  );

  const choose = async (f: File | undefined) => {
    setFileError(null);
    setPhase('choose');
    setPreview(null);
    check.reset();
    if (!f) return;
    const lower = f.name.toLowerCase();
    if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
      setFile(null);
      setFileError(
        'Excel files (.xlsx / .xls) cannot be uploaded directly. In Excel, choose File › Save As › CSV, then upload the .csv file.',
      );
      if (input.current) input.current.value = '';
      return;
    }
    if (!lower.endsWith('.csv')) {
      setFile(null);
      setFileError(
        'Only .csv files can be uploaded. Save your spreadsheet as a .csv file and try again.',
      );
      if (input.current) input.current.value = '';
      return;
    }
    if (f.size > MAX_BYTES) {
      setFile(null);
      setFileError('This file is larger than 5 MB. Split it into smaller .csv files.');
      if (input.current) input.current.value = '';
      return;
    }
    setFile({ name: f.name, size: f.size, text: await f.text() });
  };

  const runCheck = async () => {
    if (!file) return;
    const r = await check.run({ name: file.name, text: file.text });
    if (r.ok) {
      setPreview(r.data);
      setPhase('valid');
    } else {
      setPreview(null);
      setPhase('invalid');
    }
  };

  const reset = () => {
    setPhase('choose');
    setFile(null);
    setFileError(null);
    setPreview(null);
    setResult(null);
    check.reset();
    save.reset();
    if (input.current) input.current.value = '';
  };

  if (phase === 'done' && result) {
    return (
      <div
        tabIndex={-1}
        ref={(el) => el?.focus()}
        className="max-w-[680px] rounded-lg border border-success-line bg-surface p-6 shadow-card focus:outline-none"
      >
        <div className="flex min-w-0 items-start gap-3.5">
          <div className="grid size-10 shrink-0 place-items-center rounded-lg border border-success-line bg-success-bg text-success-fg">
            <CircleCheck aria-hidden size={20} strokeWidth={1.75} />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold text-brand-navy">
              {formatCount(result.created)} {result.created === 1 ? 'item' : 'items'} added
              {destName ? ` and sent to ${destName}` : ' to the central store'}
            </h2>
            <p className="mt-1.5 text-sm text-ink-2">
              {destName
                ? `They are now In transit. You remain responsible until the ${LAB_MANAGER_LABEL} of ${destName} accepts them.`
                : 'They are now With Central Manager and recorded under your responsibility.'}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <StatusBadge status={destName ? 'IN_TRANSIT' : 'WITH_CENTRAL_MANAGER'} />
              {destName ? (
                <span className="text-xs text-ink-3">Destination: {destName}</span>
              ) : (
                <span className="text-xs text-ink-3">Location: Central store</span>
              )}
            </div>
            <div className="mt-5 flex flex-wrap gap-2.5">
              <LinkButton
                variant="primary"
                href={destName ? '/cm/requests?tab=movements' : '/cm/stock?location=central'}
              >
                {destName ? 'View open shipments' : 'View in Stock'}
              </LinkButton>
              <Button onClick={reset}>Upload another file</Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="grid min-w-0 grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_312px]">
      <div className="min-w-0 space-y-4">
        {phase === 'invalid' && check.error ? (
          <section aria-label="Validation errors" className="min-w-0 space-y-3.5">
            <Banner tone="danger" title={check.error.message}>
              {check.error.action ? <p>{check.error.action}</p> : null}
              <p className="mt-1 text-xs text-ink-3">
                All-or-nothing import: fix the listed rows in your CSV, select the updated file
                below, and check it again.
              </p>
            </Banner>

            {check.error.rowErrors?.length ? (
              <div className="min-w-0">
                <div className="mb-2 flex min-w-0 flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-brand-navy">
                    Row-level validation errors
                  </h2>
                  <span className="tabular rounded-md border border-danger-line bg-danger-bg px-2 py-0.5 text-xs font-medium text-danger-fg">
                    {formatCount(check.error.rowErrors.length)}{' '}
                    {check.error.rowErrors.length === 1 ? 'problem' : 'problems'} found
                  </span>
                </div>
                <Table caption="Rows with problems">
                  <thead>
                    <tr>
                      <Th align="right" className="w-20">
                        Row
                      </Th>
                      <Th className="w-40">Field</Th>
                      <Th>Validation error</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {check.error.rowErrors.map((e, i) => (
                      <Tr key={`${e.row}-${e.column ?? 'row'}-${i}`}>
                        <Td align="right" className="font-mono text-xs text-ink-2">
                          {e.row === 0 ? 'Header' : formatCount(e.row)}
                        </Td>
                        <Td className="font-medium text-ink">{formatColumnLabel(e.column)}</Td>
                        <Td className="text-danger-fg">{e.message}</Td>
                      </Tr>
                    ))}
                  </tbody>
                </Table>
              </div>
            ) : null}
          </section>
        ) : null}

        {phase === 'valid' && preview ? (
          <section aria-label="Validated preview" className="min-w-0 space-y-3.5">
            <Banner tone="success" title={`All ${formatCount(preview.rowCount)} rows are valid.`}>
              Nothing has been saved yet. Review the preview and summary, then confirm to import all
              rows together.
            </Banner>

            <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <h2 className="text-sm font-semibold text-brand-navy">Validated rows preview</h2>
                {file ? (
                  <span className="truncate rounded-md border border-line bg-subtle px-2 py-0.5 font-mono text-xs text-ink-2">
                    {file.name}
                  </span>
                ) : null}
              </div>
              <span className="tabular text-xs text-ink-3">
                {preview.rowCount > preview.rows.length
                  ? `Showing first ${formatCount(preview.rows.length)} of ${formatCount(preview.rowCount)} rows`
                  : `${formatCount(preview.rowCount)} ${preview.rowCount === 1 ? 'row' : 'rows'} ready`}
              </span>
            </div>

            <Table caption="Preview of the file">
              <thead>
                <tr>
                  <Th>Item name</Th>
                  <Th>Serial or tag</Th>
                  <Th align="right">Qty</Th>
                  <Th align="right">Unit cost</Th>
                </tr>
              </thead>
              <tbody>
                {preview.rows.map((r, i) => (
                  <Tr key={`${r.name}-${r.serialOrTag ?? i}-${i}`}>
                    <Td className="font-medium">
                      {r.name}
                      {r.extra ? (
                        <Sub>
                          {Object.entries(r.extra)
                            .map(([k, v]) => `${k}: ${v}`)
                            .join(' · ')}
                        </Sub>
                      ) : null}
                    </Td>
                    <Td className="font-mono text-xs text-ink-2">{r.serialOrTag ?? '—'}</Td>
                    <Td align="right">{formatCount(r.quantity)}</Td>
                    <Td align="right">{formatMoney(r.unitCostPaise)}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>

            {preview.rowCount > preview.rows.length ? (
              <p className="text-xs text-ink-3">
                Showing {formatCount(preview.rows.length)} of {formatCount(preview.rowCount)} rows.
                All {formatCount(preview.rowCount)} validated rows will be imported when you
                confirm.
              </p>
            ) : null}
          </section>
        ) : null}

        {phase !== 'valid' ? (
          <section
            aria-label="Upload CSV file"
            className="min-w-0 rounded-lg border border-line bg-surface p-5 shadow-card"
          >
            <div className="mb-4">
              <h2 className="text-base font-semibold tracking-[-0.01em] text-brand-navy">
                Select CSV spreadsheet
              </h2>
              <p className="mt-0.5 text-sm text-ink-2">
                Upload a comma-separated file, choose where the stock should go, then validate every
                row before saving.
              </p>
            </div>

            <button
              type="button"
              onClick={() => input.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragEnter={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                void choose(e.dataTransfer.files[0]);
              }}
              className={cn(
                'group flex min-h-[156px] w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-4 py-6 text-center transition-colors duration-150',
                dragging
                  ? 'border-accent bg-accent-subtle/40'
                  : 'border-line-strong bg-canvas/50 hover:border-accent hover:bg-brand-surface/70',
              )}
            >
              <span
                className={cn(
                  'grid size-11 place-items-center rounded-lg border transition-colors duration-150',
                  dragging
                    ? 'border-accent bg-accent-subtle text-accent'
                    : 'border-accent-line bg-accent-subtle text-accent group-hover:border-accent',
                )}
              >
                <FileSpreadsheet aria-hidden size={20} strokeWidth={1.75} />
              </span>
              <span className="text-sm font-medium text-ink">
                Drop your CSV file here, or{' '}
                <span className="font-semibold text-accent underline underline-offset-2">
                  choose a file
                </span>
              </span>
              <span className="text-xs text-ink-3">
                .csv file, up to 5 MB · In Excel: File › Save As › CSV
              </span>
            </button>

            <input
              ref={input}
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              tabIndex={-1}
              aria-hidden
              onChange={(e) => void choose(e.target.files?.[0])}
            />

            {fileError ? (
              <div
                role="alert"
                className="mt-3 flex items-start gap-2 rounded-md border border-danger-line bg-danger-bg px-3 py-2 text-sm text-danger-fg"
              >
                <TriangleAlert
                  aria-hidden
                  size={16}
                  strokeWidth={1.75}
                  className="mt-0.5 shrink-0"
                />
                <span className="min-w-0 flex-1">{fileError}</span>
              </div>
            ) : null}

            {file ? (
              <div className="mt-3.5 flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-lg border border-accent-line bg-brand-surface px-3.5 py-2.5">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-md border border-accent-line bg-surface text-accent">
                    <FileSpreadsheet aria-hidden size={17} strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p
                      className="truncate font-mono text-sm font-medium text-ink"
                      title={file.name}
                    >
                      {file.name}
                    </p>
                    <p className="tabular text-xs text-ink-3">
                      CSV file · {formatFileSize(file.size)}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={FolderOpen}
                    onClick={() => input.current?.click()}
                  >
                    Replace
                  </Button>
                  <Button size="sm" variant="ghost" icon={X} onClick={reset}>
                    Remove
                  </Button>
                </div>
              </div>
            ) : null}

            <div className="mt-5 border-t border-line pt-5">
              <Field
                id="upload-destination"
                label="Destination"
                optional
                className="mb-0 max-w-[440px]"
                help={`Choosing a lab sends the items straight to it as a shipment. Only active labs with an assigned ${LAB_MANAGER_LABEL} can receive stock.`}
              >
                <Combobox
                  id="upload-destination"
                  aria-describedby="upload-destination-help"
                  options={destinationOptions}
                  value={destination}
                  onChange={setDestination}
                  searchable={labs.length > 0}
                  searchPlaceholder="Search active labs…"
                  placeholder="Keep at the central store"
                />
              </Field>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-line pt-4">
              <Button
                variant="primary"
                icon={Upload}
                disabled={!file}
                pending={check.pending}
                pendingLabel="Checking rows…"
                onClick={runCheck}
              >
                {phase === 'invalid' ? 'Check the file again' : 'Check file'}
              </Button>
              <span className="text-xs text-ink-3">
                Validates every row before saving — nothing is written during this step.
              </span>
            </div>
          </section>
        ) : null}
      </div>

      <aside
        aria-label={phase === 'valid' ? 'Import summary' : 'CSV format guide'}
        className="min-w-0 rounded-lg border border-line bg-surface p-5 text-sm shadow-card lg:sticky lg:top-[72px]"
      >
        {phase === 'valid' && preview ? (
          <>
            <div className="mb-3 flex items-center gap-2">
              <CheckCircle2 aria-hidden size={17} strokeWidth={1.75} className="text-success-fg" />
              <h2 className="text-[15px] font-semibold text-brand-navy">Import summary</h2>
            </div>

            <dl className="divide-y divide-line text-sm">
              <div className="flex items-center justify-between gap-3 py-2">
                <dt className="text-ink-2">Items (rows)</dt>
                <dd className="tabular font-medium text-ink">{formatCount(preview.rowCount)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3 py-2">
                <dt className="text-ink-2">Total units</dt>
                <dd className="tabular font-medium text-ink">{formatCount(preview.unitCount)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3 py-2">
                <dt className="text-ink-2">Total value</dt>
                <dd className="tabular font-semibold text-brand-navy">
                  {formatMoney(preview.totalValuePaise)}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3 py-2">
                <dt className="shrink-0 text-ink-2">Destination</dt>
                <dd className="min-w-0 text-right font-medium text-ink">
                  {destName ?? 'Central store'}
                </dd>
              </div>
            </dl>

            <div className="mt-3 flex items-start gap-2 rounded-md border border-accent-line bg-brand-surface p-2.5 text-xs text-ink-2">
              <ShieldCheck
                aria-hidden
                size={15}
                strokeWidth={1.75}
                className="mt-0.5 shrink-0 text-accent"
              />
              <span>
                All-or-nothing save: every validated row is saved together once you confirm.
              </span>
            </div>

            <div className="mt-4 space-y-2">
              <Button variant="primary" className="w-full" onClick={() => setConfirm(true)}>
                Save {formatCount(preview.rowCount)} items
              </Button>
              <Button variant="secondary" className="w-full" onClick={reset}>
                Choose another file
              </Button>
            </div>
          </>
        ) : (
          <>
            <h2 className="text-[15px] font-semibold text-brand-navy">What the file needs</h2>
            <p className="mt-1.5 text-xs text-ink-2">
              Use a UTF-8 <span className="font-mono font-medium text-ink">.csv</span> file with
              column headers in the first row.
            </p>

            <div className="mt-3.5 space-y-3">
              <div>
                <h3 className="text-xs font-semibold tracking-[0.02em] text-ink-2 uppercase">
                  Required columns
                </h3>
                <ul className="mt-1.5 space-y-1 text-xs text-ink">
                  <li className="flex items-baseline justify-between gap-2">
                    <span className="font-medium">Name</span>
                    <span className="text-ink-3">Item title</span>
                  </li>
                  <li className="flex items-baseline justify-between gap-2">
                    <span className="font-medium">Quantity</span>
                    <span className="text-ink-3">Whole number ≥ 1</span>
                  </li>
                  <li className="flex items-baseline justify-between gap-2">
                    <span className="font-medium">Unit cost</span>
                    <span className="text-ink-3">Amount in ₹</span>
                  </li>
                </ul>
              </div>

              <div className="border-t border-line pt-3">
                <h3 className="text-xs font-semibold tracking-[0.02em] text-ink-2 uppercase">
                  Optional columns
                </h3>
                <p className="mt-1 text-xs text-ink-2">
                  <strong className="font-medium text-ink">Serial or tag number</strong> (must be
                  unique) and any additional descriptive columns.
                </p>
              </div>
            </div>

            <div className="mt-4 flex items-start gap-2 rounded-md border border-accent-line bg-brand-surface p-3 text-xs text-ink-2">
              <Info
                aria-hidden
                size={15}
                strokeWidth={1.75}
                className="mt-0.5 shrink-0 text-accent"
              />
              <span>
                Every row is checked first. Nothing is saved until every single row passes
                validation.
              </span>
            </div>

            <div className="mt-4 border-t border-line pt-3.5">
              <p className="text-xs font-medium text-ink-2">Sample CSV files</p>
              <div className="mt-2 flex flex-col gap-1.5">
                <Link
                  className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
                  href="/samples/stock-valid.csv"
                >
                  <Download aria-hidden size={13} strokeWidth={1.75} />
                  <span>stock-valid.csv (passes validation)</span>
                </Link>
                <Link
                  className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
                  href="/samples/stock-with-errors.csv"
                >
                  <Download aria-hidden size={13} strokeWidth={1.75} />
                  <span>stock-with-errors.csv (example errors)</span>
                </Link>
              </div>
            </div>
          </>
        )}
      </aside>

      {preview ? (
        <ConfirmDialog
          open={confirm}
          onClose={() => {
            setConfirm(false);
            save.reset();
          }}
          title={`Save ${formatCount(preview.rowCount)} items?`}
          confirmLabel="Save items"
          pendingLabel="Saving…"
          pending={save.pending}
          error={save.error}
          onConfirm={async () => {
            if (!file) return;
            const r = await save.run(
              { name: file.name, text: file.text },
              destination || undefined,
            );
            if (r.ok) {
              setConfirm(false);
              setResult({
                created: r.data.createdItems,
                ...(r.data.shipmentId ? { shipmentId: r.data.shipmentId } : {}),
              });
              setPhase('done');
            }
          }}
        >
          <p className="text-sm text-ink-2">
            Every row has been validated. Confirming saves all{' '}
            <strong className="font-semibold text-ink">{formatCount(preview.rowCount)}</strong>{' '}
            items together.
          </p>
          <ChangeSummary
            rows={[
              [
                'Items',
                `${formatCount(preview.rowCount)} items (${formatCount(preview.unitCount)} units)`,
              ],
              ['Total value', formatMoney(preview.totalValuePaise)],
              [
                'Status',
                destName ? (
                  <Change
                    key="s"
                    from={<StatusBadge status="WITH_CENTRAL_MANAGER" />}
                    to={<StatusBadge status="IN_TRANSIT" />}
                  />
                ) : (
                  <StatusBadge status="WITH_CENTRAL_MANAGER" />
                ),
              ],
              [
                'Responsible',
                destName
                  ? `You, until the ${LAB_MANAGER_LABEL} of ${destName} accepts them`
                  : 'You',
              ],
              ['Destination', destName ?? 'Central store'],
            ]}
          />
          {destName ? (
            <p className="mt-2.5 text-xs text-ink-3">
              History records both steps (added, then sent), shown together as one entry.
            </p>
          ) : null}
        </ConfirmDialog>
      ) : null}
    </div>
  );
}
