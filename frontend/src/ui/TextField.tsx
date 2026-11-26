import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { ChevronDown, CircleAlert, CircleCheck } from 'lucide-react';
import { cn } from './cn';

const fieldBase =
  'w-full rounded-control bg-fill px-3.5 text-body text-label placeholder:text-label-3 transition-shadow duration-150 focus:shadow-focus disabled:opacity-50 read-only:text-label-2';

/** Error line: icon + how to fix it. Shared by every field (DateField draws its own with the same look). */
export function FieldError({ id, children, className }: { id: string; children: ReactNode; className?: string }) {
  return (
    <p id={id} className={cn('flex items-start gap-1.5 px-1 text-footnote text-[var(--red-ink)]', className)}>
      <CircleAlert size={14} strokeWidth={2.4} className="mt-[2px] shrink-0" aria-hidden />
      <span>{children}</span>
    </p>
  );
}

function FieldShell({
  id,
  label,
  hint,
  error,
  aside,
  children,
  className,
}: {
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  /** Shown at the right of the hint line (e.g. a character count). */
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <label htmlFor={id} className="px-1 text-footnote font-medium text-label-2">
        {label}
      </label>
      {children}
      {(error || hint || aside) && (
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            {error ? (
              <FieldError id={`${id}-error`}>{error}</FieldError>
            ) : hint ? (
              <p id={`${id}-hint`} className="px-1 text-footnote text-label-2">
                {hint}
              </p>
            ) : null}
          </div>
          {aside && <span className="tabular shrink-0 px-1 text-footnote text-label-2">{aside}</span>}
        </div>
      )}
    </div>
  );
}

const describedBy = (id: string, error: ReactNode, hint: ReactNode) => (error ? `${id}-error` : hint ? `${id}-hint` : undefined);
const errorRing = 'shadow-[0_0_0_1.5px_var(--red)] focus:shadow-[0_0_0_1.5px_var(--red),0_0_0_5px_color-mix(in_srgb,var(--red)_25%,transparent)]';

export interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: ReactNode;
  /** Helper text under the field. An error replaces it. */
  hint?: ReactNode;
  /** What is wrong and how to fix it. */
  error?: ReactNode;
  /** Shows a green tick: the value has been checked and is fine. */
  valid?: boolean;
  /** Text inside the field on the right, e.g. a unit. */
  suffix?: ReactNode;
  containerClassName?: string;
}

/** Label above, helper text under, error with icon, success tick. `aria-describedby` points at the visible message. */
export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { label, hint, error, valid, suffix, id, className, containerClassName, ...rest },
  ref,
) {
  const auto = useId();
  const fid = id ?? auto;
  const showTick = valid && !error;
  return (
    <FieldShell id={fid} label={label} hint={hint} error={error} className={containerClassName}>
      <div className="relative">
        <input
          ref={ref}
          id={fid}
          aria-invalid={!!error || undefined}
          aria-describedby={describedBy(fid, error, hint)}
          className={cn(fieldBase, 'h-11', (showTick || suffix) && 'pr-10', suffix && showTick && 'pr-20', error && errorRing, className)}
          {...rest}
        />
        {(suffix || showTick) && (
          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center gap-2 text-body text-label-2">
            {suffix}
            {showTick && <CircleCheck size={18} strokeWidth={2.2} className="text-[var(--green-ink)]" aria-hidden data-testid="field-valid" />}
          </span>
        )}
      </div>
    </FieldShell>
  );
});

export interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  /** Shows "12/500" when `maxLength` is set. */
  showCount?: boolean;
  containerClassName?: string;
}

export const TextArea = forwardRef<HTMLTextAreaElement, TextAreaProps>(function TextArea(
  { label, hint, error, showCount, id, className, containerClassName, ...rest },
  ref,
) {
  const auto = useId();
  const fid = id ?? auto;
  const count = showCount && rest.maxLength ? `${String(rest.value ?? '').length}/${rest.maxLength}` : undefined;
  return (
    <FieldShell id={fid} label={label} hint={hint} error={error} aside={count} className={containerClassName}>
      <textarea
        ref={ref}
        id={fid}
        rows={3}
        aria-invalid={!!error || undefined}
        aria-describedby={describedBy(fid, error, hint)}
        className={cn(fieldBase, 'resize-none py-2.5', error && errorRing, className)}
        {...rest}
      />
    </FieldShell>
  );
});

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: ReactNode;
  options: Array<{ value: string; label: string }>;
  hint?: ReactNode;
  error?: ReactNode;
  containerClassName?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, options, hint, error, id, className, containerClassName, ...rest },
  ref,
) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <FieldShell id={fid} label={label} hint={hint} error={error} className={containerClassName}>
      <div className="relative">
        <select
          ref={ref}
          id={fid}
          aria-invalid={!!error || undefined}
          aria-describedby={describedBy(fid, error, hint)}
          className={cn(fieldBase, 'h-11 appearance-none pr-10', error && errorRing, className)}
          {...rest}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <ChevronDown size={16} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-label-2" aria-hidden />
      </div>
    </FieldShell>
  );
});
