import { useEffect, useId, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, MapPinned } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import type { SignupRole } from '@/auth/signup';
import { useRegister } from '@/api/users';
import type { RegistrationInput } from '@/api/types';
import { useRoleTheme } from '@/brand/roles';
import { CITIES, findCity } from '@/lib/cities';
import { cityName, licenceNumber, normalizeTunisianPhone, organisationName, personName, requiredTunisianPhone, streetAddress } from '@/lib/validation';
import { BrandMark, Button, FieldRow, FormSection, SubmitBar, TextField, ThemeToggle, touchAll, useField } from '@/ui';
import { DEFAULT_POSITION, LocationPicker, formatPosition, type Position } from '../donor/LocationPicker';
import { EditLink, Progress, ReviewRow, StepHeading } from '../shared/OnboardingKit';

type SiteRole = Exclude<SignupRole, 'donor'>;

const STEPS = ['Organisation', 'Location', 'Contact', 'Review'] as const;

/** Copy that differs between a hospital and a pharmacy. Everything else is shared. */
const copy = {
  hospital: {
    noun: 'hospital',
    title: 'Register your hospital',
    intro: 'Hospitals on MediLink publish blood needs and reach compatible donors nearby. A MediLink admin verifies every hospital first.',
    namePlaceholder: 'Hôpital Charles Nicolle',
    licenceLabel: 'Registration number',
    licenceHint: 'The Ministry of Health registration number on your official papers.',
    licencePlaceholder: 'MS-2019-0412',
    whereIntro: 'Donors see how far they are from you, and the nearest are alerted first.',
    contactIntro: 'The MediLink team calls this person to verify the hospital.',
  },
  pharmacy: {
    noun: 'pharmacy',
    title: 'Register your pharmacy',
    intro: 'Pharmacies on MediLink track their stock and share surplus medicines with hospitals. A MediLink admin verifies every pharmacy first.',
    namePlaceholder: 'Pharmacie Ennasr',
    licenceLabel: 'Licence number',
    licenceHint: 'The licence number from the Order of Pharmacists, on your official papers.',
    licencePlaceholder: 'OPT-2021-1187',
    whereIntro: 'Hospitals see where your surplus is, so they can collect it quickly.',
    contactIntro: 'The MediLink team calls this person to verify the pharmacy.',
  },
} as const;

/**
 * First login of a hospital or pharmacy sign-up (GET /api/users/me → 404 and the sign-up started as a site):
 * organisation, location, contact, review → POST /api/users/registrations → the verification screen.
 */
