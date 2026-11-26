import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, type MotionStyle, type PanInfo } from 'framer-motion';
import { X } from 'lucide-react';
import { cn } from './cn';
import { spring } from './motion';
import { useIsWide } from './useMediaQuery';

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/** Open dialogs, innermost last: only the top one handles Escape and Tab (e.g. a date picker over a sheet). */
const dialogStack: object[] = [];

/** Keeps Tab inside the dialog, closes on Escape and gives focus back on close. */
export function useDialogFocus(open: boolean, ref: React.RefObject<HTMLElement>, onClose: () => void) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const token = {};
    dialogStack.push(token);
    const previous = document.activeElement as HTMLElement | null;
    const raf = requestAnimationFrame(() => {
      const el = ref.current;
      const first = el?.querySelector<HTMLElement>('[data-autofocus]') ?? el?.querySelector<HTMLElement>(FOCUSABLE);
      (first ?? el)?.focus();
    });
    const onKey = (e: KeyboardEvent) => {
      if (dialogStack[dialogStack.length - 1] !== token) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
      }
      if (e.key === 'Tab' && ref.current) {
        const nodes = Array.from(ref.current.querySelectorAll<HTMLElement>(FOCUSABLE));
        if (nodes.length === 0) return;
        const first = nodes[0]!;
        const last = nodes[nodes.length - 1]!;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      dialogStack.splice(dialogStack.indexOf(token), 1);
      cancelAnimationFrame(raf);
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, [open, ref]);
}

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  /** Desktop width. */
  size?: 'sm' | 'md' | 'lg';
  /** Hide the close button (e.g. while a request is in flight). */
  dismissible?: boolean;
  /** Keep the title for screen readers only (e.g. a success state with its own heading). */
  hideTitle?: boolean;
  /** Grouped form: the sheet takes the grouped background and FormSection cells sit on it. */
  grouped?: boolean;
}

/** Bottom sheet on phones (drag down to dismiss), centred modal from 640 px. */
export function Sheet({ open, onClose, title, description, children, footer, size = 'md', dismissible = true, hideTitle, grouped }: SheetProps) {
  const wide = useIsWide();
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const close = () => dismissible && onClose();
  useDialogFocus(open, ref, close);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > 120 || info.velocity.y > 600) close();
  };

  const widths = { sm: 'sm:max-w-[400px]', md: 'sm:max-w-[520px]', lg: 'sm:max-w-[680px]' };

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
          <motion.div
            className="absolute inset-0 bg-[var(--scrim)]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={close}
            aria-hidden
          />
          <motion.div
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            initial={wide ? { opacity: 0, scale: 0.96, y: 8 } : { y: '100%' }}
            animate={wide ? { opacity: 1, scale: 1, y: 0 } : { y: 0 }}
            exit={wide ? { opacity: 0, scale: 0.97, transition: { duration: 0.15 } } : { y: '100%', transition: { duration: 0.22 } }}
            transition={spring}
            drag={wide || !dismissible ? false : 'y'}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={onDragEnd}
            style={grouped ? ({ background: 'var(--form-grouped)', '--section-cell': 'var(--form-cell)' } as MotionStyle) : undefined}
            className={cn(
              'relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-sheet bg-surface shadow-float',
              'sm:rounded-sheet',
              widths[size],
            )}
          >
            {!wide && <div className="mx-auto mt-2 h-[5px] w-9 shrink-0 rounded-full bg-[var(--fill-strong)]" aria-hidden />}
            <div className="flex shrink-0 items-start gap-3 px-5 pb-2 pt-4 sm:px-6 sm:pt-5">
              <div className="min-w-0 flex-1">
                <h2 id={titleId} className={cn('text-title text-label', hideTitle && 'sr-only')}>
                  {title}
                </h2>
                {description && <p className="mt-1 text-callout text-label-2">{description}</p>}
              </div>
              {dismissible && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close"
                  className="-mr-1 flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full bg-fill text-label-2 transition-colors hover:bg-[var(--fill-strong)]"
                >
                  <X size={16} strokeWidth={2.6} />
                </button>
              )}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 pt-2 sm:px-6">{children}</div>
            {footer && <div className={cn("shrink-0 px-5 pb-[max(20px,env(safe-area-inset-bottom))] sm:px-6 sm:pb-6", grouped ? "pt-3 hairline-t" : "pt-1")}>{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

export interface ConfirmDialogProps {
  open: boolean;
  title: ReactNode;
  message?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Compact alert (iOS UIAlertController style), centred at every width. */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel = 'Keep',
  destructive,
  loading,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useDialogFocus(open, ref, onCancel);
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6">
          <motion.div
            className="absolute inset-0 bg-[var(--scrim)]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onCancel}
            aria-hidden
          />
          <motion.div
            ref={ref}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby={titleId}
            initial={{ opacity: 0, scale: 1.08 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.12 } }}
            transition={spring}
            className="material relative w-full max-w-[300px] overflow-hidden rounded-[14px] text-center shadow-float"
            style={{ background: 'color-mix(in srgb, var(--surface) 88%, transparent)' }}
          >
            <div className="px-5 pb-4 pt-5">
              <h2 id={titleId} className="text-headline text-label">
                {title}
              </h2>
              {message && <p className="mt-1 text-footnote text-label">{message}</p>}
            </div>
            <div className="grid grid-cols-2 hairline-t">
              <button
                type="button"
                onClick={onCancel}
                className="h-11 text-[17px] text-[var(--blue-ink)] transition-colors hairline-r hover:bg-[var(--fill)]"
              >
                {cancelLabel}
              </button>
              <button
                type="button"
                onClick={onConfirm}
                disabled={loading}
                data-autofocus
                className={cn(
                  'h-11 text-[17px] font-semibold transition-colors hover:bg-[var(--fill)] disabled:opacity-40',
                  destructive ? 'text-[var(--red-ink)]' : 'text-[var(--blue-ink)]',
                )}
              >
                {loading ? '…' : confirmLabel}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
