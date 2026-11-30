import { useId, useState, type FormEvent } from 'react';
import { format } from 'date-fns';
import { useDeclareSurplus } from '@/api/stocks';
import type { BloodGroup, StockItem, StockType, SurplusInput } from '@/api/types';
import { groupLabel } from '@/lib/bloodCompat';
import { required, wholeNumber } from '@/lib/validation';
import { BloodGroupPicker, DateField, FieldRow, FormSection, SegmentedControl, SubmitBar, TextField, toast, touchAll, useField } from '@/ui';

const medicineRule = required('Enter the medicine name.');
const quantityRule = wholeNumber(1, 9999);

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
  const [groupError, setGroupError] = useState(false);
  const [medicineName, setMedicineName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const ids = { name: useId(), qty: useId() };
  const name = useField(medicineName, medicineRule);
  const qty = useField(quantity, quantityRule);

  const reset = () => {
    setBloodGroup(undefined);
    setGroupError(false);
    setMedicineName('');
    setQuantity('1');
    setUnit('');
    setExpiresAt('');
    name.reset();
    qty.reset();
  };

  const defaultUnit = type === 'BLOOD' ? 'units' : 'boxes';
  const what = type === 'BLOOD' ? (bloodGroup ? groupLabel(bloodGroup) : '') : medicineName.trim();
  const reason =
    type === 'BLOOD' && !bloodGroup
      ? 'Choose a blood group to declare this surplus.'
      : type === 'MEDICINE' && name.message
        ? 'Add the medicine name to declare this surplus.'
        : qty.message
          ? 'Fix the quantity to declare this surplus.'
          : undefined;
  const summary = reason
    ? undefined
    : `Offers ${quantity.trim()} ${unit.trim() || defaultUnit} of ${what}${expiresAt ? `, expiring ${format(new Date(`${expiresAt}T00:00`), 'd MMM yyyy')}` : ''}, to other sites.`;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (reason) {
      if (type === 'BLOOD') setGroupError(true);
      touchAll([...(type === 'MEDICINE' ? [{ ...name, id: ids.name }] : []), { ...qty, id: ids.qty }]);
      return;
    }
    const body: SurplusInput = {
      siteId,
      ...(siteName ? { siteName } : {}),
      type,
      ...(type === 'BLOOD' ? { bloodGroup } : { medicineName: medicineName.trim() }),
      quantity: Number(quantity),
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

  return (
    <form onSubmit={submit} noValidate aria-label="Declare surplus">
      <SegmentedControl<StockType>
        ariaLabel="Surplus type"
        className="mb-6 w-full"
        value={type}
        onChange={(t) => {
          setType(t);
          setGroupError(false);
          name.reset();
        }}
        segments={[
          { value: 'MEDICINE', label: 'Medicine' },
          { value: 'BLOOD', label: 'Blood' },
        ]}
      />

      <FormSection title="What">
        <FieldRow>
          {type === 'BLOOD' ? (
            <BloodGroupPicker
              size="md"
              ariaLabel="Blood group"
              compatibility="stock"
              value={bloodGroup}
              onChange={setBloodGroup}
              error={groupError ? 'Choose a blood group.' : undefined}
            />
          ) : (
            <TextField
              id={ids.name}
              label="Medicine"
              placeholder="Paracetamol 500mg"
              value={medicineName}
              onChange={(e) => setMedicineName(e.target.value)}
              autoComplete="off"
              hint="Name, strength and form, as on the box, like Amoxicillin 1g tablets."
              {...name.props}
            />
          )}
        </FieldRow>
      </FormSection>

      <FormSection title="How much">
        <FieldRow>
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-3">
            <TextField
              id={ids.qty}
              label="Quantity"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="tabular"
              {...qty.props}
            />
            <TextField label="Unit" placeholder={defaultUnit} value={unit} onChange={(e) => setUnit(e.target.value)} hint={`Empty means ${defaultUnit}.`} />
          </div>
        </FieldRow>
      </FormSection>

      <FormSection title="Expiry">
        <FieldRow>
          <DateField
            label="Expires (optional)"
            value={expiresAt}
            onChange={setExpiresAt}
            min={format(new Date(), 'yyyy-MM-dd')}
            placeholder="No expiry date"
            clearable
            hint="Other sites see the date, so they can use it in time."
          />
        </FieldRow>
      </FormSection>

      <SubmitBar type="submit" tone="accent" className="mt-7" loading={declare.isPending} reason={reason} summary={summary}>
        Declare surplus
      </SubmitBar>
    </form>
  );
}
