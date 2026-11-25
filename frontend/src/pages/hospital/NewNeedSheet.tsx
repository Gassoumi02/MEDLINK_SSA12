import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCreateRequest } from '@/api/requests';
import type { BloodGroup, BloodRequestInput, Urgency } from '@/api/types';
import { format } from 'date-fns';
import { BloodGroupPicker, Button, DateField, SegmentedControl, Select, Sheet, Stepper, TextArea, toast } from '@/ui';

/** '' = any time that day (sent as 23:59); otherwise a whole hour from 06:00 to 22:00. */
const TIMES = [
  { value: '', label: 'Any time' },
  ...Array.from({ length: 17 }, (_, i) => {
    const t = `${String(i + 6).padStart(2, '0')}:00`;
    return { value: t, label: t };
  }),
];

/** "New need" sheet: blood group, quantity, urgency, needed-by and notes → POST /api/requests. */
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
      title="New need"
      description="Compatible donors nearby are alerted when you find donors for it."
      footer={
        <Button size="lg" tone="pink" fullWidth loading={create.isPending} onClick={publish}>
          Publish need
        </Button>
      }
    >
      <div className="space-y-6">
        <div>
          <p className="mb-2 px-1 text-footnote font-medium text-label-2">Blood group</p>
          <BloodGroupPicker
            size="md"
            ariaLabel="Blood group"
            value={bloodGroup}
            onChange={(g) => {
              setBloodGroup(g);
              setError(undefined);
            }}
          />
          {error && (
            <p role="alert" className="mt-2 px-1 text-footnote text-[var(--red-ink)]">
              {error}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="px-1 text-body text-label">Quantity</p>
          <Stepper label="Quantity" value={quantity} onChange={setQuantity} min={1} max={20} unit={quantity === 1 ? 'unit' : 'units'} />
        </div>

        <div>
          <p className="mb-2 px-1 text-footnote font-medium text-label-2">Urgency</p>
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
        </div>

        <div>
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
          <p className="mt-1.5 px-1 text-footnote text-label-2">Leave the date empty for as soon as possible.</p>
        </div>
        <TextArea label="Notes (optional)" placeholder="What donors and staff should know" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} />
      </div>
    </Sheet>
  );
}
