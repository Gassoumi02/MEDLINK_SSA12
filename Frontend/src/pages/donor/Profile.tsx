import { useId, useState } from 'react';
import { motion } from 'framer-motion';
import { Droplets, Mail, MapPin, Phone, UserRound } from 'lucide-react';
import { useUpdateLocation, useUpdateUser } from '@/api/users';
import { useDonorDonations } from '@/api/donations';
import { useSite } from '@/api/users';
import { errorText } from '@/api/queryClient';
import type { Donation, User } from '@/api/types';
import { formatDate } from '@/lib/format';
import { cityName, normalizeTunisianPhone, personName, tunisianPhone } from '@/lib/validation';
import {
  Avatar,
  Badge,
  Button,
  EmptyState,
  ErrorState,
  FieldRow,
  FormSection,
  GroupedList,
  LargeTitle,
  ListRow,
  Page,
  SectionHeader,
  SkeletonList,
  SubmitBar,
  TextField,
  itemVariants,
  listVariants,
  toast,
  touchAll,
  useField,
} from '@/ui';
import { DEFAULT_POSITION, LocationPicker, type Position } from './LocationPicker';
import { useDonor } from './useDonor';

function DonationRow({ d }: { d: Donation }) {
  const site = useSite(d.siteId);
  return (
    <motion.li variants={itemVariants} className="flex items-center gap-3 px-4 py-3 [&:not(:last-child)]:hairline-b" data-testid="donation-row">
      <Badge group={d.bloodGroup} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-body text-label">{site.data?.siteName ?? `Site ${d.siteId}`}</p>
        <p className="text-footnote text-label-2">{formatDate(new Date(d.donatedAt), 'd MMMM yyyy')}</p>
      </div>
      <span className="tabular text-body text-label-2">
        {d.quantity} {d.quantity === 1 ? 'unit' : 'units'}
      </span>
    </motion.li>
  );
}

/** Edit name, phone and city (PUT /api/users/{id} with the full profile). */
function PersonalForm({ me, onDone }: { me: User; onDone: () => void }) {
  const update = useUpdateUser();
  const [firstName, setFirstName] = useState(me.firstName);
  const [lastName, setLastName] = useState(me.lastName);
  const [phone, setPhone] = useState(me.phone ?? '');
  const [city, setCity] = useState(me.city ?? '');
  const ids = { first: useId(), last: useId(), phone: useId(), city: useId() };
  const first = useField(firstName, personName('first name'));
  const last = useField(lastName, personName('last name'));
  const tel = useField(phone, tunisianPhone);
  const town = useField(city, cityName);
  const fields = [
    { ...first, id: ids.first },
    { ...last, id: ids.last },
    { ...tel, id: ids.phone },
    { ...town, id: ids.city },
  ];

  const next = {
    firstName: firstName.trim(),
    lastName: lastName.trim(),
    phone: normalizeTunisianPhone(phone) ?? (phone.trim() || null),
    city: city.trim() || null,
  };
  const changed = next.firstName !== me.firstName || next.lastName !== me.lastName || next.phone !== (me.phone ?? null) || next.city !== (me.city ?? null);
  const invalid = fields.some((f) => f.message);
  const reason = invalid ? 'Fix the highlighted details to save.' : !changed ? 'Change a detail to save.' : undefined;

  const save = () => {
    if (invalid) return void touchAll(fields);
    update.mutate(
      {
        id: me.id,
        ...next,
        email: me.email,
        role: me.role,
        bloodGroup: me.bloodGroup,
        latitude: me.latitude,
        longitude: me.longitude,
        address: me.address,
        siteName: me.siteName,
      },
      {
        onSuccess: () => {
          toast.success('Details saved');
          onDone();
        },
      },
    );
  };

  return (
    <div data-testid="personal-form">
      <FormSection title="Personal information" as="h2" footer="Your email comes from your sign-in account. To change your blood type, ask the hospital team at your next donation.">
        <FieldRow>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
            <TextField id={ids.first} label="First name" value={firstName} onChange={(e) => setFirstName(e.target.value)} autoComplete="given-name" {...first.props} />
            <TextField id={ids.last} label="Last name" value={lastName} onChange={(e) => setLastName(e.target.value)} autoComplete="family-name" {...last.props} />
          </div>
        </FieldRow>
        <FieldRow>
          <TextField
            id={ids.phone}
            label="Phone (optional)"
            type="tel"
            inputMode="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            autoComplete="tel"
            placeholder="+216 20 123 456"
            hint="The hospital uses it only about your appointments."
            {...tel.props}
            onBlur={() => {
              tel.touch();
              const n = normalizeTunisianPhone(phone);
              if (n) setPhone(n);
            }}
          />
        </FieldRow>
        <FieldRow>
          <TextField id={ids.city} label="City (optional)" value={city} onChange={(e) => setCity(e.target.value)} autoComplete="address-level2" placeholder="Tunis" {...town.props} />
        </FieldRow>
      </FormSection>
      <div className="mb-7 mt-4 flex items-end gap-3">
        <Button variant="gray" size="lg" onClick={onDone} disabled={update.isPending}>
          Cancel
        </Button>
        <SubmitBar className="min-w-0 flex-1" reason={reason} hardDisabled={!invalid && !changed} loading={update.isPending} onClick={save}>
          Save changes
        </SubmitBar>
      </div>
    </div>
  );
}

