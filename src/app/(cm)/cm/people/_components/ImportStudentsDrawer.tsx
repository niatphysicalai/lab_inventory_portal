'use client';

import { Upload } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { bulkImportStudents } from '@/data-access/client';
import { useCommand } from '@/client/use-command';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { CommandErrorBanner } from '@/components/ui/CommandErrorBanner';
import { Field, Textarea } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';

interface ParsedRow {
  name: string;
  niatId: string;
  campus: string;
  email: string | null;
}

function parseCsvRows(text: string): { rows: ParsedRow[]; error: string | null } {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) return { rows: [], error: null };

  const rows: ParsedRow[] = [];
  for (let i = 0; i < lines.length; i++) {
    const cols = lines[i]!.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
    if (
      i === 0 &&
      cols[0]?.toLowerCase() === 'name' &&
      (cols[1]?.toLowerCase().includes('niat') || cols[1]?.toLowerCase() === 'id')
    ) {
      continue; // header row
    }
    if (cols.length < 3 || !cols[0] || !cols[1] || !cols[2]) {
      return {
        rows: [],
        error: `Line ${i + 1} needs at least: name, niatId, campus (comma-separated).`,
      };
    }
    rows.push({
      name: cols[0],
      niatId: cols[1],
      campus: cols[2],
      email: cols[3] ? cols[3].toLowerCase() : null,
    });
  }
  return { rows, error: null };
}

export function ImportStudentsDrawer() {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [parseError, setParseError] = useState<string | null>(null);
  const cmd = useCommand(bulkImportStudents);

  const parsed = parseCsvRows(csvText);

  const close = () => {
    setOpen(false);
    setParseError(null);
    cmd.reset();
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
    setParseError(null);
    cmd.reset();
  };

  const submit = async () => {
    if (parsed.error) {
      setParseError(parsed.error);
      return;
    }
    if (!parsed.rows.length) {
      setParseError('Upload a CSV file or paste at least one student row.');
      return;
    }
    setParseError(null);
    const r = await cmd.run(parsed.rows);
    if (!r.ok) return;
    close();
    setCsvText('');
    toast(
      `Imported ${r.data.created} ${r.data.created === 1 ? 'student' : 'students'}${
        r.data.skipped ? ` (${r.data.skipped} duplicate NIAT IDs skipped)` : ''
      }.`,
    );
    router.refresh();
  };

  return (
    <>
      <Button
        variant="secondary"
        icon={Upload}
        onClick={() => {
          setParseError(null);
          cmd.reset();
          setOpen(true);
        }}
      >
        Import CSV
      </Button>
      <Modal
        open={open}
        onClose={close}
        variant="drawer"
        size="lg"
        title="Import students (CSV)"
        description="Bulk-add student accounts with NIAT IDs. Existing NIAT IDs are skipped automatically."
        dismissible={!cmd.pending}
        footer={
          <>
            <Button onClick={close} disabled={cmd.pending}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => void submit()}
              pending={cmd.pending}
              pendingLabel="Importing…"
            >
              Import {parsed.rows.length > 0 ? `${parsed.rows.length} students` : 'students'}
            </Button>
          </>
        }
      >
        <CommandErrorBanner error={cmd.error} className="mb-4" />
        {parseError ? <Banner tone="danger" title={parseError} className="mb-4" /> : null}

        <div className="mb-5 rounded-2xl bg-brand-surface p-5">
          <label htmlFor="student-csv-file" className="mb-3 block text-sm font-medium text-ink">
            Choose CSV file
          </label>
          <input
            id="student-csv-file"
            type="file"
            accept=".csv,text/csv"
            disabled={cmd.pending}
            onChange={(e) => void handleFile(e.target.files?.[0])}
            className="block w-full cursor-pointer text-sm text-ink-2 file:mr-3 file:h-9 file:cursor-pointer file:rounded-full file:border-0 file:bg-sky-soft file:px-4 file:text-[13px] file:font-semibold file:text-ink hover:file:bg-sky"
          />
        </div>

        <Field
          id="student-csv-text"
          label="Or paste CSV rows"
          help="Columns: name, niatId, campus, email (optional). Campus can be the lab name or college name."
        >
          <Textarea
            id="student-csv-text"
            rows={8}
            className="font-mono text-[13px]!"
            disabled={cmd.pending}
            value={csvText}
            placeholder={
              'name,niatId,campus,email\nAarav Kumar,N24H01B0101,Hyderabad Lab,\nMeera Nair,N24H01B0102,Bengaluru Lab,meera@nxtwave.tech'
            }
            onChange={(e) => {
              setCsvText(e.target.value);
              setParseError(null);
              if (cmd.error) cmd.reset();
            }}
          />
        </Field>

        {parsed.rows.length > 0 && !parsed.error ? (
          <Banner tone="info" title={`Ready to import ${parsed.rows.length} students`}>
            All imported students start with default password <strong>nxtwave</strong> and will be
            prompted to set their own password on first sign-in.
          </Banner>
        ) : null}
      </Modal>
    </>
  );
}
