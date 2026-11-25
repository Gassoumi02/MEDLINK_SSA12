import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CircleAlert, CircleCheck, Info } from 'lucide-react';
import { toast, type ToastItem } from './toast-store';
import { spring } from './motion';

const icon = {
  error: <CircleAlert size={18} style={{ color: 'var(--red)' }} aria-hidden />,
  success: <CircleCheck size={18} style={{ color: 'var(--green)' }} aria-hidden />,
  info: <Info size={18} style={{ color: 'var(--blue)' }} aria-hidden />,
};

/** Top-centre toast stack. Mount once near the root. Use `toast.error(...)` etc. to show one. */
export function ToastViewport() {
  const [items, setItems] = useState<ToastItem[]>([]);
  useEffect(() => toast.subscribe(setItems), []);
  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed inset-x-0 top-0 z-[60] flex flex-col items-center gap-2 px-4 pt-[max(12px,env(safe-area-inset-top))]"
    >
      <AnimatePresence initial={false}>
        {items.map((t) => (
          <motion.div
            key={t.id}
            layout
            role={t.kind === 'error' ? 'alert' : 'status'}
            initial={{ opacity: 0, y: -24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -16, scale: 0.98, transition: { duration: 0.18 } }}
            transition={spring}
            className="material pointer-events-auto flex max-w-[min(520px,100%)] items-start gap-2.5 rounded-[18px] px-4 py-3 shadow-float"
            style={{ background: 'color-mix(in srgb, var(--surface) 86%, transparent)' }}
            onClick={() => toast.dismiss(t.id)}
          >
            <span className="mt-px shrink-0">{icon[t.kind]}</span>
            <p className="text-[15px] font-medium leading-5 text-label">{t.message}</p>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
