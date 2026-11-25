import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { useCreateUser } from '@/api/users';
import type { BloodGroup } from '@/api/types';
import { BloodGroupPicker, BrandMark, Button, TextField, ThemeToggle, spring, toast } from '@/ui';
import { DEFAULT_POSITION, LocationPicker, type Position } from './LocationPicker';

const STEPS = ['About you', 'Blood type', 'Location'] as const;

/** First login (GET /api/users/me → 404): three steps, then POST /api/users with role DONOR. */
export function DonorOnboarding() {
  const { profile, logout } = useAuth();
  const create = useCreateUser();
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [firstName, setFirstName] = useState(profile.givenName ?? '');
  const [lastName, setLastName] = useState(profile.familyName ?? '');
  const [phone, setPhone] = useState(profile.phone ?? '');
  const [city, setCity] = useState('');
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>();
  const [pos, setPos] = useState<Position>(DEFAULT_POSITION);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    document.title = 'Welcome · MediLink';
  }, []);

  const email = profile.email ?? '';
  const valid = [firstName.trim() !== '' && lastName.trim() !== '' && email !== '', !!bloodGroup, true][step];

  const go = (to: number) => {
    setDir(to > step ? 1 : -1);
    setTouched(false);
    setStep(to);
  };

  const next = () => {
    if (!valid) {
      setTouched(true);
      return;
    }
    if (step < STEPS.length - 1) return go(step + 1);
    create.mutate(
      {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email,
        phone: phone.trim() || null,
        role: 'DONOR',
        bloodGroup: bloodGroup!,
        latitude: pos.lat,
        longitude: pos.lng,
        city: city.trim() || null,
      },
      { onSuccess: () => toast.success(`Welcome to MediLink, ${firstName.trim()}`) },
    );
  };

  return (
    <div className="flex min-h-dvh flex-col items-center px-4 pb-8 pt-6 sm:justify-center sm:py-10">
      <header className="mb-6 flex w-full max-w-[520px] items-center justify-between">
        <BrandMark />
        <button type="button" onClick={logout} className="text-body text-[var(--blue-ink)] hover:opacity-80">
          Sign out
        </button>
      </header>

      <main className="w-full max-w-[520px] overflow-hidden rounded-[22px] bg-surface shadow-card">
        <div className="px-6 pt-6 sm:px-8 sm:pt-8">
          <ol className="mb-6 grid grid-cols-3 gap-1.5" aria-label={`Step ${step + 1} of ${STEPS.length}`}>
            {STEPS.map((s, i) => (
              <li key={s} className="h-1 overflow-hidden rounded-full bg-fill" aria-current={i === step ? 'step' : undefined}>
                <motion.span
                  className="block h-full rounded-full bg-[var(--pink-fill)]"
                  initial={false}
                  animate={{ width: i <= step ? '100%' : '0%' }}
                  transition={spring}
                />
                <span className="sr-only">{s}</span>
              </li>
            ))}
          </ol>
          <p className="text-footnote font-medium text-label-2">
            Step {step + 1} of {STEPS.length}
          </p>
        </div>

        <div className="relative px-6 pb-6 sm:px-8 sm:pb-8">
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
                  <h1 className="text-[28px] font-bold leading-[34px] tracking-[-0.02em] text-label">Welcome to MediLink</h1>
                  <p className="mb-6 mt-2 text-body text-label-2">Hospitals near you will alert you when they need your blood type. Let’s set up your donor profile.</p>
                  <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
                    <TextField label="First name" value={firstName} onChange={(e) => setFirstName(e.target.value)} autoComplete="given-name" error={touched && !firstName.trim() ? 'Enter your first name' : undefined} />
                    <TextField label="Last name" value={lastName} onChange={(e) => setLastName(e.target.value)} autoComplete="family-name" error={touched && !lastName.trim() ? 'Enter your last name' : undefined} />
                  </div>
                  <div className="mt-4 grid gap-4">
                    <TextField label="Email" value={email} readOnly hint="From your sign-in account" className="text-label-2" />
                    <TextField label="Phone (optional)" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" placeholder="+216 20 123 456" />
                  </div>
                </>
              )}
              {step === 1 && (
                <>
                  <h1 className="text-[28px] font-bold leading-[34px] tracking-[-0.02em] text-label">What’s your blood type?</h1>
                  <p className="mb-6 mt-2 text-body text-label-2">We only alert you for needs your blood can meet. It’s on your donor card or a past lab result.</p>
                  <BloodGroupPicker value={bloodGroup} onChange={setBloodGroup} />
                  {touched && !bloodGroup && <p className="mt-3 px-1 text-footnote text-[var(--red-ink)]">Choose your blood type to continue.</p>}
                </>
              )}
              {step === 2 && (
                <>
                  <h1 className="text-[28px] font-bold leading-[34px] tracking-[-0.02em] text-label">Where do you live?</h1>
                  <p className="mb-5 mt-2 text-body text-label-2">The nearest hospitals are alerted first, so your position matters.</p>
                  <LocationPicker value={pos} onChange={setPos} height={220} />
                  <TextField containerClassName="mt-4" label="City (optional)" value={city} onChange={(e) => setCity(e.target.value)} autoComplete="address-level2" placeholder="Tunis" />
                </>
              )}
            </motion.section>
          </AnimatePresence>

          <div className="mt-8 flex items-center gap-3">
            {step > 0 && (
              <Button variant="gray" size="lg" icon={<ChevronLeft size={18} />} onClick={() => go(step - 1)} disabled={create.isPending} aria-label="Back">
                Back
              </Button>
            )}
            <Button size="lg" tone="pink" fullWidth className="flex-1" loading={create.isPending} onClick={next}>
              {step < STEPS.length - 1 ? 'Continue' : 'Create my profile'}
            </Button>
          </div>
        </div>
      </main>

      <footer className="mt-6 w-full max-w-[280px]">
        <ThemeToggle />
      </footer>
    </div>
  );
}
