import { motion } from 'framer-motion';
import { BellRing, CalendarCheck, Droplets, LogIn, UserPlus } from 'lucide-react';
import type { ReactNode } from 'react';
import { BrandMark, Button } from '@/ui';
import { spring } from '@/ui/motion';

const features: { icon: ReactNode; tint: string; title: string; text: string }[] = [
  {
    icon: <BellRing size={20} aria-hidden />,
    tint: 'var(--pink)',
    title: 'Alerts near you',
    text: 'When a hospital nearby needs your blood group, you hear about it first.',
  },
  {
    icon: <CalendarCheck size={20} aria-hidden />,
    tint: 'var(--blue)',
    title: 'Book in seconds',
    text: 'Pick a half-hour slot that suits you, cancel anytime.',
  },
  {
    icon: <Droplets size={20} aria-hidden />,
    tint: 'var(--green)',
    title: 'Every drop counted',
    text: 'Your donation goes straight into the hospital’s stock.',
  },
];

/** First screen for visitors who are not signed in. */
export function Welcome({ onRegister, onLogin }: { onRegister: () => void; onLogin: () => void }) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={spring}
        className="w-full max-w-[440px]"
      >
        <div className="flex flex-col items-center text-center">
          <BrandMark size="lg" />
          <h1 className="mt-6 text-[34px] font-bold leading-[41px] tracking-tight text-label">
            Give blood where it counts
          </h1>
          <p className="mt-3 text-[17px] leading-[22px] text-label-2">
            The right donation, in the right place, at the right time.
          </p>
        </div>

        <ul className="mt-8 overflow-hidden rounded-card bg-surface shadow-card" aria-label="What MediLink does">
          {features.map((f, i) => (
            <li
              key={f.title}
              className={`flex items-start gap-4 px-5 py-4 ${i > 0 ? 'border-t border-separator' : ''}`}
            >
              <span
                className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-white"
                style={{ background: f.tint }}
              >
                {f.icon}
              </span>
              <span className="flex flex-col text-left">
                <span className="text-[15px] font-semibold text-label">{f.title}</span>
                <span className="text-[13px] leading-[18px] text-label-2">{f.text}</span>
              </span>
            </li>
          ))}
        </ul>

        <div className="mt-8 flex flex-col gap-3">
          <Button size="lg" tone="pink" fullWidth icon={<UserPlus size={18} aria-hidden />} onClick={onRegister}>
            Create donor account
          </Button>
          <Button size="lg" variant="gray" fullWidth icon={<LogIn size={18} aria-hidden />} onClick={onLogin}>
            Sign in
          </Button>
        </div>

        <p className="mt-5 text-center text-[13px] leading-[18px] text-label-2">
          Hospital, pharmacy or admin? Sign in with the account MediLink gave you.
        </p>
      </motion.div>
    </main>
  );
}
