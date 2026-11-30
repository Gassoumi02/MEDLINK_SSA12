import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { format } from 'date-fns';
import { motion } from 'framer-motion';
import { BadgeCheck, CircleCheck, FileText, MapPin, Phone, RotateCw } from 'lucide-react';
import { useAuth, useMe } from '@/auth';
import { clearSignupRole } from '@/auth/signup';
import type { User } from '@/api/types';
import { PulseMap } from '@/brand/PulseMap';
import { rolePalette, useRoleTheme } from '@/brand/roles';
import { brand } from '@/brand/tokens';
import { reloadApp } from '@/lib/reload';
import { Button, DropGlyph, FormSection, MapView, Notice, ThemeToggle, toast } from '@/ui';
import { ReviewRow } from '../shared/OnboardingKit';

type Mode = 'pending' | 'rejected' | 'approved';

const siteNoun = (u: User) => (u.role === 'PHARMACY' ? 'pharmacy' : 'hospital');

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-3.5 px-4 py-3.5 [&:not(:first-child)]:hairline-t">
      <span
        className="tabular flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--accent-tint)] text-footnote font-bold text-[var(--accent-ink)]"
        aria-hidden
      >
        {n}
      </span>
      <div className="min-w-0">
        <p className="text-body font-medium text-label">{title}</p>
        <p className="mt-0.5 text-footnote text-label-2">{children}</p>
      </div>
    </li>
  );
}

function Check({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-3.5 px-4 py-3.5 [&:not(:first-child)]:hairline-t">
      <span className="mt-0.5 shrink-0 text-[var(--accent-ink)]" aria-hidden>
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-body font-medium text-label">{title}</p>
        <p className="mt-0.5 text-footnote text-label-2">{children}</p>
      </div>
    </li>
  );
}

/**
 * What a hospital or pharmacy sees while its registration is checked (PENDING_VERIFICATION), when it was
 * turned down (REJECTED, with the reason), and right after approval while its token still lacks the role.
 * The rest of the app stays closed until then.
 */
