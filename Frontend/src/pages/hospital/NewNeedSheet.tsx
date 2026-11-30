import { useEffect, useId, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import { useCreateRequest } from '@/api/requests';
import type { BloodGroup, BloodRequestInput, Urgency } from '@/api/types';
import { groupLabel } from '@/lib/bloodCompat';
import { BloodGroupPicker, DateField, FieldRow, FormSection, SegmentedControl, Select, Sheet, Stepper, SubmitBar, TextArea, toast } from '@/ui';

/** '' = any time that day (sent as 23:59); otherwise a whole hour from 06:00 to 22:00. */
const TIMES = [
  { value: '', label: 'Any time' },
  ...Array.from({ length: 17 }, (_, i) => {
    const t = `${String(i + 6).padStart(2, '0')}:00`;
    return { value: t, label: t };
  }),
];

/** What each level means, in the words a ward would use. */
export const URGENCY_HINTS: Record<Urgency, string> = {
  CRITICAL: 'A life depends on it within hours.',
  HIGH: 'Needed today or tomorrow, for surgery or an ongoing transfusion.',
  NORMAL: 'Planned care or rebuilding stock over the coming days.',
};

const URGENCY_WORD: Record<Urgency, string> = { CRITICAL: 'critical', HIGH: 'high urgency', NORMAL: 'normal urgency' };

/** "Publish need: 2 units of O−, critical, as soon as possible" */
export function needSummary(n: { bloodGroup: BloodGroup; quantity: number; urgency: Urgency; neededBy: string; neededAt: string }) {
  const when = n.neededBy
    ? `by ${format(new Date(`${n.neededBy}T00:00`), 'EEE d MMM')}${n.neededAt ? ` at ${n.neededAt}` : ''}`
    : 'as soon as possible';
  return `Publish need: ${n.quantity} ${n.quantity === 1 ? 'unit' : 'units'} of ${groupLabel(n.bloodGroup)}, ${URGENCY_WORD[n.urgency]}, ${when}`;
}

/** "New need" sheet: what, how urgent, when, notes → summary → POST /api/requests. */
export function NewNeedSheet({ open, onClose, siteId }: { open: boolean; onClose: () => void; siteId: number }) {
  const create = useCreateRequest();
  const navigate = useNavigate();
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>();
  const [quantity, setQuantity] = useState(2);
  const [urgency, setUrgency] = useState<Urgency>('HIGH');
  const [neededBy, setNeededBy] = useState('');
  const [neededAt, setNeededAt] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string>();
  const urgencyHintId = useId();
  const qtyLabelId = useId();

  useEffect(() => {
    if (!open) return;
    setBloodGroup(undefined);
    setQuantity(2);
    setUrgency('HIGH');
    setNeededBy('');
    setNeededAt('');
    setNotes('');
    setError(undefined);
    create.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const publish = () => {
    if (!bloodGroup) {
      setError('Choose the blood group you need.');
      return;
    }
    const body: BloodRequestInput = {
      siteId,
      bloodGroup,
      quantity,
      urgency,
      ...(notes.trim() ? { notes: notes.trim() } : {}),
      ...(neededBy ? { neededBy: new Date(`${neededBy}T${neededAt || '23:59'}`).toISOString() } : {}),
    };
    create.mutate(body, {
      onSuccess: (need) => {
        if (need.status === 'TO_VERIFY') {
          toast.info('Need saved. The site check is pending, so verify it before finding donors.');
        } else {
          toast.success('Need published');
        }
        onClose();
        navigate(`/hospital/needs/${encodeURIComponent(need.id)}`);
      },
    });
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      dismissible={!create.isPending}
      grouped
      title="New need"
      description="Compatible donors nearby are alerted when you find donors for it."
      footer={
        <SubmitBar
          tone="accent"
          loading={create.isPending}
          onClick={publish}
          reason={bloodGroup ? undefined : 'Choose a blood group to publish.'}
          summary={bloodGroup ? needSummary({ bloodGroup, quantity, urgency, neededBy, neededAt }) : undefined}
        >
          Publish need
        </SubmitBar>
      }
    >
      <FormSection title="What">
        <FieldRow>
          <BloodGroupPicker
            size="md"
            ariaLabel="Blood group"
            compatibility="need"
            value={bloodGroup}
            onChange={(g) => {
              setBloodGroup(g);
              setError(undefined);
            }}
            error={error}
          />
        </FieldRow>
        <FieldRow label="Quantity" labelId={qtyLabelId} hint="1 unit is one bag of about 450 ml.">
          <Stepper label="Quantity" value={quantity} onChange={setQuantity} min={1} max={20} unit={quantity === 1 ? 'unit' : 'units'} />
        </FieldRow>
      </FormSection>

      <FormSection title="How urgent">
        <FieldRow>
          <SegmentedControl<Urgency>
            ariaLabel="Urgency"
            className="w-full"
            value={urgency}
            onChange={setUrgency}
            segments={[
              { value: 'CRITICAL', label: 'Critical' },
              { value: 'HIGH', label: 'High' },
              { value: 'NORMAL', label: 'Normal' },
            ]}
          />
          <p id={urgencyHintId} className="mt-2.5 px-1 text-footnote text-label-2" aria-live="polite" data-testid="urgency-hint">
            {URGENCY_HINTS[urgency]}
          </p>
        </FieldRow>
      </FormSection>

      <FormSection title="When" footer="Leave the date empty for as soon as possible.">
        <FieldRow>
          <div className={neededBy ? 'grid grid-cols-[minmax(0,1fr)_116px] items-start gap-3' : undefined}>
            <DateField
              label="Needed by (optional)"
              value={neededBy}
              onChange={setNeededBy}
              min={format(new Date(), 'yyyy-MM-dd')}
              placeholder="As soon as possible"
              clearable
            />
            {neededBy && <Select label="Time" value={neededAt} onChange={(e) => setNeededAt(e.target.value)} options={TIMES} />}
          </div>
        </FieldRow>
      </FormSection>

      <FormSection title="Notes">
        <FieldRow>
          <TextArea
            label="Notes (optional)"
            placeholder="Ward, theatre or anything donors and staff should know"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={500}
            showCount
            hint="Donors see these notes in their alert."
          />
        </FieldRow>
      </FormSection>
    </Sheet>
  );
}
