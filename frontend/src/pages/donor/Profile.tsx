import { useState } from 'react';
import { motion } from 'framer-motion';
import { Droplets, Mail, MapPin, Phone, UserRound } from 'lucide-react';
import { useUpdateLocation } from '@/api/users';
import { useDonorDonations } from '@/api/donations';
import { useSite } from '@/api/users';
import { errorText } from '@/api/queryClient';
import type { Donation } from '@/api/types';
import { formatDate } from '@/lib/format';
import {
  Avatar,
  Badge,
  Button,
  EmptyState,
  ErrorState,
  GroupedList,
  LargeTitle,
  ListRow,
  Page,
  SectionHeader,
  SkeletonList,
  itemVariants,
  listVariants,
  toast,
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

export function DonorProfile() {
  const me = useDonor();
  const donations = useDonorDonations(me.id);
  const update = useUpdateLocation();
  const saved: Position = me.latitude != null && me.longitude != null ? { lat: me.latitude, lng: me.longitude } : DEFAULT_POSITION;
  const [pos, setPos] = useState<Position>(saved);
  const moved = pos.lat !== saved.lat || pos.lng !== saved.lng;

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

          <GroupedList header="Personal information" footer="To change your blood type, ask the hospital team at your next donation.">
            <ListRow icon={<UserRound size={17} />} iconBg="var(--indigo)" title="Name" detail={`${me.firstName} ${me.lastName}`} />
            <ListRow icon={<Mail size={17} />} iconBg="var(--blue)" title="Email" detail={<span className="max-w-[180px] truncate sm:max-w-[240px]">{me.email}</span>} />
            <ListRow icon={<Phone size={17} />} iconBg="var(--green)" title="Phone" detail={me.phone || 'Not set'} />
            <ListRow icon={<MapPin size={17} />} iconBg="var(--orange)" title="City" detail={me.city || 'Not set'} />
            <ListRow icon={<Droplets size={17} />} iconBg="var(--pink)" title="Blood type" detail={me.bloodGroup ? <Badge group={me.bloodGroup} size="sm" /> : 'Unknown'} />
          </GroupedList>
        </div>

        <div className="min-w-0">
          <h3 className="mb-1.5 px-4 text-footnote font-medium text-label-2">Home location</h3>
          <div className="mb-7 rounded-card bg-surface p-3">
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
              <Button size="md" disabled={!moved} loading={update.isPending} onClick={save}>
                Save location
              </Button>
                </>
              }
            />
          </div>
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
