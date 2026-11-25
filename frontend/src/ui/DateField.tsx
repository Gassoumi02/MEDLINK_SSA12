import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react';
import {
  addDays,
  addMonths,
  endOfWeek,
  format,
  isAfter,
  isBefore,
  isSameDay,
  isSameMonth,
  isValid,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from 'date-fns';
import { cn } from './cn';
import { spring } from './motion';
import { Sheet, useDialogFocus } from './Sheet';
import { useIsWide } from './useMediaQuery';

/** `yyyy-MM-dd`, or '' for no date. */
type DayString = string;

const toDate = (v?: DayString) => {
  if (!v) return undefined;
  const d = parseISO(v);
  return isValid(d) ? startOfDay(d) : undefined;
};
const toDay = (d: Date): DayString => format(d, 'yyyy-MM-dd');
const WEEK = { weekStartsOn: 1 } as const;

interface CalendarProps {
  value?: Date;
  min?: Date;
  max?: Date;
  onSelect: (d: Date) => void;
  /** Bigger touch targets in the phone sheet. */
  large?: boolean;
}

/** Month grid with roving focus: arrows move by day / week, PageUp / PageDown by month, Home / End to the week edges. */
export function Calendar({ value, min, max, onSelect, large }: CalendarProps) {
  const today = startOfDay(new Date());
  const clamp = (d: Date) => (min && isBefore(d, min) ? min : max && isAfter(d, max) ? max : d);
  const [focus, setFocus] = useState(() => clamp(value ?? today));
  const [month, setMonth] = useState(() => startOfMonth(focus));
  const gridRef = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  const labelId = useId();

  const disabled = (d: Date) => (!!min && isBefore(d, min)) || (!!max && isAfter(d, max));
  // Always 6 rows, so the popover never changes height between months.
  const first = startOfWeek(month, WEEK);
  const days = Array.from({ length: 42 }, (_, i) => addDays(first, i));
  const weekdays = days.slice(0, 7);

  useEffect(() => {
    if (!moved.current) return;
    gridRef.current?.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus();
  }, [focus]);

  const move = (d: Date) => {
    const next = clamp(d);
    moved.current = true;
    setFocus(next);
    if (!isSameMonth(next, month)) setMonth(startOfMonth(next));
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const map: Record<string, () => Date> = {
      ArrowLeft: () => addDays(focus, -1),
      ArrowRight: () => addDays(focus, 1),
      ArrowUp: () => addDays(focus, -7),
      ArrowDown: () => addDays(focus, 7),
      PageUp: () => addMonths(focus, e.shiftKey ? -12 : -1),
      PageDown: () => addMonths(focus, e.shiftKey ? 12 : 1),
      Home: () => startOfWeek(focus, WEEK),
      End: () => startOfDay(endOfWeek(focus, WEEK)),
    };
    const fn = map[e.key];
    if (fn) {
      e.preventDefault();
      move(fn());
    }
  };

  const prevDisabled = !!min && !isAfter(month, min);
  const nextDisabled = !!max && !isBefore(addMonths(month, 1), addDays(max, 1));
  const cell = large ? 'h-11' : 'h-9';

  return (
    <div className="select-none">
      <div className="mb-2 flex items-center justify-between pl-2">
        <p id={labelId} className="text-headline text-label" aria-live="polite">
          {format(month, 'MMMM yyyy')}
        </p>
        <div className="flex gap-1">
          {[
            { label: 'Previous month', icon: ChevronLeft, delta: -1, off: prevDisabled },
            { label: 'Next month', icon: ChevronRight, delta: 1, off: nextDisabled },
          ].map(({ label, icon: Icon, delta, off }) => (
            <button
              key={label}
              type="button"
              aria-label={label}
              disabled={off}
              onClick={() => {
                const m = addMonths(month, delta);
                setMonth(m);
                moved.current = false;
                setFocus(clamp(isSameMonth(focus, m) ? focus : m));
              }}
              className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--blue-ink)] transition-colors hover:bg-[var(--fill)] active:bg-[var(--fill-strong)] disabled:text-label-3 disabled:hover:bg-transparent"
            >
              <Icon size={20} strokeWidth={2.4} aria-hidden />
            </button>
          ))}
        </div>
      </div>
      <div ref={gridRef} role="grid" aria-labelledby={labelId} onKeyDown={onKey}>
        <div role="row" className="grid grid-cols-7">
          {weekdays.map((d) => (
            <span key={d.toISOString()} role="columnheader" aria-label={format(d, 'EEEE')} className="pb-1 text-center text-caption font-semibold text-label-3">
              {format(d, 'EEEEEE')}
            </span>
          ))}
        </div>
        {Array.from({ length: 6 }, (_, w) => (
          <div key={w} role="row" className="grid grid-cols-7">
            {days.slice(w * 7, w * 7 + 7).map((d) => {
              const selected = !!value && isSameDay(d, value);
              const isToday = isSameDay(d, today);
              const off = disabled(d);
              const outside = !isSameMonth(d, month);
              return (
                <span key={d.toISOString()} role="gridcell" aria-selected={selected} className="flex items-center justify-center py-0.5">
                  <button
                    type="button"
                    tabIndex={isSameDay(d, focus) ? 0 : -1}
                    data-autofocus={isSameDay(d, focus) || undefined}
                    disabled={off}
                    aria-label={format(d, 'EEEE d MMMM yyyy')}
                    aria-current={isToday ? 'date' : undefined}
                    onClick={() => onSelect(d)}
                    className={cn(
                      'tabular flex aspect-square items-center justify-center rounded-full text-[15px] transition-colors duration-150',
                      cell,
                      selected
                        ? 'bg-[var(--blue-fill)] font-semibold text-white'
                        : isToday
                          ? 'font-semibold text-[var(--blue-ink)] hover:bg-[var(--blue-tint)]'
                          : 'text-label hover:bg-[var(--fill)]',
                      outside && !selected && 'text-label-3',
                      off && 'cursor-not-allowed text-label-3 opacity-50 hover:bg-transparent',
                    )}
                  >
                    {format(d, 'd')}
                  </button>
                </span>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

export interface DateFieldProps {
  label: ReactNode;
  /** `yyyy-MM-dd`, or '' when empty. */
  value: DayString;
  onChange: (value: DayString) => void;
  min?: DayString;
  max?: DayString;
  placeholder?: string;
  hint?: ReactNode;
  error?: ReactNode;
  /** Show a clear button when a date is set (optional fields). */
  clearable?: boolean;
  id?: string;
  className?: string;
}

/**
 * Tappable date field. Opens a small calendar popover from 640 px and a bottom sheet on phones.
 * Keyboard: Enter / Space / ArrowDown opens it, arrows move, Enter picks, Escape closes and returns focus.
 */
export function DateField({ label, value, onChange, min, max, placeholder = 'Choose a date', hint, error, clearable, id, className }: DateFieldProps) {
  const auto = useId();
  const fid = id ?? auto;
  const wide = useIsWide();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const date = toDate(value);
  const minD = toDate(min);
  const maxD = toDate(max);

  const pick = (d: Date) => {
    onChange(toDay(d));
    setOpen(false);
  };
  const describedBy = error ? `${fid}-error` : hint ? `${fid}-hint` : undefined;
  const calendar = <Calendar value={date} min={minD} max={maxD} onSelect={pick} large={!wide} />;

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label id={`${fid}-label`} htmlFor={fid} className="px-1 text-footnote font-medium text-label-2">
        {label}
      </label>
      <div className="relative">
        <button
          ref={triggerRef}
          id={fid}
          type="button"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-labelledby={`${fid}-label ${fid}-value`}
          aria-describedby={describedBy}
          aria-invalid={!!error || undefined}
          onClick={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setOpen(true);
            }
          }}
          className={cn(
            'flex h-11 w-full items-center gap-2.5 rounded-control bg-fill px-3.5 text-left text-body transition-shadow duration-150 hover:bg-[var(--fill-strong)] focus-visible:shadow-focus',
            open && 'shadow-focus',
            error && 'shadow-[0_0_0_1.5px_var(--red)]',
            clearable && date && 'pr-11',
          )}
        >
          <CalendarDays size={18} className={date ? 'text-[var(--blue-ink)]' : 'text-label-3'} aria-hidden />
          <span id={`${fid}-value`} className={cn('tabular min-w-0 flex-1 truncate', date ? 'text-label' : 'text-label-2')}>
            {date ? format(date, 'EEE d MMM yyyy') : placeholder}
          </span>
        </button>
        {clearable && date && (
          <button
            type="button"
            aria-label="Clear date"
            onClick={() => {
              onChange('');
              triggerRef.current?.focus();
            }}
            className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-label-2 transition-colors hover:bg-[var(--fill-strong)]"
          >
            <X size={15} strokeWidth={2.6} aria-hidden />
          </button>
        )}
      </div>
      {error ? (
        <p id={`${fid}-error`} className="px-1 text-footnote text-[var(--red-ink)]">
          {error}
        </p>
      ) : hint ? (
        <p id={`${fid}-hint`} className="px-1 text-footnote text-label-2">
          {hint}
        </p>
      ) : null}

      {wide ? (
        <Popover open={open} anchor={triggerRef} onClose={() => setOpen(false)} label={typeof label === 'string' ? label : 'Choose a date'}>
          {calendar}
        </Popover>
      ) : (
        <Sheet open={open} onClose={() => setOpen(false)} title={label} size="sm">
          {calendar}
        </Sheet>
      )}
    </div>
  );
}

const POPOVER_W = 312;

/** Small floating dialog anchored under (or above) the trigger, portalled so a scrolling sheet can't clip it. */
function Popover({ open, anchor, onClose, label, children }: { open: boolean; anchor: React.RefObject<HTMLElement>; onClose: () => void; label: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; above: boolean }>();
  useDialogFocus(open, ref, onClose);

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const r = anchor.current?.getBoundingClientRect();
      if (!r) return;
      const h = ref.current?.offsetHeight ?? 340;
      const above = r.bottom + 8 + h > window.innerHeight - 8 && r.top - 8 - h > 8;
      const left = Math.min(Math.max(8, r.left), window.innerWidth - POPOVER_W - 8);
      setPos({ top: above ? r.top - 8 - h : r.bottom + 8, left, above });
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [open, anchor]);

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[60]">
          <div className="absolute inset-0" onClick={onClose} aria-hidden />
          <motion.div
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-label={label}
            initial={{ opacity: 0, scale: 0.96, y: pos?.above ? 4 : -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.12 } }}
            transition={spring}
            style={{ top: pos?.top ?? -9999, left: pos?.left ?? 0, width: POPOVER_W, transformOrigin: pos?.above ? 'bottom left' : 'top left' }}
            className="absolute rounded-card bg-surface p-3 shadow-float ring-1 ring-[var(--separator)]"
          >
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
