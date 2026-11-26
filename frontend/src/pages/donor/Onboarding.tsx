import { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, ChevronLeft, MapPinned } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { usersApi } from '@/api/users';
import { qk } from '@/api/keys';
import type { BloodGroup, User, UserInput } from '@/api/types';
import { canGiveTo, groupLabel, listGroups } from '@/lib/bloodCompat';
import { CITIES, findCity } from '@/lib/cities';
import { cityName, normalizeTunisianPhone, personName, tunisianPhone } from '@/lib/validation';
import {
  Badge,
  BloodGroupPicker,
  BrandMark,
  Button,
  FieldRow,
  FormSection,
  SubmitBar,
  SuccessCheck,
  TextField,
  ThemeToggle,
  cn,
  spring,
  touchAll,
  useField,
} from '@/ui';
import { DEFAULT_POSITION, LocationPicker, formatPosition, type Position } from './LocationPicker';

const STEPS = ['About you', 'Blood type', 'Location', 'Review'] as const;

function Progress({ step, onJump }: { step: number; onJump: (i: number) => void }) {
  const pct = ((step + 1) / STEPS.length) * 100;
  return (
    <nav aria-label="Sign-up progress" className="mb-7">
      <div
        role="progressbar"
        aria-valuemin={1}
        aria-valuemax={STEPS.length}
        aria-valuenow={step + 1}
        aria-valuetext={`Step ${step + 1} of ${STEPS.length}: ${STEPS[step]}`}
        aria-label="Progress"
        className="h-1.5 overflow-hidden rounded-full bg-fill"
      >
        <motion.div className="h-full rounded-full bg-[var(--pink-fill)]" initial={false} animate={{ width: `${pct}%` }} transition={spring} />
      </div>
      <ol className="mt-2.5 grid grid-cols-4 gap-1">
        {STEPS.map((s, i) => {
          const done = i < step;
          const current = i === step;
          const content = (
            <>
              {done && <Check size={12} strokeWidth={3} className="shrink-0 text-[var(--green-ink)]" aria-hidden />}
              <span className="truncate">{s}</span>
              {done && <span className="sr-only">, done</span>}
            </>
          );
          return (
            <li key={s} aria-current={current ? 'step' : undefined} className={cn('min-w-0 text-[12px] leading-4 sm:text-footnote', i > 0 && 'text-center', i === STEPS.length - 1 && 'text-right')}>
              {done ? (
                <button
                  type="button"
                  onClick={() => onJump(i)}
                  className="inline-flex max-w-full items-center gap-1 rounded-md text-label-2 hover:text-label"
                  aria-label={`${s}, done. Go back to this step`}
                >
                  {content}
                </button>
              ) : (
                <span className={cn('inline-flex max-w-full items-center gap-1', current ? 'font-semibold text-label' : 'text-label-2')}>{content}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function StepHeading({ title, children, force }: { title: string; children?: React.ReactNode; force?: boolean }) {
  const ref = useRef<HTMLHeadingElement>(null);
  // Move focus to the new step's title, so keyboard and screen-reader users start at the top of it.
  useEffect(() => {
    if (force || (document.activeElement && document.activeElement !== document.body)) ref.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="mb-6 px-1">
      <h1 ref={ref} tabIndex={-1} className="text-[28px] font-bold leading-[34px] tracking-[-0.02em] text-label outline-none">
        {title}
      </h1>
      {children && <p className="mt-2 text-body text-label-2">{children}</p>}
    </div>
  );
}

function ReviewRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-[48px] items-center justify-between gap-4 px-4 py-2.5">
      <dt className="shrink-0 text-body text-label">{label}</dt>
      <dd className="min-w-0 text-right text-body text-label-2">{children}</dd>
    </div>
  );
}

/** First login (GET /api/users/me → 404): about you, blood type, location, review → POST /api/users, then what happens next. */
export function DonorOnboarding() {
  const { profile, logout } = useAuth();
  const qc = useQueryClient();
  const create = useMutation({ mutationFn: usersApi.create });
  const [created, setCreated] = useState<User>();
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [firstName, setFirstName] = useState(profile.givenName ?? '');
  const [lastName, setLastName] = useState(profile.familyName ?? '');
  const [phone, setPhone] = useState(profile.phone ?? '');
  const [city, setCity] = useState('');
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>();
  const [groupError, setGroupError] = useState(false);
  const [pos, setPos] = useState<Position>(DEFAULT_POSITION);
  const ids = { first: useId(), last: useId(), phone: useId(), city: useId() };

  const first = useField(firstName, personName('first name'));
  const last = useField(lastName, personName('last name'));
  const tel = useField(phone, tunisianPhone);
  const town = useField(city, cityName);

  useEffect(() => {
    document.title = 'Welcome · MediLink';
  }, []);

  const email = profile.email ?? '';
  const knownCity = findCity(city);
  const pinAtCity = knownCity && Math.abs(knownCity.lat - pos.lat) < 1e-4 && Math.abs(knownCity.lng - pos.lng) < 1e-4;

  const reason = [
    first.message || last.message ? 'Add your first and last name to continue.' : tel.message ? 'Fix the phone number, or leave it empty, to continue.' : !email ? 'Your sign-in account has no email. Sign out and add one.' : undefined,
    bloodGroup ? undefined : 'Choose your blood type to continue.',
    town.message ? 'Fix the city name, or leave it empty, to continue.' : undefined,
    undefined,
  ][step];

  const go = (to: number) => {
    setDir(to > step ? 1 : -1);
    setStep(to);
  };

  const body = (): UserInput => ({
    firstName: firstName.trim(),
    lastName: lastName.trim(),
    email,
    phone: normalizeTunisianPhone(phone) ?? null,
    role: 'DONOR',
    bloodGroup: bloodGroup!,
    latitude: pos.lat,
    longitude: pos.lng,
    city: city.trim() || null,
  });

  const next = () => {
    if (reason) {
      if (step === 0) touchAll([{ ...first, id: ids.first }, { ...last, id: ids.last }, { ...tel, id: ids.phone }]);
      if (step === 1) setGroupError(true);
      if (step === 2) touchAll([{ ...town, id: ids.city }]);
      return;
    }
    if (step < STEPS.length - 1) return go(step + 1);
    create.mutate(body(), { onSuccess: setCreated });
  };

  const tidyPhone = () => {
    tel.touch();
    const n = normalizeTunisianPhone(phone);
    if (n) setPhone(n);
  };

  if (created) {
    return (
      <div className="flex min-h-dvh flex-col items-center px-4 pb-8 pt-6 sm:justify-center sm:py-10">
        <main className="w-full max-w-[520px]" data-testid="onboarding-success">
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-center px-2 text-center">
            <SuccessCheck size={80} />
            <div className="mt-6">
              <StepHeading title={`You’re on the donor list, ${created.firstName}`} force>
                Your {groupLabel(created.bloodGroup ?? bloodGroup!)} donor profile is ready.
              </StepHeading>
            </div>
          </motion.div>
          <FormSection className="mt-8" title="What happens next" as="h2">
            <ol>
              {[
                ['A hospital near you needs blood', 'You get an alert when a hospital nearby needs a group you can give to.'],
                ['You choose a slot', 'Pick a day and time that suit you. It takes a few seconds.'],
                ['You give, and it is recorded', 'The hospital records your donation and you see when you can give again.'],
              ].map(([t, d], i) => (
                <li key={t} className="flex gap-3.5 px-4 py-3.5 [&:not(:first-child)]:hairline-t">
                  <span className="tabular flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-pink-tint text-footnote font-bold text-[var(--pink-ink)]" aria-hidden>
                    {i + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="text-body font-medium text-label">{t}</p>
                    <p className="mt-0.5 text-footnote text-label-2">{d}</p>
                  </div>
                </li>
              ))}
            </ol>
          </FormSection>
          <Button size="lg" tone="pink" fullWidth className="mt-6" onClick={() => qc.setQueryData(qk.me, created)}>
            Go to my home
          </Button>
        </main>
      </div>
    );
  }

  const giveTo = bloodGroup ? canGiveTo(bloodGroup) : [];

  return (
    <div className="flex min-h-dvh flex-col items-center px-4 pb-8 pt-6 sm:py-10">
      <header className="mb-6 flex w-full max-w-[560px] items-center justify-between">
        <BrandMark />
        <button type="button" onClick={logout} className="rounded-md text-body text-[var(--blue-ink)] hover:opacity-80">
          Sign out
        </button>
      </header>

      <main className="w-full max-w-[560px]">
        <Progress step={step} onJump={go} />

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
                <StepHeading title="Welcome to MediLink">Hospitals near you will alert you when they need your blood type. Let’s set up your donor profile.</StepHeading>
                <FormSection title="Your name" as="h2">
                  <FieldRow>
                    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
                      <TextField id={ids.first} label="First name" value={firstName} onChange={(e) => setFirstName(e.target.value)} autoComplete="given-name" {...first.props} />
                      <TextField id={ids.last} label="Last name" value={lastName} onChange={(e) => setLastName(e.target.value)} autoComplete="family-name" {...last.props} />
                    </div>
                  </FieldRow>
                </FormSection>
                <FormSection title="Contact" as="h2" footer="The hospital uses your phone only about your appointments.">
                  <FieldRow>
                    <div className="grid gap-4">
                      <TextField label="Email" value={email} readOnly hint="From your sign-in account" />
                      <TextField
                        id={ids.phone}
                        label="Phone (optional)"
                        type="tel"
                        inputMode="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        autoComplete="tel"
                        placeholder="+216 20 123 456"
                        hint="A Tunisian number, 8 digits."
                        {...tel.props}
                        onBlur={tidyPhone}
                      />
                    </div>
                  </FieldRow>
                </FormSection>
              </>
            )}
            {step === 1 && (
              <>
                <StepHeading title="What’s your blood type?">We only alert you for needs your blood can meet.</StepHeading>
                <FormSection
                  title="Blood type"
                  as="h2"
                  footer="It’s on your donor card or a past lab result. Only a hospital team can change it later."
                >
                  <FieldRow>
                    <BloodGroupPicker
                      value={bloodGroup}
                      onChange={setBloodGroup}
                      error={groupError ? 'Tap the tile that matches your donor card.' : undefined}
                    />
                  </FieldRow>
                </FormSection>
              </>
            )}
            {step === 2 && (
              <>
                <StepHeading title="Where do you live?">The nearest hospitals alert you first, so your position matters.</StepHeading>
                <FormSection title="Home" as="h2">
                  <FieldRow>
                    <LocationPicker value={pos} onChange={setPos} height={220} fallbackHint="Type your city below, or drag the pin." />
                  </FieldRow>
                </FormSection>
                <FormSection title="City" as="h2">
                  <FieldRow>
                    <TextField
                      id={ids.city}
                      label="City (optional)"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      autoComplete="address-level2"
                      placeholder="Tunis"
                      list="tn-cities"
                      hint="Can’t share your location? Type your city and move the pin there."
                      {...town.props}
                    />
                    <datalist id="tn-cities">
                      {CITIES.map((c) => (
                        <option key={c.name} value={c.name} />
                      ))}
                    </datalist>
                    {knownCity && !pinAtCity && (
                      <Button className="mt-3" size="sm" variant="tinted" icon={<MapPinned size={14} />} onClick={() => setPos({ lat: knownCity.lat, lng: knownCity.lng })}>
                        Move the pin to {knownCity.name}
                      </Button>
                    )}
                  </FieldRow>
                </FormSection>
              </>
            )}
            {step === 3 && (
              <>
                <StepHeading title="Check your details">Hospitals rely on these. Edit anything before you create your profile.</StepHeading>
                <FormSection title="About you" as="h2" action={<EditLink onClick={() => go(0)} label="Edit about you" />}>
                  <dl className="[&>*+*]:hairline-t">
                    <ReviewRow label="Name">
                      {firstName.trim()} {lastName.trim()}
                    </ReviewRow>
                    <ReviewRow label="Email">
                      <span className="block truncate">{email}</span>
                    </ReviewRow>
                    <ReviewRow label="Phone">{normalizeTunisianPhone(phone) ?? 'Not given'}</ReviewRow>
                  </dl>
                </FormSection>
                <FormSection title="Blood type" as="h2" action={<EditLink onClick={() => go(1)} label="Edit blood type" />}>
                  <dl className="[&>*+*]:hairline-t">
                    <ReviewRow label="Group">{bloodGroup && <Badge group={bloodGroup} size="sm" />}</ReviewRow>
                    <ReviewRow label="Can give to">{listGroups(giveTo)}</ReviewRow>
                  </dl>
                </FormSection>
                <FormSection
                  title="Location"
                  as="h2"
                  action={<EditLink onClick={() => go(2)} label="Edit location" />}
                  footer="Hospitals never see your position, only how far you are from them."
                >
                  <dl className="[&>*+*]:hairline-t">
                    <ReviewRow label="City">{city.trim() || 'Not given'}</ReviewRow>
                    <ReviewRow label="Pin">
                      <span className="tabular">{formatPosition(pos)}</span>
                    </ReviewRow>
                  </dl>
                </FormSection>
              </>
            )}
          </motion.section>
        </AnimatePresence>

        <div className="mt-7 flex items-end gap-3">
          {step > 0 && (
            <Button variant="gray" size="lg" icon={<ChevronLeft size={18} />} onClick={() => go(step - 1)} disabled={create.isPending}>
              Back
            </Button>
          )}
          <SubmitBar
            className="min-w-0 flex-1"
            tone="pink"
            reason={reason}
            summary={step === 3 && bloodGroup ? `Creates your ${groupLabel(bloodGroup)} donor profile${city.trim() ? ` in ${city.trim()}` : ''}.` : undefined}
            loading={create.isPending}
            onClick={next}
          >
            {step < STEPS.length - 1 ? 'Continue' : 'Create my profile'}
          </SubmitBar>
        </div>
      </main>

      <footer className="mt-8 w-full max-w-[280px]">
        <ThemeToggle />
      </footer>
    </div>
  );
}

function EditLink({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className="rounded-md text-footnote font-medium text-[var(--blue-ink)] hover:opacity-80">
      Edit
    </button>
  );
}
