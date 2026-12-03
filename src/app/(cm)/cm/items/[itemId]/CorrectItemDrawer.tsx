'use client';

import { Pencil } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { correctItem } from '@/data-access/client';
import { formatMoney, parseRupees } from '@/client/format';
import { useCommand } from '@/client/use-command';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Change, ChangeSummary } from '@/components/ui/ChangeSummary';
import { CommandErrorBanner } from '@/components/ui/CommandErrorBanner';
import { Field, TextInput, Textarea, describedBy } from '@/components/ui/Field';
import { focusFirstInvalid } from '@/components/ui/FieldError';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';

/**
 * Stock correction (FR-07). Which details may be corrected is awaiting a product decision (Q-07); this follows
 * the design proposal: descriptive fields only. Status, quantity, lab and responsible person are not editable.
 */
export function CorrectItemDrawer({
  item,
}: {
  item: {
    id: string;
    name: string;
    unitCostPaise: number;
    serialOrTag: string | null;
    version: number;
  };
}) {
  const router = useRouter();
  const toast = useToast();
  const [step, setStep] = useState<'closed' | 'edit' | 'review'>('closed');
  const [name, setName] = useState(item.name);
  const [cost, setCost] = useState(String(item.unitCostPaise / 100));
  const [serial, setSerial] = useState(item.serialOrTag ?? '');
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const cmd = useCommand(correctItem);
  const paise = parseRupees(cost);

  const changes: [string, React.ReactNode][] = [];
  if (name.trim() !== item.name)
    changes.push(['Name', <Change key="n" from={item.name} to={name.trim()} />]);
  if (paise !== null && paise !== item.unitCostPaise)
    changes.push([
      'Unit cost',
      <Change key="c" from={formatMoney(item.unitCostPaise)} to={formatMoney(paise)} />,
    ]);
  if (serial.trim() !== (item.serialOrTag ?? ''))
    changes.push([
      'Serial or tag',
      <Change
        key="s"
        from={
          item.serialOrTag ? <span className="font-mono text-xs">{item.serialOrTag}</span> : 'None'
        }
        to={serial.trim() ? <span className="font-mono text-xs">{serial.trim()}</span> : 'None'}
      />,
    ]);

  const openEdit = () => {
    setName(item.name);
    setCost(String(item.unitCostPaise / 100));
    setSerial(item.serialOrTag ?? '');
    setReason('');
    setErrors({});
    cmd.reset();
    setStep('edit');
  };

  const close = () => {
    setStep('closed');
    cmd.reset();
  };

  const review = () => {
    const e: Record<string, string> = {};
    if (!name.trim()) e.name = 'Enter the item name.';
    if (paise === null) e.cost = 'Enter an amount in rupees, for example 450 or 450.50.';
    setErrors(e);
    if (Object.keys(e).length) focusFirstInvalid();
    else if (changes.length) setStep('review');
  };

  const serialError = cmd.fieldError('serialOrTag');

  return (
    <>
      <Button icon={Pencil} onClick={openEdit}>
        Correct details
      </Button>
      <Modal
        open={step !== 'closed'}
        onClose={close}
        variant={step === 'edit' ? 'drawer' : 'dialog'}
        size={step === 'edit' ? 'lg' : 'md'}
        title={step === 'edit' ? 'Correct details' : 'Save this correction?'}
        description={
          step === 'edit'
            ? 'Corrections are recorded permanently in the item’s history.'
            : 'Review the changes below before saving.'
        }
        dismissible={!cmd.pending}
        footer={
          step === 'edit' ? (
            <>
              <Button onClick={close}>Cancel</Button>
              <Button
                type="submit"
                form="correct-item-form"
                variant="primary"
                disabled={!changes.length}
              >
                Review correction
              </Button>
            </>
          ) : (
            <>
              <Button onClick={() => setStep('edit')} disabled={cmd.pending}>
                Back
              </Button>
              <Button
                variant="primary"
                pending={cmd.pending}
                pendingLabel="Saving…"
                onClick={async () => {
                  const r = await cmd.run(item.id, {
                    expectedVersion: item.version,
                    ...(name.trim() !== item.name ? { name: name.trim() } : {}),
                    ...(paise !== null && paise !== item.unitCostPaise
                      ? { unitCostPaise: paise }
                      : {}),
                    ...(serial.trim() !== (item.serialOrTag ?? '')
                      ? { serialOrTag: serial.trim() || null }
                      : {}),
                    ...(reason.trim() ? { reason: reason.trim() } : {}),
                  });
                  if (r.ok) {
                    close();
                    toast('Correction saved and added to the item’s history.');
                    router.refresh();
                  }
                }}
              >
                Save correction
              </Button>
            </>
          )
        }
      >
        {step === 'edit' ? (
          <form
            id="correct-item-form"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              review();
            }}
          >
            <Banner
              tone="info"
              title="Only descriptive details can be corrected here"
              className="mb-4"
            >
              You can correct the name, unit cost, and serial or tag number. Status, quantity, lab,
              and responsible person can&apos;t be changed here.
            </Banner>
            <Field id="corr-name" label="Name" error={errors.name}>
              <TextInput
                {...describedBy('corr-name', errors.name)}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
            <Field
              id="corr-cost"
              label="Unit cost (₹)"
              error={errors.cost}
              help="Items above ₹5,000 need a photo when audited."
            >
              <TextInput
                {...describedBy('corr-cost', errors.cost, true)}
                inputMode="decimal"
                value={cost}
                onChange={(e) => setCost(e.target.value)}
                className="tabular"
              />
            </Field>
            <Field
              id="corr-serial"
              label="Serial or tag number"
              optional
              error={serialError}
              help="Must be unique."
            >
              <TextInput
                {...describedBy('corr-serial', serialError, true)}
                value={serial}
                onChange={(e) => setSerial(e.target.value)}
                className="font-mono"
              />
            </Field>
            <Field id="corr-reason" label="Reason for correction" optional>
              <Textarea
                id="corr-reason"
                maxLength={500}
                placeholder="Explain why these details are being corrected"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </Field>
          </form>
        ) : (
          <>
            <CommandErrorBanner error={cmd.error} className="mb-3" />
            <p className="text-sm text-ink-2">
              This correction will be added to the item&apos;s history. History can&apos;t be edited
              later.
            </p>
            <ChangeSummary
              rows={[
                ...changes,
                ...(reason.trim()
                  ? ([['Reason', reason.trim()]] as [string, React.ReactNode][])
                  : []),
              ]}
            />
          </>
        )}
      </Modal>
    </>
  );
}
