'use client';

import { FileSpreadsheet, Upload } from 'lucide-react';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { importStock, previewStockImport } from '@/data-access/client';
import type { ImportPreview } from '@/data-access/views';
import { formatCount, formatMoney } from '@/client/format';
import { useCommand } from '@/client/use-command';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { Banner } from '@/components/ui/Banner';
import { Button, LinkButton } from '@/components/ui/Button';
import { ChangeSummary, Change } from '@/components/ui/ChangeSummary';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Field, Select } from '@/components/ui/Field';
import { Sub, Table, Td, Th, Tr } from '@/components/ui/Table';
import { cn } from '@/components/ui/cn';

const MAX_BYTES = 5 * 1024 * 1024;

type Phase = 'choose' | 'invalid' | 'valid' | 'done';

/**
 * Upload a stock file (FR-06; design S-05). Nothing appears imported unless every row is valid:
 * when the check fails only the row errors are shown — never a preview of "good" rows.
 */
export function UploadFileFlow({ labs }: { labs: { id: string; name: string }[] }) {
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

  const choose = async (f: File | undefined) => {
    setFileError(null);
    setPhase('choose');
    check.reset();
    if (!f) return;
    const lower = f.name.toLowerCase();
    if (!lower.endsWith('.csv') && !lower.endsWith('.xlsx') && !lower.endsWith('.xls')) {
      setFile(null);
      setFileError('Choose an Excel (.xlsx) or .csv file.');
      return;
    }
    if (f.size > MAX_BYTES) {
      setFile(null);
      setFileError('This file is larger than 5 MB. Split it into smaller files.');
      return;
    }
    setFile({ name: f.name, size: f.size, text: lower.endsWith('.csv') ? await f.text() : '' });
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
        className="max-w-[640px] rounded-md border border-line bg-surface p-5 focus:outline-none"
      >
        <h2 className="text-lg font-semibold text-success-fg">
          {formatCount(result.created)} {result.created === 1 ? 'item' : 'items'} added
          {destName ? ` and sent to ${destName}` : ' to the central store'}
        </h2>
        <p className="mt-1 mb-4 text-ink-2">
          {destName
            ? `They are In transit. You stay responsible until the Lab Associate of ${destName} accepts them.`
            : 'They are With Central Manager and you are responsible for them.'}
        </p>
        <div className="flex gap-2">
          <LinkButton
            variant="primary"
            href={destName ? '/cm/requests?tab=movements' : '/cm/stock?location=central'}
          >
            {destName ? 'View open shipments' : 'View in Stock'}
          </LinkButton>
          <Button onClick={reset}>Upload another file</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-[1fr_300px] items-start gap-6">
      <div>
        {phase === 'invalid' && check.error ? (
          <>
            <Banner tone="danger" title={check.error.message} className="mb-4">
              {check.error.action}
            </Banner>
            {check.error.rowErrors?.length ? (
              <Table caption="Rows with problems" className="mb-4">
                <thead>
                  <tr>
                    <Th align="right">Row</Th>
                    <Th>Column</Th>
                    <Th>Problem</Th>
                  </tr>
                </thead>
                <tbody>
                  {check.error.rowErrors.map((e, i) => (
                    <Tr key={`${e.row}-${e.column}-${i}`}>
                      <Td align="right">{e.row}</Td>
                      <Td>{e.column ?? ''}</Td>
                      <Td>{e.message}</Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            ) : null}
          </>
        ) : null}
        {phase === 'valid' && preview ? (
          <>
            <Banner
              tone="success"
              title={`All ${formatCount(preview.rowCount)} rows are valid.`}
              className="mb-4"
            >
              Nothing has been saved yet. Check the preview, then save.
            </Banner>
            <Table caption="Preview of the file">
              <thead>
                <tr>
                  <Th>Name</Th>
                  <Th>Serial or tag</Th>
                  <Th align="right">Qty</Th>
                  <Th align="right">Unit cost</Th>
                </tr>
              </thead>
              <tbody>
                {preview.rows.map((r, i) => (
                  <Tr key={i}>
                    <Td>
                      {r.name}
                      {r.extra ? (
                        <Sub>
                          {Object.entries(r.extra)
                            .map(([k, v]) => `${k}: ${v}`)
                            .join(' · ')}
                        </Sub>
                      ) : null}
                    </Td>
                    <Td className="font-mono text-xs">{r.serialOrTag ?? '—'}</Td>
                    <Td align="right">{formatCount(r.quantity)}</Td>
                    <Td align="right">{formatMoney(r.unitCostPaise)}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            {preview.rowCount > preview.rows.length ? (
              <p className="mt-2 text-sm text-ink-3">
                Showing {preview.rows.length} of {formatCount(preview.rowCount)} rows.
              </p>
            ) : null}
          </>
        ) : null}
        {phase !== 'valid' ? (
          <>
            <button
              type="button"
              onClick={() => input.current?.click()}
              onDragOver={(e) => {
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
                'flex h-[120px] w-full flex-col items-center justify-center gap-1.5 rounded-md border border-dashed bg-surface text-sm text-ink-2',
                dragging
                  ? 'border-accent bg-accent-subtle'
                  : 'border-line-strong hover:border-accent',
              )}
            >
              <FileSpreadsheet aria-hidden size={20} strokeWidth={1.5} />
              <span>
                Drop a spreadsheet here or{' '}
                <span className="text-accent underline">choose a file</span>
              </span>
              <span className="text-ink-3">Excel .xlsx or .csv, up to 5 MB</span>
            </button>
            <input
              ref={input}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="sr-only"
              tabIndex={-1}
              aria-hidden
              onChange={(e) => void choose(e.target.files?.[0])}
            />
            {fileError ? <p className="mt-2 text-sm text-danger-fg">{fileError}</p> : null}
            {file ? (
              <p className="mt-3 flex items-center gap-2 text-sm">
                <FileSpreadsheet aria-hidden size={16} strokeWidth={1.5} className="text-ink-3" />
                <span className="font-medium">{file.name}</span>
                <span className="text-ink-3">{formatCount(Math.ceil(file.size / 1024))} KB</span>
                <Button size="sm" variant="ghost" onClick={reset}>
                  Remove
                </Button>
              </p>
            ) : null}
            <Field
              id="upload-destination"
              label="Destination"
              optional
              className="mt-4 max-w-[400px]"
              help="Choosing a lab sends the items straight to it as a shipment. Only active labs with a Lab Associate can receive stock."
            >
              <Select
                id="upload-destination"
                aria-describedby="upload-destination-help"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
              >
                <option value="">Keep at the central store</option>
                {labs.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </Select>
            </Field>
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
          </>
        ) : null}
      </div>
      <aside
        aria-label="What the file needs"
        className="sticky top-[72px] rounded-md border border-line bg-surface p-4 text-sm"
      >
        {phase === 'valid' && preview ? (
          <>
            <h2 className="mb-2 font-semibold">Summary</h2>
            <dl className="grid grid-cols-[1fr_auto] gap-y-1.5">
              <dt className="text-ink-2">Items</dt>
              <dd className="tabular text-right">{formatCount(preview.rowCount)}</dd>
              <dt className="text-ink-2">Units</dt>
              <dd className="tabular text-right">{formatCount(preview.unitCount)}</dd>
              <dt className="text-ink-2">Total value</dt>
              <dd className="tabular text-right">{formatMoney(preview.totalValuePaise)}</dd>
              <dt className="text-ink-2">Destination</dt>
              <dd className="text-right">{destName ?? 'Central store'}</dd>
            </dl>
            <Button variant="primary" className="mt-4 w-full" onClick={() => setConfirm(true)}>
              Save {formatCount(preview.rowCount)} items
            </Button>
            <Button className="mt-2 w-full" onClick={reset}>
              Choose another file
            </Button>
          </>
        ) : (
          <>
            <h2 className="mb-2 font-semibold">What the file needs</h2>
            <p className="text-ink-2">
              Required columns: <strong>Name</strong>, <strong>Quantity</strong>,{' '}
              <strong>Unit cost</strong> (in rupees). Optional:{' '}
              <strong>Serial or tag number</strong> and any other columns.
            </p>
            <p className="mt-2 text-ink-2">
              Every row is checked. Nothing is saved until every row is valid.
            </p>
            <p className="mt-2 text-xs text-ink-3">
              Upload a .csv file (in Excel: File › Save As › CSV). Sample files:{' '}
              <Link className="text-accent underline" href="/samples/stock-valid.csv">
                valid
              </Link>{' '}
              ·{' '}
              <Link className="text-accent underline" href="/samples/stock-with-errors.csv">
                with errors
              </Link>
            </p>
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
          <p>Every row has been checked.</p>
          <ChangeSummary
            rows={[
              [
                'Items',
                `${formatCount(preview.rowCount)} items (${formatCount(preview.unitCount)} units)`,
              ],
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
                destName ? `You, until the Lab Associate of ${destName} accepts them` : 'You',
              ],
              ['Destination', destName ?? 'Central store'],
            ]}
          />
          {destName ? (
            <p className="mt-2 text-xs text-ink-3">
              History records both steps (added, then sent), shown together as one entry.
            </p>
          ) : null}
        </ConfirmDialog>
      ) : null}
    </div>
  );
}
