import { forwardRef, type ReactNode } from 'react';
import { motion, type HTMLMotionProps, type MotionStyle } from 'framer-motion';
import { cn } from './cn';
import { press } from './motion';

export type ButtonVariant = 'filled' | 'tinted' | 'plain' | 'destructive' | 'gray';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Accent colour for filled / tinted / plain buttons. */
  /** `accent` follows the signed-in role (html data-role): the primary action of a page. */
  tone?: 'blue' | 'pink' | 'green' | 'red' | 'accent';
  icon?: ReactNode;
  trailingIcon?: ReactNode;
  loading?: boolean;
  fullWidth?: boolean;
  /**
   * Looks disabled and says so to assistive tech (aria-disabled) but stays focusable and clickable, so a
   * click can explain what is missing. Pair it with a visible reason (see SubmitBar).
   */
  softDisabled?: boolean;
  children?: ReactNode;
}

const sizes: Record<ButtonSize, string> = {
  sm: 'h-8 px-3.5 text-footnote font-semibold gap-1.5 rounded-full',
  md: 'h-11 px-5 text-[15px] font-semibold gap-2 rounded-control',
  lg: 'h-[52px] px-6 text-[17px] font-semibold gap-2 rounded-[14px]',
};

// Filled buttons carry white text, so they use the AA-safe fills; tinted ones keep the bright hue at 14 %.
const fillVar = { accent: 'var(--accent-fill)', blue: 'var(--blue-fill)', pink: 'var(--pink-fill)', green: 'var(--green-fill)', red: 'var(--red-fill)' } as const;
const toneVar = { accent: 'var(--accent)', blue: 'var(--blue)', pink: 'var(--pink)', green: 'var(--green)', red: 'var(--red)' } as const;
const inkVar = { accent: 'var(--accent-ink)', blue: 'var(--blue-ink)', pink: 'var(--pink-ink)', green: 'var(--green-ink)', red: 'var(--red-ink)' } as const;

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'filled', size = 'md', tone = 'blue', icon, trailingIcon, loading, fullWidth, softDisabled, className, disabled, children, style, type = 'button', ...rest },
  ref,
) {
  const c = variant === 'destructive' ? 'red' : tone;
  const palette: MotionStyle =
    variant === 'filled'
      ? { background: fillVar[c], color: '#fff' }
      : variant === 'destructive'
        ? { background: 'var(--red-tint)', color: 'var(--red-ink)' }
        : variant === 'tinted'
          ? { background: `color-mix(in srgb, ${toneVar[c]} 14%, transparent)`, color: inkVar[c] }
          : variant === 'gray'
            ? { background: 'var(--fill)', color: 'var(--label)' }
            : { background: 'transparent', color: inkVar[c] };

  const isDisabled = disabled || loading;
  return (
    <motion.button
      ref={ref}
      type={type}
      whileTap={isDisabled || softDisabled ? undefined : press}
      transition={{ type: 'spring', stiffness: 500, damping: 30 }}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      aria-disabled={softDisabled && !isDisabled ? true : undefined}
      className={cn(
        'relative inline-flex select-none items-center justify-center whitespace-nowrap transition-[filter,opacity] duration-150',
        'hover:brightness-[.94] active:brightness-[.88] disabled:cursor-not-allowed disabled:opacity-40 aria-disabled:opacity-40 aria-disabled:hover:brightness-100',
        variant === 'plain' && size !== 'sm' ? 'px-2' : '',
        sizes[size],
        fullWidth && 'w-full',
        className,
      )}
      style={{ ...palette, ...style }}
      {...rest}
    >
      <span className={cn('inline-flex items-center gap-[inherit]', loading && 'opacity-0')}>
        {icon}
        {children}
        {trailingIcon}
      </span>
      {loading && (
        <span className="absolute inset-0 flex items-center justify-center" aria-hidden>
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" />
        </span>
      )}
    </motion.button>
  );
});
