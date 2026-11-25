import { useState, type FormEvent } from 'react';
import { useDeclareSurplus } from '@/api/stocks';
import type { BloodGroup, StockItem, StockType, SurplusInput } from '@/api/types';
import { format } from 'date-fns';
import { BloodGroupPicker, Button, DateField, SegmentedControl, TextField, toast } from '@/ui';

/** Declare a surplus (POST /api/stocks/surplus). Blood needs a group, a medicine needs a name. */
export function SurplusForm({
  siteId,
  siteName,
  defaultType = 'MEDICINE',
  onDone,
}: {
  siteId: number;
  siteName?: string | null;
  defaultType?: StockType;
  onDone?: (item: StockItem) => void;
}) {
  const declare = useDeclareSurplus();
  const [type, setType] = useState<StockType>(defaultType);
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>();
  const [medicineName, setMedicineName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [errors, setErrors] = useState<{ bloodGroup?: string; medicineName?: string; quantity?: string }>({});

  const reset = () => {
    setBloodGroup(undefined);
    setMedicineName('');
    setQuantity('1');
    setUnit('');
    setExpiresAt('');
    setErrors({});
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const errs: typeof errors = {};
    if (type === 'BLOOD' && !bloodGroup) errs.bloodGroup = 'Choose a blood group.';
    if (type === 'MEDICINE' && !medicineName.trim()) errs.medicineName = 'Enter the medicine name.';
    const qty = Number(quantity);
    if (!Number.isInteger(qty) || qty < 1) errs.quantity = 'Enter a whole number, 1 or more.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const body: SurplusInput = {
      siteId,
      ...(siteName ? { siteName } : {}),
      type,
      ...(type === 'BLOOD' ? { bloodGroup } : { medicineName: medicineName.trim() }),
      quantity: qty,
      ...(unit.trim() ? { unit: unit.trim() } : {}),
      ...(expiresAt ? { expiresAt } : {}),
    };
    declare.mutate(body, {
      onSuccess: (item) => {
        toast.success('Surplus declared');
        reset();
        onDone?.(item);
      },
    });
  };

  const defaultUnit = type === 'BLOOD' ? 'units' : 'boxes';
  return (
    <form onSubmit={submit} noValidate className="space-y-5" aria-label="Declare surplus">
      <SegmentedControl<StockType>
        ariaLabel="Surplus type"
        className="w-full"
        value={type}
        onChange={(t) => {
          setType(t);
          setErrors({});
        }}
        segments={[
          { value: 'MEDICINE', label: 'Medicine' },
          { value: 'BLOOD', label: 'Blood' },
        ]}
      />

      {type === 'BLOOD' ? (
        <div>
          <p className="mb-1.5 px-1 text-footnote font-medium text-label-2">Blood group</p>
          <BloodGroupPicker size="md" ariaLabel="Blood group" value={bloodGroup} onChange={setBloodGroup} />
          {errors.bloodGroup && <p className="mt-1.5 px-1 text-footnote text-[var(--red-ink)]">{errors.bloodGroup}</p>}
        </div>
      ) : (
        <TextField
          label="Medicine"
          placeholder="Paracetamol 500mg"
          value={medicineName}
          onChange={(e) => setMedicineName(e.target.value)}
          error={errors.medicineName}
          autoComplete="off"
        />
      )}

      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3">
        <TextField
          label="Quantity"
          type="number"
          inputMode="numeric"
          min={1}
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          error={errors.quantity}
          className="tabular"
        />
        <TextField label="Unit" placeholder={defaultUnit} value={unit} onChange={(e) => setUnit(e.target.value)} />
      </div>

      <DateField
        label="Expires (optional)"
        value={expiresAt}
        onChange={setExpiresAt}
        min={format(new Date(), 'yyyy-MM-dd')}
        placeholder="No expiry date"
        clearable
        hint="Other sites see the date, so they can use it in time."
      />

      <Button type="submit" size="lg" fullWidth loading={declare.isPending}>
        Declare surplus
      </Button>
    </form>
  );
}