export function DonorProfile() {
  const me = useDonor();
  const donations = useDonorDonations(me.id);
  const update = useUpdateLocation();
  const [editing, setEditing] = useState(false);
  const saved: Position = me.latitude != null && me.longitude != null ? { lat: me.latitude, lng: me.longitude } : DEFAULT_POSITION;
  const [pos, setPos] = useState<Position>(saved);
  const moved = pos.lat !== saved.lat || pos.lng !== saved.lng;
  const locReasonId = useId();

  const save = () =>
    update.mutate({ id: me.id, latitude: pos.lat, longitude: pos.lng }, { onSuccess: () => toast.success('Location saved') });

  // Count donations, not units: one donation can record several units.
  const total = donations.data?.length ?? 0;

  return (
    <Page title="Profile">
      <LargeTitle title="Profile" />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <div className="mb-7 flex items-center gap-4 rounded-card bg-surface p-5">
            <Avatar name={`${me.firstName} ${me.lastName}`} size={64} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-title text-label">
                {me.firstName} {me.lastName}
              </p>
              <p className="text-callout text-label-2">
                {total > 0 ? `${total} ${total === 1 ? 'donation' : 'donations'} with MediLink` : 'Donor'}
              </p>
            </div>
            {me.bloodGroup && <Badge group={me.bloodGroup} size="lg" />}
          </div>

          {editing ? (
            <PersonalForm me={me} onDone={() => setEditing(false)} />
          ) : (
            <>
              <GroupedList
                header="Personal information"
                action={
                  <button type="button" onClick={() => setEditing(true)} aria-label="Edit personal information" className="rounded-md text-footnote font-medium text-[var(--blue-ink)] hover:opacity-80">
                    Edit
                  </button>
                }
                footer="To change your blood type, ask the hospital team at your next donation."
              >
                <ListRow icon={<UserRound size={17} />} iconBg="var(--indigo)" title="Name" detail={`${me.firstName} ${me.lastName}`} />
                <ListRow icon={<Mail size={17} />} iconBg="var(--blue)" title="Email" detail={<span className="max-w-[180px] truncate sm:max-w-[240px]">{me.email}</span>} />
                <ListRow icon={<Phone size={17} />} iconBg="var(--green)" title="Phone" detail={me.phone || 'Not set'} />
                <ListRow icon={<MapPin size={17} />} iconBg="var(--orange)" title="City" detail={me.city || 'Not set'} />
                <ListRow icon={<Droplets size={17} />} iconBg="var(--pink)" title="Blood type" detail={me.bloodGroup ? <Badge group={me.bloodGroup} size="sm" /> : 'Unknown'} />
              </GroupedList>
            </>
          )}
        </div>

        <div className="min-w-0">
          <FormSection
            title="Home location"
            as="h2"
            className="mb-7"
            footer={
              <span id={locReasonId}>
                {moved ? 'Save to use the new position for your next alerts.' : 'Nothing to save yet: the pin is where you saved it.'}
              </span>
            }
          >
            <FieldRow>
              <LocationPicker
                value={pos}
                onChange={setPos}
                height={240}
                actions={
                  <>
                    {moved && (
                      <Button variant="plain" size="md" onClick={() => setPos(saved)}>
                        Reset
                      </Button>
                    )}
                    <Button size="md" disabled={!moved} loading={update.isPending} onClick={save} aria-describedby={locReasonId}>
                      Save location
                    </Button>
                  </>
                }
              />
            </FieldRow>
          </FormSection>
        </div>
      </div>

      <SectionHeader title="Donation history" />
      {donations.isLoading ? (
        <SkeletonList rows={2} label="Loading donations" />
      ) : donations.isError ? (
        <ErrorState message={errorText(donations.error)} onRetry={() => donations.refetch()} />
      ) : donations.data && donations.data.length > 0 ? (
        <motion.ul role="list" variants={listVariants} initial="initial" animate="animate" className="overflow-hidden rounded-card bg-surface">
          {donations.data.map((d) => (
            <DonationRow key={d.id} d={d} />
          ))}
        </motion.ul>
      ) : (
        <EmptyState icon={<Droplets size={24} />} tone="var(--pink)" title="No donation yet" message="Your donations will be listed here after the hospital records them." />
      )}
    </Page>
  );
}
