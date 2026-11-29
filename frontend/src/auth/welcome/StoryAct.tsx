import { Component, Suspense, lazy, type ComponentType, type ReactNode } from 'react';
import { brand } from '@/brand/tokens';

/**
 * Act 2 is "The journey of one bag" (src/brand/journey/JourneyStory.tsx, built separately and lazy-loaded).
 * A glob import resolves to nothing while that file does not exist, so the page builds and runs either way;
 * until the story loads, or if it fails, the three-step sequence stands in (real text, readable on its own).
 */
/** What the welcome passes: the section id (the top bar links to it) and the sticky top bar's height. */
type StoryProps = { id?: string; className?: string; stickyTop?: number };
const storyModules = import.meta.glob<{ JourneyStory: ComponentType<StoryProps> }>('../../brand/journey/JourneyStory.tsx');
const loadStory = Object.values(storyModules)[0];
const JourneyStory = loadStory ? lazy(() => loadStory().then((m) => ({ default: m.JourneyStory }))) : null;

export const hasJourneyStory = !!JourneyStory;

const steps = [
  { title: 'A hospital posts a need', text: 'O− for an emergency at Charles Nicolle.', color: brand.arterialGlow },
  { title: 'Nearby donors get an alert', text: 'Compatible donors, nearest first.', color: brand.oxygenLight },
  { title: 'The donation reaches the stock', text: 'Recorded the moment it is given.', color: brand.onPlum },
];

/** The fallback: how a donation travels, in three ordered steps. `reserve` keeps room for the story while it loads. */
function Sequence({ id, reserve }: { id: string; reserve?: boolean }) {
  return (
    <section
      id={id}
      aria-labelledby="welcome-sequence"
      className={`scroll-mt-14 px-[var(--gutter)] py-16 lg:py-24 ${reserve ? 'min-h-[100svh]' : ''}`}
      data-testid="story-fallback"
    >
      <h2 id="welcome-sequence" className="text-[28px] font-bold leading-[32px] tracking-[-0.02em] lg:text-[36px] lg:leading-[40px]">
        How a donation travels
      </h2>
      <ol className="mt-8 grid max-w-[1040px] gap-6 sm:grid-cols-3 sm:gap-8">
        {steps.map((s, i) => (
          <li key={s.title} className="flex gap-3">
            <span
              aria-hidden="true"
              className="mt-px flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[14px] font-semibold tabular-nums"
              style={{ color: s.color, boxShadow: `inset 0 0 0 1.5px ${s.color}` }}
            >
              {i + 1}
            </span>
            <span className="flex flex-col gap-1">
              <span className="text-[17px] font-semibold leading-[22px]">{s.title}</span>
              <span className="text-[15px] leading-[21px] text-[var(--on-plum-2)]">{s.text}</span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

class StoryBoundary extends Component<{ id: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <Sequence id={this.props.id} /> : this.props.children;
  }
}

/** Act 2. `id` is what the top bar's "How it works" scrolls to; `stickyTop` is the top bar's height. */
export function StoryAct({ id, stickyTop }: { id: string; stickyTop: number }) {
  if (!JourneyStory) return <Sequence id={id} />;
  return (
    <StoryBoundary id={id}>
      <Suspense fallback={<Sequence id={id} reserve />}>
        <JourneyStory id={id} stickyTop={stickyTop} className="scroll-mt-14" />
      </Suspense>
    </StoryBoundary>
  );
}
