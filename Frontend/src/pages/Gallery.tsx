import { Suspense, lazy, useState, type ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { Bell, CalendarDays, Droplets, House, Inbox, Package, Settings, UserRound } from 'lucide-react';
import type { BloodGroup, Slot } from '@/api/types';
import { nextDays } from '@/lib/format';
import { format } from 'date-fns';
import {
  AppShell,
  Calendar,
  DateField,
  Badge,
  BloodGroupPicker,
  BrandMark,
  Button,
  Card,
  ConfirmDialog,
  DateStrip,
  EmptyState,
  ErrorState,
  FieldRow,
  FormSection,
  SubmitBar,
  TextArea,
  useField,
  GroupedList,
  LargeTitle,
  ListRow,
  MapView,
  Notice,
  SegmentedControl,
  Select,
  Sheet,
  Skeleton,
  SkeletonList,
  SlotGrid,
  StatTile,
  StatusPill,
  Stepper,
  SuccessCheck,
  Switch,
  TextField,
  ThemeToggle,
  UrgencyPill,
  toast,
} from '@/ui';
import { EligibilityCard } from './donor/EligibilityCard';
import { PHONE_EXAMPLE, personName, tunisianPhone } from '@/lib/validation';

const AppPreview = lazy(() => import('./AppPreview'));
const JourneyStory = lazy(() => import('@/brand/journey/JourneyStory'));
const WelcomePreview = lazy(() => import('./WelcomePreview'));

const day = nextDays(1)[0]!;
const slots: Slot[] = ['08:00', '08:30', '09:00', '09:30', '10:00', '10:30', '13:00', '13:30', '14:00', '15:30'].map((t, i) => ({
  start: `${day}T${t}:00`,
  end: `${day}T${t}:00`,
  remaining: [2, 1, 0, 2, 2, 1, 2, 0, 2, 1][i]!,
}));

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-10">
      <h2 className="mb-3 text-footnote font-semibold text-label-2">{title}</h2>
      {children}
    </section>
  );
}

