import { useId, type ReactNode } from 'react';
import { Info } from 'lucide-react';
import { Button, type ButtonProps } from './Button';
import { cn } from './cn';

/**
 * Inset grouped section (iOS Settings): a heading in sentence case, rows on one rounded cell separated by
 * hairlines, an optional footer that explains the rows. Inside a `Sheet grouped` the cell colour follows
 * the sheet (`--section-cell`).
 */
export function FormSection({
  title,
  footer,
  action,
  children,
  className,
  as: Heading = 'h3',
}: {
  title?: ReactNode;
  footer?: ReactNode;
  /** A small button at the right of the heading (e.g. "Edit"). */
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  as?: 'h2' | 'h3';
}) {
  const hid = useId();
  return (
    <section aria-labelledby={title ? hid : undefined} className={cn('mb-6 last:mb-0', className)}>
      {(title || action) && (
        <div className="mb-1.5 flex min-h-[22px] items-end justify-between gap-3 px-4">
          {title && (
            <Heading id={hid} className="text-footnote font-medium text-label-2">
              {title}
            </Heading>
          )}
          {action}
        </div>
      )}
      <div className="overflow-hidden rounded-card bg-[var(--section-cell,var(--surface))] [&>*+*]:hairline-t">{children}</div>
      {footer && <div className="mt-1.5 px-4 text-footnote text-label-2">{footer}</div>}
    </section>
  );
}

/**
 * One row of a FormSection. With a `label`, the label (and hint) sit on the left and the control on the
 * right; `stacked` puts the control under the label at full width. Without a label it is a padded cell.
 */
export function FieldRow({
  label,
  hint,
  htmlFor,
  labelId,
  children,
  stacked,
  className,
}: {
  label?: ReactNode;
  hint?: ReactNode;
  /** Id of the input the label names (renders a <label>). */
  htmlFor?: string;
  /** Id for the label text, for controls that use aria-labelledby. */
  labelId?: string;
  children?: ReactNode;
  stacked?: boolean;
  className?: string;
}) {
  if (!label) return <div className={cn('px-4 py-3.5', className)}>{children}</div>;
  const Label = htmlFor ? 'label' : 'span';
  const text = (
    <div className="min-w-0">
      <Label id={labelId} htmlFor={htmlFor} className="block text-body text-label">
        {label}
      </Label>
      {hint && <div className="mt-0.5 text-footnote text-label-2">{hint}</div>}
    </div>
  );
  return (
    <div className={cn('px-4 py-3', stacked ? 'space-y-2.5' : 'flex min-h-[52px] flex-wrap items-center justify-between gap-x-4 gap-y-2', className)}>
      {text}
      {children}
    </div>
  );
}

/**
 * The primary action of a form, with the sentence that goes with it:
 * - `reason` (what is still missing) shows above the button, which then looks disabled. It stays clickable
 *   (aria-disabled) so a click can reveal the field errors, unless `hardDisabled` is set.
 * - `summary` (what will happen) shows instead once nothing is missing.
 * The button is described by whichever sentence is visible.
 */
export function SubmitBar({
  children,
  reason,
  summary,
  hardDisabled,
  className,
  ...button
}: Omit<ButtonProps, 'disabled'> & {
  reason?: ReactNode;
  summary?: ReactNode;
  hardDisabled?: boolean;
}) {
  const id = useId();
  const line = reason ?? summary;
  return (
    <div className={cn('space-y-2.5', className)}>
      {line && (
        <p
          id={id}
          data-testid={reason ? 'submit-reason' : 'submit-summary'}
          className={cn('flex items-start justify-center gap-1.5 text-center text-footnote', reason ? 'text-label-2' : 'text-label')}
        >
          {reason && <Info size={14} strokeWidth={2.4} className="mt-[2px] shrink-0" aria-hidden />}
          <span className="min-w-0">{line}</span>
        </p>
      )}
      <Button
        size="lg"
        fullWidth
        {...button}
        disabled={!!reason && hardDisabled}
        softDisabled={!!reason && !hardDisabled}
        aria-describedby={line ? id : undefined}
      >
        {children}
      </Button>
    </div>
  );
}
