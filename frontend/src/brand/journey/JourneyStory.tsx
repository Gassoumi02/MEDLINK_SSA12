import { useRef, type CSSProperties } from 'react';
import { motion, useMotionValue, useReducedMotion, useScroll, useTransform, type MotionValue } from 'framer-motion';
import { brand } from '@/brand/tokens';
import { JourneyStage } from './JourneyStage';
import { STEPS, STILL_FRAMES, type Step } from './timeline';

export interface JourneyStoryProps {
  /** Id of the section (the top bar's "How it works" link scrolls to it). Default `journey`. */
  id?: string;
  className?: string;
  /** Force reduced motion on or off. Default: follows `prefers-reduced-motion`. */
  reducedMotion?: boolean;
  /** Height in px of a sticky top bar above the story, so the stage sticks below it. Default 0. */
  stickyTop?: number;
}

/** Inactive captions stay readable: 0.62 × the on-plum colours is still ≥ 4.5:1 on Venous (journey.test.ts). */
export const DIM = 0.62;
const TITLE_ID = 'journey-title';

const plum: CSSProperties = {
  background: `radial-gradient(120% 80% at 28% 50%, ${brand.venous2} 0%, ${brand.venous} 62%)`,
  color: brand.onPlum,
};

function Caption({ step, index, active }: { step: Step; index: number; active?: MotionValue<number> }) {
  return (
    <motion.div style={active ? { opacity: active } : undefined} className="flex gap-4">
      <span
        aria-hidden
        className="tabular mt-[3px] flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[14px] font-semibold"
        style={{ boxShadow: `inset 0 0 0 1.5px ${brand.arterialGlow}`, color: brand.onPlum }}
      >
        {index + 1}
      </span>
      <div className="min-w-0 max-w-[30rem]">
        <h3 className="text-[24px] font-semibold leading-[30px] tracking-[-0.02em] lg:text-[30px] lg:leading-[36px]" style={{ color: brand.onPlum }}>
          {step.caption}
        </h3>
        <p className="mt-2 text-[17px] leading-6" style={{ color: 'rgba(255,240,243,.86)' }}>
          {step.detail}
        </p>
      </div>
    </motion.div>
  );
}

function ScrolledCaption({ step, index, progress }: { step: Step; index: number; progress: MotionValue<number> }) {
  const end = step.to >= 1 ? [1, 1.1] : [step.to - 0.01, step.to + 0.03];
  const active = useTransform(progress, [step.from - 0.04, step.from, ...end], [DIM, 1, 1, DIM]);
  return <Caption step={step} index={index} active={active} />;
}

function Header({ id }: { id: string }) {
  return (
    <header className="px-4 pb-10 pt-24 sm:px-8 lg:px-16 lg:pb-6 lg:pt-32">
      <h2 id={id} className="text-[38px] font-bold leading-[1.04] tracking-[-0.03em] lg:text-[56px]" style={{ color: brand.onPlum }}>
        The journey of one bag
      </h2>
      <p className="mt-4 max-w-[34rem] text-[17px] leading-6" style={{ color: brand.onPlum2 }}>
        One O− donation in Tunis, from the hospital’s call to the shelf of its blood bank.
      </p>
    </header>
  );
}

function ScrolledStory({ stickyTop }: { stickyTop: number }) {
  const scroller = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: scroller, offset: ['start start', 'end end'] });
  return (
    <div ref={scroller} className="relative h-[400vh]" data-testid="journey-scroller">
      <div
        className="sticky z-10 h-[56svh] w-full [background:var(--stage-bg)] lg:h-[100dvh] lg:w-[56%] lg:[background:transparent]"
        style={{ top: stickyTop, '--stage-bg': brand.venous } as CSSProperties}
      >
        <JourneyStage progress={scrollYProgress} className="h-full w-full" />
        {/* Desktop: a rail between stage and captions fills with the story */}
        <span className="absolute right-0 top-[20%] hidden h-[60%] w-px bg-white/10 lg:block">
          <motion.span className="block h-full w-px origin-top" style={{ scaleY: scrollYProgress, background: brand.arterialGlow }} />
        </span>
        {/* Phone: the captions slide under the stage, so give its lower edge a soft end. */}
        <span className="pointer-events-none absolute inset-x-0 bottom-0 h-8 lg:hidden" style={{ background: `linear-gradient(transparent, ${brand.venous})` }} />
      </div>

      {/* Phone: each caption parks just under the stage for its step, then slides up under it as the next arrives.
          Desktop: each caption sits mid-screen at the middle of its step. */}
      <ol
        className="absolute inset-0 list-none lg:left-[56%]"
        aria-labelledby={TITLE_ID}
        style={{ '--park': `calc(56svh + ${stickyTop + 20}px)` } as CSSProperties}
      >
        {STEPS.map((s, i) => (
          <li
            key={s.caption}
            className="absolute inset-x-0 px-4 [height:calc(var(--span)*300vh-10vh+12rem)] [top:calc(var(--from)*300vh+var(--park))] sm:px-8 lg:h-auto lg:-translate-y-1/2 lg:pl-0 lg:pr-16 lg:[top:calc(var(--at)*300vh+50vh)]"
            style={{ '--from': s.from, '--span': s.to - s.from, '--at': (s.from + s.to) / 2 } as CSSProperties}
          >
            <div className="sticky [top:var(--park)] lg:static">
              <ScrolledCaption step={s} index={i} progress={scrollYProgress} />
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function StillFrame({ progress }: { progress: number }) {
  const mv = useMotionValue(progress);
  return <JourneyStage progress={mv} className="h-[300px] w-full rounded-[22px] sm:h-[380px] lg:h-[440px]" />;
}

/** Reduced motion: five still frames stacked, each with its caption. */
function StillStory() {
  return (
    <ol className="list-none space-y-14 px-4 pb-24 sm:px-8 lg:space-y-20 lg:px-16" aria-labelledby={TITLE_ID}>
      {STEPS.map((s, i) => (
        <li key={s.caption} data-testid="journey-frame" className="grid items-center gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-12">
          <div className="overflow-hidden rounded-[22px]" style={{ background: `radial-gradient(110% 90% at 34% 50%, ${brand.venous2} 0%, ${brand.venous} 75%)`, boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.08)' }}>
            <StillFrame progress={STILL_FRAMES[i]!} />
          </div>
          <Caption step={s} index={i} />
        </li>
      ))}
    </ol>
  );
}

/**
 * Act 2 of the welcome page, "The journey of one bag" (WELCOME-EXPANSION-SPEC.md): a sticky stage scrubbed by
 * scroll beside five captions. The captions are the content; the stage is a picture of them.
 */
export function JourneyStory({ id = 'journey', className, reducedMotion, stickyTop = 0 }: JourneyStoryProps) {
  const systemReduced = useReducedMotion();
  const reduced = reducedMotion ?? !!systemReduced;
  return (
    <section id={id} aria-labelledby={TITLE_ID} className={className} style={plum} data-testid="journey">
      <Header id={TITLE_ID} />
      {reduced ? <StillStory /> : <ScrolledStory stickyTop={stickyTop} />}
    </section>
  );
}

export default JourneyStory;