function Showcase() {
  const [seg, setSeg] = useState<'upcoming' | 'past'>('upcoming');
  const [qty, setQty] = useState(2);
  const [d, setD] = useState(day);
  const [slot, setSlot] = useState<string>();
  const [sheet, setSheet] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [group, setGroup] = useState<BloodGroup>('O-');
  const [record, setRecord] = useState(true);
  const [date, setDate] = useState('');
  const [need, setNeed] = useState<BloodGroup>();
  const [name, setName] = useState('Amira');
  const [phone, setPhone] = useState('+216 20 12');
  const [notes, setNotes] = useState('Bloc opératoire, 2e étage');
  const nameField = useField(name, personName('first name'));
  const phoneField = useField(phone, tunisianPhone);
  const days = nextDays(7);
  return (
    <div>
      <Section title="Brand and titles">
        <BrandMark size="lg" />
        <LargeTitle title="Good morning, Amira" subtitle="Tuesday 24 November" className="mt-4" />
      </Section>

      <Section title="Buttons">
        <div className="flex flex-wrap gap-2">
          <Button>Filled</Button>
          <Button tone="pink">Book this slot</Button>
          <Button variant="tinted">Tinted</Button>
          <Button variant="gray">Gray</Button>
          <Button variant="plain">Plain</Button>
          <Button variant="destructive">Destructive</Button>
          <Button loading>Loading</Button>
          <Button disabled>Disabled</Button>
          <Button size="sm" variant="tinted">
            Small
          </Button>
          <Button size="lg" tone="pink">
            Large
          </Button>
        </div>
      </Section>

      <Section title="Pills">
        <div className="flex flex-wrap items-center gap-2">
          {(['O-', 'O+', 'A+', 'AB-'] as const).map((g) => (
            <Badge key={g} group={g} />
          ))}
          <Badge group="B+" size="lg" />
          <UrgencyPill urgency="CRITICAL" />
          <UrgencyPill urgency="HIGH" />
          <UrgencyPill urgency="NORMAL" />
          <StatusPill status="BOOKED" />
          <StatusPill status="COMPLETED" />
          <StatusPill status="CANCELLED" />
          <StatusPill status="NO_SHOW" />
          <StatusPill status="TO_VERIFY" />
          <StatusPill status="UP" />
          <StatusPill status="DOWN" />
        </div>
      </Section>

      <Section title="Eligibility card">
        <div className="space-y-3">
          <EligibilityCard isLoading={false} bloodGroup="O-" eligibility={{ donorId: 5, eligible: true, lastDonationDate: null, nextEligibleDate: null }} />
          <EligibilityCard isLoading={false} bloodGroup="O-" eligibility={{ donorId: 5, eligible: false, lastDonationDate: day, nextEligibleDate: nextDays(40)[39]! }} />
        </div>
      </Section>

      <Section title="Stat tiles">
        <div className="grid grid-cols-2 gap-3">
          <StatTile label="Open needs" value={3} icon={<Droplets size={14} />} tone="pink" trend={{ value: 1, label: 'today' }} />
          <StatTile label="O− units" value={2} unit="units" icon={<Package size={14} />} tone="orange" trend={{ value: -2, label: 'this week' }} />
        </div>
      </Section>

      <Section title="Grouped list">
        <GroupedList header="Settings" footer="Footers explain the rows above them.">
          <ListRow icon={<Bell size={17} />} iconBg="var(--red)" title="Alerts" detail="3" to="/" />
          <ListRow icon={<CalendarDays size={17} />} iconBg="var(--blue)" title="Appointments" subtitle="Next on Thursday" onClick={() => toast.info('Row tapped')} />
          <ListRow icon={<Settings size={17} />} iconBg="var(--label-3)" title="Read-only" detail={<Badge group="O-" size="sm" />} />
        </GroupedList>
      </Section>

      <Section title="Forms">
        <div className="max-w-[520px]">
          <FormSection title="Text fields" footer="Errors appear when you leave a field, then follow each keystroke while you correct it.">
            <FieldRow>
              <div className="grid gap-4">
                <TextField label="First name" value={name} onChange={(e) => setName(e.target.value)} hint="As on your ID card." {...nameField.props} valid />
                <TextField label="Phone (optional)" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder={PHONE_EXAMPLE} {...phoneField.props} error={phoneField.message} />
                <TextField label="Email" value="amira.trabelsi@example.com" readOnly hint="From your sign-in account" />
                <TextArea label="Notes (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} showCount hint="Donors see these notes in their alert." />
              </div>
            </FieldRow>
          </FormSection>
          <FormSection title="Field rows" footer="Recording adds the units to your blood stock.">
            <FieldRow label="Quantity" hint="1 unit is one bag of about 450 ml.">
              <Stepper label="Quantity" value={qty} onChange={setQty} unit={qty === 1 ? 'unit' : 'units'} />
            </FieldRow>
            <FieldRow>
              <Switch checked={record} onChange={setRecord} label="Record donation" hint="The units go into your blood stock." />
            </FieldRow>
          </FormSection>
          <FormSection title="Blood type: donor">
            <FieldRow>
              <BloodGroupPicker value={group} onChange={setGroup} />
            </FieldRow>
          </FormSection>
          <FormSection title="Blood group: new need">
            <FieldRow>
              <BloodGroupPicker size="md" ariaLabel="Blood group" compatibility="need" value={need} onChange={setNeed} />
            </FieldRow>
          </FormSection>
          <div className="grid gap-6">
            <SubmitBar tone="pink" reason={need ? undefined : 'Choose a blood group to publish.'} summary={need ? `Publish need: 2 units of ${need.replace('-', '−')}, critical, as soon as possible` : undefined} onClick={() => toast.success('Need published')}>
              Publish need
            </SubmitBar>
            <SubmitBar reason="Change a detail to save." hardDisabled>
              Save changes
            </SubmitBar>
          </div>
        </div>
      </Section>

      <Section title="Controls">
        <div className="space-y-4">
          <SegmentedControl ariaLabel="Demo" value={seg} onChange={setSeg} segments={[{ value: 'upcoming', label: 'Upcoming' }, { value: 'past', label: 'Past' }]} />
          <ThemeToggle className="max-w-[300px]" />
          <Stepper label="Quantity" value={qty} onChange={setQty} unit="units" />
          <Card padded={false} className="max-w-[420px] px-4 py-3">
            <Switch checked={record} onChange={setRecord} label="Record donation" hint="Adds the units to your blood stock." />
          </Card>
          <BloodGroupPicker size="md" ariaLabel="Blood group" value={group} onChange={setGroup} className="max-w-[420px]" />
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
            <TextField label="First name" placeholder="Amira" />
            <TextField label="Phone" error="Enter a valid phone number" defaultValue="12" />
            <Select label="Urgency" options={[{ value: 'CRITICAL', label: 'Critical' }, { value: 'HIGH', label: 'High' }]} />
            <DateField label="Needed by (optional)" value={date} onChange={setDate} min={day} placeholder="As soon as possible" clearable hint="Popover on desktop, sheet on phone." />
          </div>
          <Card className="max-w-[340px]">
            <Calendar value={date ? new Date(`${date}T00:00`) : undefined} min={new Date(`${day}T00:00`)} onSelect={(x) => setDate(format(x, 'yyyy-MM-dd'))} />
          </Card>
        </div>
      </Section>

      <Section title="DateStrip and SlotGrid">
        <Card>
          <DateStrip days={days} value={d} onChange={setD} />
          <div className="my-4 h-px bg-separator" />
          <SlotGrid slots={slots} value={slot} onChange={(s) => setSlot(s.start)} />
        </Card>
      </Section>

      <Section title="Map">
        <MapView
          height={220}
          pins={[
            { id: 'h', lat: 36.8024, lng: 10.1625, label: 'Hôpital Charles Nicolle', color: 'pink' },
            { id: 'me', lat: 36.8065, lng: 10.1815, label: 'You', color: 'blue', kind: 'dot' },
          ]}
        />
      </Section>

      <Section title="Notices">
        <div className="space-y-3">
          <Notice tone="orange" title="No donor proposed">Donation service unavailable: no donor proposed until it is back</Notice>
          <Notice tone="green" title="Donation recorded">1 unit of O− added to your stock.</Notice>
          <Notice tone="blue">Matching ranks donors by distance, nearest first.</Notice>
        </div>
      </Section>

      <Section title="States">
        <div className="space-y-3">
          <SkeletonList rows={2} />
          <Skeleton className="h-24 w-full" rounded="rounded-card" />
          <EmptyState icon={<Inbox size={24} />} title="No alerts right now" message="When a hospital near you needs your blood type, the alert shows up here." />
          <ErrorState message="Booking refused: matching service unavailable, please try again later" onRetry={() => {}} />
        </div>
      </Section>

      <Section title="Overlays and feedback">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="tinted" onClick={() => setSheet(true)}>
            Open sheet
          </Button>
          <Button variant="destructive" onClick={() => setConfirm(true)}>
            Open confirm
          </Button>
          <Button variant="gray" onClick={() => toast.error('Booking refused: matching service unavailable, please try again later')}>
            Error toast
          </Button>
          <Button variant="gray" onClick={() => toast.success('Booked for tomorrow at 09:30')}>
            Success toast
          </Button>
          <SuccessCheck size={48} />
        </div>
      </Section>

      <Section title="AppShell">
        <div className="relative h-[420px] overflow-hidden rounded-card ring-1 ring-[var(--separator)]" style={{ transform: 'translateZ(0)' }}>
          <AppShell
            user={{ name: 'Amira Trabelsi', detail: 'amira.trabelsi@example.com', roleLabel: 'Donor' }}
            onLogout={() => toast.info('Signed out')}
            nav={[
              { to: '/', label: 'Home', icon: House, end: true },
              { to: '/alerts', label: 'Alerts', icon: Bell, badge: 2 },
              { to: '/appointments', label: 'Appointments', icon: CalendarDays },
              { to: '/profile', label: 'Profile', icon: UserRound },
            ]}
          >
            <LargeTitle title="Home" />
          </AppShell>
        </div>
      </Section>

      <Sheet
        open={sheet}
        onClose={() => setSheet(false)}
        title="Confirm your slot"
        description="Bottom sheet on phone, centred modal from 640 px."
        footer={
          <Button size="lg" fullWidth tone="pink" onClick={() => setSheet(false)}>
            Book this slot
          </Button>
        }
      >
        <p className="text-body text-label-2">Sheet content.</p>
      </Sheet>
      <ConfirmDialog
        open={confirm}
        title="Cancel this appointment?"
        message="The slot goes back to other donors."
        confirmLabel="Cancel appointment"
        destructive
        onConfirm={() => setConfirm(false)}
        onCancel={() => setConfirm(false)}
      />
    </div>
  );
}