export function SiteOnboarding({ role }: { role: SiteRole }) {
  useRoleTheme(role);
  const c = copy[role];
  const { profile, logout } = useAuth();
  const register = useRegister();
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [siteName, setSiteName] = useState('');
  const [licence, setLicence] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [pos, setPos] = useState<Position>(DEFAULT_POSITION);
  const [moved, setMoved] = useState(false);
  const [firstName, setFirstName] = useState(profile.givenName ?? '');
  const [lastName, setLastName] = useState(profile.familyName ?? '');
  const [phone, setPhone] = useState(profile.phone ?? '');
  const ids = { name: useId(), licence: useId(), address: useId(), city: useId(), first: useId(), last: useId(), phone: useId() };

  const name = useField(siteName, organisationName(role));
  const lic = useField(licence, licenceNumber);
  const addr = useField(address, streetAddress);
  const town = useField(city, (v) => (v.trim() ? cityName(v) : 'Enter the city, like Tunis'));
  const first = useField(firstName, personName('first name'));
  const last = useField(lastName, personName('last name'));
  const tel = useField(phone, requiredTunisianPhone);

  useEffect(() => {
    document.title = `${c.title} · MediLink`;
  }, [c.title]);

  const email = profile.email ?? '';
  const knownCity = findCity(city);
  const pinAtCity = knownCity && Math.abs(knownCity.lat - pos.lat) < 1e-4 && Math.abs(knownCity.lng - pos.lng) < 1e-4;

  const reason = [
    name.message || lic.message ? `Add the ${c.noun}’s name and ${c.licenceLabel.toLowerCase()} to continue.` : undefined,
    addr.message || town.message ? 'Add the address and city to continue.' : !moved ? `Place the pin on the ${c.noun}: drag it, or move it to the city.` : undefined,
    first.message || last.message ? 'Add the contact person’s first and last name to continue.' : tel.message ? 'Add a phone number the MediLink team can call.' : !email ? 'Your sign-in account has no email. Sign out and add one.' : undefined,
    undefined,
  ][step];

  const go = (to: number) => {
    setDir(to > step ? 1 : -1);
    setStep(to);
  };

  const place = (p: Position) => {
    setPos(p);
    setMoved(true);
  };

  const body = (): RegistrationInput => ({
    firstName: firstName.trim(),
    lastName: lastName.trim(),
    email,
    phone: normalizeTunisianPhone(phone) ?? phone.trim(),
    role: role === 'hospital' ? 'HOSPITAL' : 'PHARMACY',
    bloodGroup: null,
    siteName: siteName.trim(),
    licenseNumber: licence.trim().toUpperCase(),
    address: address.trim(),
    city: city.trim(),
    latitude: pos.lat,
    longitude: pos.lng,
  });

  const next = () => {
    if (reason) {
      if (step === 0) touchAll([{ ...name, id: ids.name }, { ...lic, id: ids.licence }]);
      if (step === 1) touchAll([{ ...addr, id: ids.address }, { ...town, id: ids.city }]);
      if (step === 2) touchAll([{ ...first, id: ids.first }, { ...last, id: ids.last }, { ...tel, id: ids.phone }]);
      return;
    }
    if (step < STEPS.length - 1) return go(step + 1);
    // The answer (status PENDING_VERIFICATION) becomes the profile: the verification screen replaces this one.
    register.mutate(body());
  };

  const tidyPhone = () => {
    tel.touch();
    const n = normalizeTunisianPhone(phone);
    if (n) setPhone(n);
  };

  return (
    <div className="flex min-h-dvh flex-col items-center px-4 pb-8 pt-6 sm:py-10" data-testid="site-onboarding">
      <header className="mb-6 flex w-full max-w-[560px] items-center justify-between">
        <span className="inline-flex items-center gap-2.5">
          <BrandMark />
          <span className="rounded-full bg-[var(--accent-tint)] px-2.5 py-0.5 text-footnote font-semibold text-[var(--accent-ink)]">
            {role === 'hospital' ? 'Hospital' : 'Pharmacy'}
          </span>
        </span>
        <button type="button" onClick={logout} className="rounded-md text-body text-[var(--blue-ink)] hover:opacity-80">
          Sign out
        </button>
      </header>

      <main className="w-full max-w-[560px]">
        <Progress steps={STEPS} step={step} onJump={go} />

        <AnimatePresence mode="wait" custom={dir} initial={false}>
          <motion.section
            key={step}
            custom={dir}
            initial={{ opacity: 0, x: dir * 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: dir * -24 }}
            transition={{ duration: 0.2, ease: [0.25, 0.1, 0.25, 1] }}
          >
            {step === 0 && (
              <>
                <StepHeading title={c.title}>{c.intro}</StepHeading>
                <FormSection title="Organisation" as="h2" footer="Use the name and number exactly as they appear on your official papers, so the check is quick.">
                  <FieldRow>
                    <div className="grid gap-4">
                      <TextField
                        id={ids.name}
                        label={role === 'hospital' ? 'Hospital name' : 'Pharmacy name'}
                        value={siteName}
                        onChange={(e) => setSiteName(e.target.value)}
                        autoComplete="organization"
                        placeholder={c.namePlaceholder}
                        {...name.props}
                      />
                      <TextField
                        id={ids.licence}
                        label={c.licenceLabel}
                        value={licence}
                        onChange={(e) => setLicence(e.target.value)}
                        autoComplete="off"
                        autoCapitalize="characters"
                        spellCheck={false}
                        placeholder={c.licencePlaceholder}
                        hint={c.licenceHint}
                        {...lic.props}
                      />
                    </div>
                  </FieldRow>
                </FormSection>
              </>
            )}
            {step === 1 && (
              <>
                <StepHeading title={`Where is the ${c.noun}?`}>{c.whereIntro}</StepHeading>
                <FormSection title="Address" as="h2">
                  <FieldRow>
                    <div className="grid gap-4">
                      <TextField
                        id={ids.address}
                        label="Street address"
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        autoComplete="street-address"
                        placeholder="1 Boulevard du 9 Avril"
                        {...addr.props}
                      />
                      <TextField
                        id={ids.city}
                        label="City"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        autoComplete="address-level2"
                        placeholder="Tunis"
                        list="tn-site-cities"
                        {...town.props}
                      />
                      <datalist id="tn-site-cities">
                        {CITIES.map((x) => (
                          <option key={x.name} value={x.name} />
                        ))}
                      </datalist>
                    </div>
                  </FieldRow>
                </FormSection>
                <FormSection title="Map location" as="h2">
                  <FieldRow>
                    <LocationPicker
                      value={pos}
                      onChange={place}
                      height={240}
                      pinHint={`Drag the pin onto the ${c.noun}’s entrance. ${role === 'hospital' ? 'Donors' : 'Hospitals'} see it on their map.`}
                      fallbackHint={`Type the city above, then drag the pin onto the ${c.noun}.`}
                      actions={
                        knownCity &&
                        !pinAtCity && (
                          <Button size="sm" variant="tinted" icon={<MapPinned size={14} />} onClick={() => place({ lat: knownCity.lat, lng: knownCity.lng })}>
                            Move the pin to {knownCity.name}
                          </Button>
                        )
                      }
                    />
                  </FieldRow>
                </FormSection>
              </>
            )}
            {step === 2 && (
              <>
                <StepHeading title="Who should we call?">{c.contactIntro}</StepHeading>
                <FormSection title="Contact person" as="h2">
                  <FieldRow>
                    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
                      <TextField id={ids.first} label="First name" value={firstName} onChange={(e) => setFirstName(e.target.value)} autoComplete="given-name" {...first.props} />
                      <TextField id={ids.last} label="Last name" value={lastName} onChange={(e) => setLastName(e.target.value)} autoComplete="family-name" {...last.props} />
                    </div>
                  </FieldRow>
                </FormSection>
                <FormSection title="Contact" as="h2" footer="Only the MediLink team and the hospitals you work with see these.">
                  <FieldRow>
                    <div className="grid gap-4">
                      <TextField label="Email" value={email} readOnly hint="From your sign-in account" />
                      <TextField
                        id={ids.phone}
                        label="Contact phone"
                        type="tel"
                        inputMode="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        autoComplete="tel"
                        placeholder="+216 71 123 456"
                        hint="A Tunisian number, 8 digits. A landline is fine."
                        {...tel.props}
                        onBlur={tidyPhone}
                      />
                    </div>
                  </FieldRow>
                </FormSection>
              </>
            )}
            {step === 3 && (
              <>
                <StepHeading title="Check your registration">A MediLink admin compares these with the official register. Edit anything before you send it.</StepHeading>
                <FormSection title="Organisation" as="h2" action={<EditLink onClick={() => go(0)} label="Edit organisation" />}>
                  <dl className="[&>*+*]:hairline-t">
                    <ReviewRow label="Name">{siteName.trim()}</ReviewRow>
                    <ReviewRow label={c.licenceLabel}>
                      <span>{licence.trim().toUpperCase()}</span>
                    </ReviewRow>
                  </dl>
                </FormSection>
                <FormSection title="Location" as="h2" action={<EditLink onClick={() => go(1)} label="Edit location" />}>
                  <dl className="[&>*+*]:hairline-t">
                    <ReviewRow label="Address">{address.trim()}</ReviewRow>
                    <ReviewRow label="City">{city.trim()}</ReviewRow>
                    <ReviewRow label="Pin">
                      <span className="tabular">{formatPosition(pos)}</span>
                    </ReviewRow>
                  </dl>
                </FormSection>
                <FormSection title="Contact" as="h2" action={<EditLink onClick={() => go(2)} label="Edit contact" />}>
                  <dl className="[&>*+*]:hairline-t">
                    <ReviewRow label="Person">
                      {firstName.trim()} {lastName.trim()}
                    </ReviewRow>
                    <ReviewRow label="Phone">{normalizeTunisianPhone(phone) ?? phone}</ReviewRow>
                    <ReviewRow label="Email">
                      <span className="block truncate">{email}</span>
                    </ReviewRow>
                  </dl>
                </FormSection>
              </>
            )}
          </motion.section>
        </AnimatePresence>

        <div className="mt-7 flex items-end gap-3">
          {step > 0 && (
            <Button variant="gray" size="lg" icon={<ChevronLeft size={18} />} onClick={() => go(step - 1)} disabled={register.isPending}>
              Back
            </Button>
          )}
          <SubmitBar
            className="min-w-0 flex-1"
            tone="accent"
            reason={reason}
            summary={step === 3 ? `Sends ${siteName.trim()} to MediLink for verification. You can sign in while you wait.` : undefined}
            loading={register.isPending}
            onClick={next}
          >
            {step < STEPS.length - 1 ? 'Continue' : 'Send for verification'}
          </SubmitBar>
        </div>
      </main>

      <footer className="mt-8 w-full max-w-[280px]">
        <ThemeToggle />
      </footer>
    </div>
  );
}
