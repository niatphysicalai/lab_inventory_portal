'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useCommand } from '@/client/use-command';
import { startAudit } from '@/data-access/lm-client/audits';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { CommandErrorBanner } from '@/components/ui/CommandErrorBanner';
import { Field, TextInput, describedBy } from '@/components/ui/Field';

/** One job: pick the audit date, then start. A future date is refused here and again on the server. */
export function NewAuditForm({ today }: { today: string }) {
  const router = useRouter();
  const [date, setDate] = useState(today);
  const cmd = useCommand(startAudit);
  const future = date > today;
  const error = future
    ? 'An audit can’t be started for a future date. Choose today or earlier.'
    : undefined;

  const start = async () => {
    if (!date || future) return;
    const r = await cmd.run(date);
    if (r.ok) router.push(`/lm/audits/${r.data.id}`);
  };

  return (
    <Card className="max-w-md p-5">
      <CommandErrorBanner error={cmd.error} className="mb-4" />
      <Field id="audit-date" label="Audit date" error={error ?? cmd.fieldError('auditDate')}>
        <TextInput
          {...describedBy('audit-date', error)}
          type="date"
          value={date}
          max={today}
          onChange={(e) => setDate(e.target.value)}
        />
      </Field>
      <Button
        variant="primary"
        onClick={start}
        disabled={!date || future}
        pending={cmd.pending}
        pendingLabel="Starting…"
      >
        Start audit
      </Button>
    </Card>
  );
}