/** /__gallery (dev only): every shared component, side by side in light and dark. */
export default function Gallery() {
  // /__gallery/welcome: the welcome page without Keycloak (role choices toast instead of redirecting).
  if (window.location.pathname.startsWith('/__gallery/welcome')) {
    return (
      <Suspense fallback={null}>
        <WelcomePreview />
      </Suspense>
    );
  }
  // /__gallery/journey: the welcome page's story section alone, on plum (?reduced forces reduced motion).
  if (window.location.pathname.startsWith('/__gallery/journey')) {
    return (
      <Suspense fallback={null}>
        <div style={{ background: '#2A0714', minHeight: '100dvh' }}>
          <div style={{ height: '60vh' }} />
          <JourneyStory reducedMotion={new URLSearchParams(window.location.search).has('reduced') || undefined} />
          <div style={{ height: '60vh' }} />
        </div>
      </Suspense>
    );
  }
  if (window.location.pathname.startsWith('/__gallery/app')) {
    return (
      <Suspense fallback={null}>
        <AppPreview />
      </Suspense>
    );
  }
  return (
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <div className="grid min-h-dvh xl:grid-cols-2">
        {(['light', 'dark'] as const).map((t) => (
          <div key={t} data-theme={t} className="bg-bg px-4 py-8 sm:px-8" style={{ background: 'var(--bg)' }}>
            <p className="mb-6 text-title text-label">{t === 'light' ? 'Light' : 'Dark'}</p>
            <Showcase />
          </div>
        ))}
      </div>
    </MemoryRouter>
  );
}
