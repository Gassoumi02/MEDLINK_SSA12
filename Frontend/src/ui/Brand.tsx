import { motion } from 'framer-motion';
import { cn } from './cn';

/** Blood-drop glyph, in the role accent (arterial pink for donors). */
export function DropGlyph({ size = 20, className, color = 'var(--accent)' }: { size?: number; className?: string; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden>
      <path d="M12 2.5S5 10.3 5 15.2A7 7 0 0 0 19 15.2C19 10.3 12 2.5 12 2.5z" fill={color} />
      <path d="M9.2 15.6a3 3 0 0 0 2.4 2.9" stroke="#fff" strokeOpacity=".7" strokeWidth="1.6" strokeLinecap="round" fill="none" />
    </svg>
  );
}

/** Drop + "MediLink" wordmark. */
export function BrandMark({ className, size = 'md' }: { className?: string; size?: 'md' | 'lg' }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5', className)}>
      <DropGlyph size={size === 'lg' ? 28 : 22} />
      <span className={cn('font-semibold tracking-[-0.02em] text-label', size === 'lg' ? 'text-[24px]' : 'text-[17px]')}>MediLink</span>
    </span>
  );
}

/** Drawn check mark used after a successful booking. */
export function SuccessCheck({ size = 88, color = 'var(--green)' }: { size?: number; color?: string }) {
  return (
    <motion.svg
      width={size}
      height={size}
      viewBox="0 0 88 88"
      initial={{ scale: 0.6, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 300, damping: 18 }}
      role="img"
      aria-label="Done"
    >
      <circle cx="44" cy="44" r="44" fill={color} />
      <motion.path
        d="M26 45.5 38.5 58 62 32"
        fill="none"
        stroke="#fff"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 } as never}
        animate={{ pathLength: 1 } as never}
        transition={{ delay: 0.15, duration: 0.38, ease: [0.65, 0, 0.35, 1] }}
      />
    </motion.svg>
  );
}