export function VerificationScreen({ me, mode }: { me: User; mode: Mode }) {
  const role = me.role === 'PHARMACY' ? 'pharmacy' : 'hospital';
  useRoleTheme(role);
  const auth = useAuth();
  const { refetch } = useMe();
  const palette = rolePalette[role];
  const noun = siteNoun(me);
  const name = me.siteName ?? `${me.firstName} ${me.lastName}`;
  const [checking, setChecking] = useState(false);
  const [checkedAt, setCheckedAt] = useState<Date>();

  useEffect(() => {
    document.title = `${mode === 'rejected' ? 'Not verified' : mode === 'approved' ? 'Verified' : 'Waiting for verification'} · MediLink`;
  }, [mode]);

  const checkAgain = async () => {
    setChecking(true);
    try {
      const r = await refetch();
      // A fresh token carries any realm role an admin granted since sign in.
      await auth.refresh?.().catch(() => false);
      if (r.data?.status === 'ACTIVE') {
        clearSignupRole();
        reloadApp();
        return;
      }
      setCheckedAt(new Date());
      if (r.data?.status === 'PENDING_VERIFICATION') toast.info(`Still waiting. An admin hasn’t checked ${name} yet.`);
    } finally {
      setChecking(false);
    }
  };

  const hero = {
    '--hero': palette.hero,
    '--hero-2': palette.hero2,
    background: palette.hero,
    color: brand.onPlum,
    colorScheme: 'dark',
  } as CSSProperties;
  const onHero2 = { color: brand.onPlum2 };
  const focusOnHero = 'focus-visible:!shadow-[0_0_0_1.5px_rgba(255,244,246,.92),0_0_0_5px_rgba(255,255,255,.25)]';

  const status =
    mode === 'pending'
      ? { label: 'Waiting for verification', title: `We’re verifying ${name}`, text: `New ${noun === 'hospital' ? 'hospitals' : 'pharmacies'} are reviewed by MediLink before they go live. It usually takes one working day.` }
      : mode === 'rejected'
        ? { label: 'Not verified', title: `We couldn’t verify ${name}`, text: `A MediLink admin checked your registration and couldn’t confirm it. The reason is below.` }
        : { label: 'Verified', title: `${name} is verified`, text: `Your ${noun} is active on MediLink. Open your dashboard to start.` };

  const sent = (
    <FormSection title="What you sent" as="h2">
      <dl className="[&>*+*]:hairline-t">
        <ReviewRow label="Name">{name}</ReviewRow>
        <ReviewRow label={noun === 'hospital' ? 'Registration number' : 'Licence number'}>
          <span>{me.licenseNumber ?? 'Not given'}</span>
        </ReviewRow>
        <ReviewRow label="Address">{[me.address, me.city].filter(Boolean).join(', ') || 'Not given'}</ReviewRow>
        <ReviewRow label="Contact">
          {me.firstName} {me.lastName}
        </ReviewRow>
        <ReviewRow label="Phone">{me.phone ?? 'Not given'}</ReviewRow>
        <ReviewRow label="Email">
          <span className="block truncate">{me.email}</span>
        </ReviewRow>
      </dl>
      {me.latitude != null && me.longitude != null && (
        <div className="p-2">
          <MapView
            height={150}
            interactive={false}
            pins={[{ id: 'site', lat: me.latitude, lng: me.longitude, label: name, color: noun === 'pharmacy' ? 'green' : 'pink' }]}
          />
        </div>
      )}
    </FormSection>
  );

  return (
    <div className="min-h-dvh bg-bg" data-testid={`verification-${mode}`}>
      <section className="relative isolate overflow-hidden" style={hero}>
        <div className="pointer-events-none absolute inset-0 -z-10" aria-hidden="true">
          <div className="absolute inset-0 [background:radial-gradient(55%_80%_at_78%_40%,var(--hero-2),transparent_72%)]" />
          <PulseMap className="absolute inset-y-0 right-0 h-full w-full opacity-70 sm:w-[70%]" layout="hero" glowColor={palette.glow} />
          <div className="absolute inset-0 [background:linear-gradient(90deg,var(--hero)_18%,transparent_75%)]" />
        </div>
        <div className="mx-auto max-w-[920px] px-4 pb-10 pt-5 sm:px-8 sm:pb-14 sm:pt-8">
          <header className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5">
              <DropGlyph size={24} color={palette.glow} />
              <span className="text-[19px] font-semibold tracking-[-0.02em]">MediLink</span>
            </span>
            <button type="button" onClick={auth.logout} className={`rounded-md px-1 text-body font-medium ${focusOnHero}`} style={{ color: brand.onPlum }}>
              Sign out
            </button>
          </header>

          <p className="mt-12 inline-flex items-center gap-2 rounded-full px-3 py-1 text-footnote font-semibold sm:mt-16" style={{ background: 'rgba(255,244,246,.1)' }}>
            {mode === 'pending' ? (
              <motion.span
                className="h-2 w-2 rounded-full"
                style={{ background: palette.glow }}
                animate={{ opacity: [1, 0.35, 1] }}
                transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
                aria-hidden
              />
            ) : (
              <span className="h-2 w-2 rounded-full" style={{ background: mode === 'rejected' ? '#FF8A80' : palette.glow }} aria-hidden />
            )}
            {status.label}
          </p>
          <h1 className="mt-4 max-w-[16ch] text-[34px] font-bold leading-[1.05] tracking-[-0.03em] sm:text-[48px]">{status.title}</h1>
          <p className="mt-3 max-w-[34rem] text-[17px] leading-[24px]" style={onHero2}>
            {status.text}
          </p>
        </div>
      </section>

      <main className="mx-auto max-w-[920px] px-4 pb-12 pt-8 sm:px-8">
        {mode === 'rejected' && (
          <Notice tone="red" title="Reason from the MediLink team" className="mb-6">
            {me.rejectionReason || 'No reason was given.'}
          </Notice>
        )}

        <div className="grid gap-x-8 gap-y-6 lg:grid-cols-2">
          <div>
            {mode === 'pending' && (
              <>
                <FormSection title="What we check" as="h2">
                  <ul>
                    <Check icon={<FileText size={18} />} title={noun === 'hospital' ? 'Your registration number' : 'Your licence number'}>
                      {me.licenseNumber ? <span className="font-medium text-label">{me.licenseNumber}</span> : 'The number you sent'}, against the{' '}
                      {noun === 'hospital' ? 'Ministry of Health register' : 'Order of Pharmacists register'}.
                    </Check>
                    <Check icon={<MapPin size={18} />} title="The address and map pin">
                      That the {noun} is where the pin is, so donors and hospitals find it.
                    </Check>
                    <Check icon={<Phone size={18} />} title="The contact phone">
                      We may call {me.firstName} {me.lastName} on {me.phone ?? 'the number you gave'}.
                    </Check>
                  </ul>
                </FormSection>
                <FormSection title="What happens next" as="h2">
                  <ol>
                    <Step n={1} title={`An admin approves ${name}`}>
                      Your account gets the {noun} role. Nothing else to send unless we call.
                    </Step>
                    <Step n={2} title="Check again, or sign in again">
                      Your {noun} dashboard opens, with your site on the map.
                    </Step>
                    {noun === 'hospital' ? (
                      <Step n={3} title="Publish your first need">
                        Compatible donors nearby get an alert, nearest first.
                      </Step>
                    ) : (
                      <Step n={3} title="Record your stock">
                        Declare surplus medicines so hospitals can collect them.
                      </Step>
                    )}
                  </ol>
                </FormSection>
              </>
            )}
            {mode === 'rejected' && (
              <FormSection title="What you can do" as="h2">
                <ol>
                  <Step n={1} title="Read the reason above">
                    It says which detail didn’t match the official register.
                  </Step>
                  <Step n={2} title="Contact the MediLink team">
                    Send the corrected details. They can reopen your registration, then Check again shows the result.
                  </Step>
                </ol>
              </FormSection>
            )}
            {mode === 'approved' && (
              <FormSection title="What changed" as="h2">
                <ul>
                  <Check icon={<BadgeCheck size={18} />} title={`${name} is active`}>
                    Verified {me.verifiedAt ? `on ${format(new Date(me.verifiedAt), 'd MMM yyyy')}` : 'by a MediLink admin'}.
                  </Check>
                  <Check icon={<CircleCheck size={18} />} title="Your dashboard is ready">
                    It opens as soon as your sign-in picks up the {noun} role.
                  </Check>
                </ul>
              </FormSection>
            )}
            {/* The action sits right under what happens next: on phones it comes before the summary. */}
            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <Button size="lg" tone="accent" icon={mode === 'approved' ? undefined : <RotateCw size={17} />} loading={checking} onClick={checkAgain}>
                {mode === 'approved' ? 'Open my dashboard' : 'Check again'}
              </Button>
              <Button size="lg" variant="gray" onClick={auth.logout}>
                Sign out
              </Button>
              <p className="text-footnote text-label-2 sm:basis-full" aria-live="polite">
                {checkedAt ? `Last checked at ${format(checkedAt, 'HH:mm')}.` : ''}
              </p>
            </div>
          </div>
          <div>
            {sent}
            <div className="mt-8 max-w-[280px]">
              <ThemeToggle />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
